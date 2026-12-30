/** Turning server messages into local rows, and the folder bookkeeping around them. */
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@mailflare/plugin-sdk/host/db";
import { emailClientFolders, emailClientMessages, folders, messages } from "@mailflare/plugin-sdk/host/db/schema";
import { getEmailAddress } from "@mailflare/plugin-sdk/host/lib/email/address";
import { parseRawMime } from "@mailflare/plugin-sdk/host/lib/email/parse";
import { resolveThreadId } from "@mailflare/plugin-sdk/host/lib/email/threading";
import { newId } from "@mailflare/plugin-sdk/host/lib/ids";
import { applyFolderLabel } from "@mailflare/plugin-sdk/host/lib/labels/service";
import type { Account } from "./connect";
import type { RemoteFolder, Role } from "./folders";
import type { Imap } from "./imap";

export type FolderRow = typeof emailClientFolders.$inferSelect;
export type Fetched = { uid: number; flags: string; date: Date | null; header: Uint8Array };

/** What a message in a folder of this role looks like locally. */
export function placement(folder: Pick<FolderRow, "role">): { status: string; folderId: string | null } {
	// The user's own folders (Gmail labels) are labels here: mail only there is out of the inbox, so it counts as archived.
	const status = folder.role === "sent" ? "sent" : folder.role === "spam" ? "spam" : folder.role === "trash" ? "trash" : folder.role === "archive" || folder.role === "custom" ? "archived" : "received";
	return { status, folderId: null };
}

/** Puts the folder's label on the conversation; label pages list by this. */
async function label(env: CloudflareEnv, account: Account, folder: FolderRow, threadKey: string): Promise<void> {
	if (folder.role === "custom" && folder.folderId) await applyFolderLabel(getDb(env), account.mailboxId, threadKey, folder.folderId);
}

/** Folders that are read. Drafts stay on each side; Gmail's All Mail repeats everything. */
export const isSynced = (role: Role | string) => role !== "drafts" && role !== "all";

export async function saveFolders(env: CloudflareEnv, account: Account, remote: RemoteFolder[]): Promise<FolderRow[]> {
	const db = getDb(env);
	const known = new Map((await db.select().from(emailClientFolders).where(eq(emailClientFolders.accountId, account.id))).map((row) => [row.path, row]));
	const rows: FolderRow[] = [];
	for (const folder of remote) {
		if (!isSynced(folder.role)) continue;
		let row = known.get(folder.path);
		if (!row) {
			let folderId: string | null = null;
			if (folder.role === "custom") {
				const name = folder.name.slice(0, 80);
				const where = and(eq(folders.mailboxId, account.mailboxId), eq(folders.name, name));
				[{ id: folderId } = { id: null }] = await db.select({ id: folders.id }).from(folders).where(where).limit(1);
				if (!folderId) {
					folderId = newId("fld");
					await db.insert(folders).values({ id: folderId, userId: account.userId, mailboxId: account.mailboxId, name });
				}
			}
			row = { id: newId("ecf"), accountId: account.id, path: folder.path, role: folder.role, folderId, uidValidity: 0, newestUid: 0, oldestUid: 0, started: false };
			await db.insert(emailClientFolders).values(row);
		}
		rows.push(row);
	}
	return rows;
}

/** Headers, flags and arrival date of these UIDs in the open folder. */
export async function fetchHeaders(session: Imap, uids: number[]): Promise<Fetched[]> {
	if (!uids.length) return [];
	const reply = await session.command(`UID FETCH ${uids.join(",")} (UID FLAGS INTERNALDATE BODY.PEEK[HEADER])`);
	return reply.items.flatMap((item) => {
		const uid = Number(item.text.match(/\bUID (\d+)/i)?.[1] ?? 0);
		if (!uid || !item.bytes) return [];
		const date = new Date(item.text.match(/INTERNALDATE "([^"]+)"/i)?.[1] ?? "");
		return [{ uid, flags: item.text.match(/FLAGS \(([^)]*)\)/i)?.[1] ?? "", date: Number.isNaN(date.getTime()) ? null : date, header: item.bytes }];
	});
}

export const isRead = (flags: string) => /\\Seen\b/i.test(flags);
export const isStarred = (flags: string) => /\\Flagged\b/i.test(flags);

const bare = (id: string) => id.replace(/^<|>$/g, "");

export type StoreResult =
	| { kind: "new"; messageId: string; from: string; subject: string | null; read: boolean }
	/** Already here, filed somewhere else: a move, or the same mail under a second Gmail label. */
	| { kind: "elsewhere"; messageId: string }
	| { kind: "linked" };

export async function storeMessage(env: CloudflareEnv, account: Account, folder: FolderRow, uidValidity: number, item: Fetched): Promise<StoreResult> {
	const db = getDb(env);
	const copy = item.header.slice();
	const parsed = await parseRawMime(copy.buffer as ArrayBuffer);
	const rfcId = parsed.messageId ?? `<imap.${account.id}.${folder.id}.${uidValidity}.${item.uid}@mailflare>`;
	const read = isRead(item.flags);
	const starred = isStarred(item.flags);
	const place = placement(folder);
	const mapping = { accountId: account.id, folderPath: folder.path, uid: item.uid };

	const [existing] = await db.select().from(messages)
		.where(and(eq(messages.mailboxId, account.mailboxId), inArray(messages.providerMessageId, [rfcId, bare(rfcId)])))
		.limit(1);
	if (existing) {
		// The same mail under a second label gets that label too.
		await label(env, account, folder, existing.threadId || existing.id);
		const [known] = await db.select().from(emailClientMessages).where(eq(emailClientMessages.messageId, existing.id)).limit(1);
		if (!known) {
			// Mail sent from here: from now on it follows the server.
			await db.insert(emailClientMessages).values({ ...mapping, messageId: existing.id, read: existing.read, starred: existing.starred, status: existing.status, folderId: existing.folderId, bodyLoaded: true });
			return { kind: "linked" };
		}
		// uid 0: moved by us and the server did not say where it landed.
		if (known.folderPath === folder.path || known.uid === 0) {
			await db.update(emailClientMessages).set({ folderPath: folder.path, uid: item.uid }).where(eq(emailClientMessages.messageId, existing.id));
			return { kind: "linked" };
		}
		return { kind: "elsewhere", messageId: existing.id };
	}

	const from = parsed.fromAddr ?? "unknown";
	const sent = folder.role === "sent" || getEmailAddress(from).toLowerCase() === account.email;
	const messageId = newId("msg");
	const threadId = await resolveThreadId(db, { mailboxId: account.mailboxId, messageId: rfcId, inReplyTo: parsed.inReplyTo, references: parsed.references, senderAddress: sent ? null : getEmailAddress(from).toLowerCase() });
	await db.insert(messages).values({
		id: messageId,
		userId: account.userId,
		mailboxId: account.mailboxId,
		direction: sent ? "outbound" : "inbound",
		providerMessageId: rfcId,
		folderId: place.folderId,
		status: place.status,
		fromAddr: from,
		toAddr: parsed.toAddr ?? "",
		ccAddr: parsed.ccAddr,
		replyTo: parsed.replyTo,
		subject: parsed.subject,
		inReplyTo: parsed.inReplyTo,
		references: parsed.references.length ? parsed.references.join(" ") : null,
		threadId,
		read,
		starred,
		createdAt: item.date ?? parsed.date ?? new Date(),
	});
	await db.insert(emailClientMessages).values({ ...mapping, messageId, read, starred, status: place.status, folderId: place.folderId });
	await label(env, account, folder, threadId || messageId);
	return { kind: "new", messageId, from, subject: parsed.subject, read };
}
