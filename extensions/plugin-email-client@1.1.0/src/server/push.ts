/** Local changes, sent to the server: read, star, move, delete for good. */
import { and, eq, ne, or, sql } from "drizzle-orm";
import { getDb } from "@mailflare/plugin-sdk/host/db";
import { emailClientMessages as map, messages } from "@mailflare/plugin-sdk/host/db/schema";
import type { Account } from "./connect";
import type { RemoteFolder } from "./folders";
import { quote, type Imap } from "./imap";
import type { FolderRow } from "./store";

const LIMIT = 100;

/** Where mail of this local state belongs on the server; null when it stays where it is (drafts, no such folder). */
export function targetFolder(local: { status: string; folderId: string | null }, rows: FolderRow[], remote: RemoteFolder[]): string | null {
	const byRole = (role: string) => remote.find((folder) => folder.role === role)?.path ?? null;
	if (local.status === "trash") return byRole("trash");
	if (local.status === "spam") return byRole("spam");
	if (local.status === "archived" && local.folderId) return rows.find((row) => row.folderId === local.folderId)?.path ?? null;
	if (local.status === "archived") return byRole("archive") ?? byRole("all");
	if (local.status === "sent") return byRole("sent");
	if (local.status !== "received") return null;
	return local.folderId ? rows.find((row) => row.folderId === local.folderId)?.path ?? null : byRole("inbox");
}

const flag = (session: Imap, uid: number, on: boolean, name: string) => session.command(`UID STORE ${uid} ${on ? "+" : "-"}FLAGS.SILENT (${name})`);

async function expunge(session: Imap, uid: number): Promise<void> {
	await flag(session, uid, true, "\\Deleted");
	// Without UIDPLUS only a plain EXPUNGE exists, which would also remove what other programs marked.
	if (session.capabilities.includes("UIDPLUS")) await session.command(`UID EXPUNGE ${uid}`);
}

/** Moves one message of the open folder and returns its new UID, or 0 when the server does not say. */
async function move(session: Imap, uid: number, target: string): Promise<number> {
	let status: string;
	let untagged: string[];
	if (session.capabilities.includes(" MOVE")) {
		const reply = await session.command(`UID MOVE ${uid} ${quote(target)}`);
		status = reply.status;
		untagged = reply.items.map((item) => item.text);
	} else {
		const reply = await session.command(`UID COPY ${uid} ${quote(target)}`);
		status = reply.status;
		untagged = [];
		await expunge(session, uid);
	}
	return Number([status, ...untagged].join("\n").match(/\[COPYUID \d+ [\d,:]+ (\d+)/i)?.[1] ?? 0);
}

/** Finds the message again when its UID is unknown. */
async function locate(session: Imap, row: { uid: number; messageId: string }, env: CloudflareEnv): Promise<number> {
	if (row.uid) return row.uid;
	const [message] = await getDb(env).select({ id: messages.providerMessageId }).from(messages).where(eq(messages.id, row.messageId)).limit(1);
	if (!message?.id) return 0;
	return (await session.search(`HEADER Message-ID ${quote(message.id.replace(/^<|>$/g, ""))}`)).at(-1) ?? 0;
}

export async function pushChanges(env: CloudflareEnv, account: Account, session: Imap, rows: FolderRow[], remote: RemoteFolder[]): Promise<void> {
	const db = getDb(env);
	const changed = await db
		.select({ row: map, read: messages.read, starred: messages.starred, status: messages.status, folderId: messages.folderId })
		.from(map)
		.innerJoin(messages, eq(messages.id, map.messageId))
		.where(and(
			eq(map.accountId, account.id),
			eq(map.deleted, false),
			or(ne(messages.read, map.read), ne(messages.starred, map.starred), ne(messages.status, map.status), sql`coalesce(${messages.folderId}, '') <> coalesce(${map.folderId}, '')`),
		))
		.limit(LIMIT);
	for (const change of changed) {
		const { row } = change;
		await session.ensureSelected(row.folderPath);
		const uid = await locate(session, row, env);
		if (!uid) continue;
		if (change.read !== row.read) await flag(session, uid, change.read, "\\Seen");
		if (change.starred !== row.starred) await flag(session, uid, change.starred, "\\Flagged");
		let at = { folderPath: row.folderPath, uid };
		if (change.status !== row.status || change.folderId !== row.folderId) {
			const target = targetFolder(change, rows, remote);
			if (target && target !== row.folderPath) at = { folderPath: target, uid: await move(session, uid, target) };
		}
		await db.update(map).set({ ...at, read: change.read, starred: change.starred, status: change.status, folderId: change.folderId }).where(eq(map.messageId, row.messageId));
	}

	const gone = await db.select().from(map).where(and(eq(map.accountId, account.id), eq(map.deleted, true))).limit(LIMIT);
	const trash = remote.find((folder) => folder.role === "trash")?.path;
	const spam = remote.find((folder) => folder.role === "spam")?.path;
	for (const row of gone) {
		await session.ensureSelected(row.folderPath);
		const uid = row.uid;
		if (uid) {
			// Only mail already in Trash or Spam is destroyed; anything else goes to Trash first, never further.
			if (row.folderPath === trash || row.folderPath === spam) await expunge(session, uid);
			else if (trash) await move(session, uid, trash);
		}
		await db.delete(map).where(eq(map.messageId, row.messageId));
	}
}
