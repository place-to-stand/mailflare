/** Server changes, brought here. New mail first across all folders, then what disappeared, so a move is not a delete. */
import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { getDb } from "@mailflare/plugin-sdk/host/db";
import { emailClientFolders, emailClientMessages as map, messages } from "@mailflare/plugin-sdk/host/db/schema";
import { buildNewMessageNotification } from "@mailflare/plugin-sdk/host/lib/email/inbound-notification";
import { deleteMessageWithObjects } from "@mailflare/plugin-sdk/host/lib/email/message-cleanup";
import { notifyUsersOfNewMessage } from "@mailflare/plugin-sdk/host/lib/realtime/utils";
import type { Account } from "./connect";
import type { RemoteFolder } from "./folders";
import { quote, type Imap } from "./imap";
import { fetchHeaders, isRead, isStarred, placement, storeMessage, type FolderRow } from "./store";

export const PAGE = 50;
const CHECK_LIMIT = 1500;

type Seen = { folder: FolderRow; uid: number; flags: string };
export type PullState = { elsewhere: Map<string, Seen>; changed: boolean };

/** Fetches what is new in one folder. The first visit copies only the newest page. */
export async function pullNew(env: CloudflareEnv, account: Account, session: Imap, folder: FolderRow, state: PullState): Promise<void> {
	const db = getDb(env);
	const { uidValidity } = await session.select(folder.path);
	let row = folder;
	if (row.uidValidity && row.uidValidity !== uidValidity) {
		// The server renumbered the folder: forget the positions; messages are matched again by their Message-ID.
		await db.delete(map).where(and(eq(map.accountId, account.id), eq(map.folderPath, row.path), eq(map.deleted, false)));
		row = { ...row, started: false, newestUid: 0, oldestUid: 0 };
	}
	const uids = row.started
		? (await session.search(`UID ${row.newestUid + 1}:*`)).filter((uid) => uid > row.newestUid).slice(0, PAGE)
		: (await session.search("ALL")).slice(-PAGE);
	for (const item of (await fetchHeaders(session, uids)).sort((a, b) => a.uid - b.uid)) {
		const result = await storeMessage(env, account, row, uidValidity, item);
		if (result.kind === "elsewhere") state.elsewhere.set(result.messageId, { folder: row, uid: item.uid, flags: item.flags });
		if (result.kind !== "new") continue;
		state.changed = true;
		if (row.started && row.role === "inbox" && !result.read) {
			await notifyUsersOfNewMessage(env, [account.userId], buildNewMessageNotification({ messageId: result.messageId, mailboxId: account.mailboxId, fromAddr: result.from, contact: null, subject: result.subject }));
		}
	}
	const next = { uidValidity, started: true, newestUid: Math.max(row.newestUid, ...uids), oldestUid: row.started ? row.oldestUid : uids[0] ?? 0 };
	await db.update(emailClientFolders).set(next).where(eq(emailClientFolders.id, row.id));
	Object.assign(folder, next);
}

/** Read and star changes made elsewhere, and messages that left this folder. */
export async function pullChanges(env: CloudflareEnv, account: Account, session: Imap, folder: FolderRow, remote: RemoteFolder[], state: PullState): Promise<void> {
	const db = getDb(env);
	const known = await db.select().from(map)
		.where(and(eq(map.accountId, account.id), eq(map.folderPath, folder.path), eq(map.deleted, false), gt(map.uid, 0)))
		.orderBy(desc(map.uid))
		.limit(CHECK_LIMIT);
	if (!known.length) return;
	await session.ensureSelected(folder.path);
	const flags = new Map<number, string>();
	for (let index = 0; index < known.length; index += 100) {
		const reply = await session.command(`UID FETCH ${known.slice(index, index + 100).map((row) => row.uid).join(",")} (UID FLAGS)`);
		for (const item of reply.items) {
			const uid = Number(item.text.match(/\bUID (\d+)/i)?.[1] ?? 0);
			if (uid) flags.set(uid, item.text.match(/FLAGS \(([^)]*)\)/i)?.[1] ?? "");
		}
	}
	const vanished: typeof known = [];
	for (const row of known) {
		const current = flags.get(row.uid);
		if (current === undefined) {
			vanished.push(row);
			continue;
		}
		const read = isRead(current);
		const starred = isStarred(current);
		// Only where nothing changed here meanwhile: that change is pushed next time.
		if (read !== row.read) {
			await db.update(messages).set({ read }).where(and(eq(messages.id, row.messageId), eq(messages.read, row.read)));
			await db.update(map).set({ read }).where(eq(map.messageId, row.messageId));
			state.changed = true;
		}
		if (starred !== row.starred) {
			await db.update(messages).set({ starred }).where(and(eq(messages.id, row.messageId), eq(messages.starred, row.starred)));
			await db.update(map).set({ starred }).where(eq(map.messageId, row.messageId));
			state.changed = true;
		}
	}

	const archive = remote.find((item) => item.role === "all")?.path;
	const lost: string[] = [];
	for (const row of vanished) {
		state.changed = true;
		const moved = state.elsewhere.get(row.messageId);
		if (moved) {
			const place = placement(moved.folder);
			await db.update(messages).set(place).where(eq(messages.id, row.messageId));
			await db.update(map).set({ folderPath: moved.folder.path, uid: moved.uid, ...place }).where(eq(map.messageId, row.messageId));
		} else lost.push(row.messageId);
	}
	if (!lost.length) return;
	const rows = await db.select({ id: messages.id, rfcId: messages.providerMessageId, rawR2Key: messages.rawR2Key }).from(messages).where(inArray(messages.id, lost.slice(0, 90)));
	for (const message of rows) {
		// Gmail: leaving a folder without landing in another one means it was archived.
		let archived = 0;
		if (archive && message.rfcId) {
			await session.ensureSelected(archive);
			archived = (await session.search(`HEADER Message-ID ${quote(message.rfcId.replace(/^<|>$/g, ""))}`)).at(-1) ?? 0;
		}
		if (archived) {
			await db.update(messages).set({ status: "archived", folderId: null }).where(eq(messages.id, message.id));
			await db.update(map).set({ folderPath: archive!, uid: archived, status: "archived", folderId: null }).where(eq(map.messageId, message.id));
		} else {
			// The mapping goes first, so this removal is not sent back to the server as a deletion.
			await db.delete(map).where(eq(map.messageId, message.id));
			await deleteMessageWithObjects(env, db, message.id, message.rawR2Key);
		}
	}
}
