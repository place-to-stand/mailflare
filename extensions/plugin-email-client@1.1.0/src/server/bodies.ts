/** Full text and attachments, fetched only when a message is opened (and ahead of time for the newest inbox mail). */
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@mailflare/plugin-sdk/host/db";
import { emailClientAccounts, emailClientMessages as map, messages } from "@mailflare/plugin-sdk/host/db/schema";
import { storeMessageAttachments } from "@mailflare/plugin-sdk/host/lib/email/attachments";
import { buildSnippet, parseRawMime } from "@mailflare/plugin-sdk/host/lib/email/parse";
import { openAccount, type Account } from "./connect";
import { MAX_MESSAGE_BYTES, type Imap } from "./imap";

const OPEN_LIMIT = 20;
export const PREFETCH = 20;

type Pending = { messageId: string; folderPath: string; uid: number };

export async function loadBodies(env: CloudflareEnv, session: Imap, pending: Pending[]): Promise<void> {
	const db = getDb(env);
	for (const row of pending) {
		if (!row.uid) continue;
		await session.ensureSelected(row.folderPath);
		const size = Number((await session.command(`UID FETCH ${row.uid} (RFC822.SIZE)`)).items.map((item) => item.text.match(/RFC822\.SIZE (\d+)/i)?.[1]).find(Boolean) ?? 0);
		if (!size || size > MAX_MESSAGE_BYTES) continue;
		const raw = (await session.command(`UID FETCH ${row.uid} (BODY.PEEK[])`)).items.find((item) => item.bytes)?.bytes;
		if (!raw) continue;
		const buffer = raw.slice().buffer as ArrayBuffer;
		const rawR2Key = `email-client/${row.messageId}.eml`;
		await env.BUCKET.put(rawR2Key, buffer);
		const parsed = await parseRawMime(buffer);
		// Claimed first, so two openings at once do not store the attachments twice.
		const claimed = await db.update(map).set({ bodyLoaded: true }).where(and(eq(map.messageId, row.messageId), eq(map.bodyLoaded, false))).returning({ id: map.messageId });
		if (!claimed.length) continue;
		try {
			await storeMessageAttachments(env, row.messageId, parsed.attachments, { validate: false });
			await db.update(messages).set({ textBody: parsed.text, htmlBody: parsed.html, snippet: buildSnippet(parsed.text, parsed.html), rawR2Key }).where(eq(messages.id, row.messageId));
		} catch (error) {
			await db.update(map).set({ bodyLoaded: false }).where(eq(map.messageId, row.messageId));
			throw error;
		}
	}
}

/** The message and the rest of its conversation. True when something was fetched. */
export async function openMessage(env: CloudflareEnv, messageId: string): Promise<boolean> {
	const db = getDb(env);
	const [anchor] = await db
		.select({ mailboxId: messages.mailboxId, threadId: messages.threadId, accountId: map.accountId })
		.from(map)
		.innerJoin(messages, eq(messages.id, map.messageId))
		.where(eq(map.messageId, messageId))
		.limit(1);
	if (!anchor?.mailboxId) return false;
	const ids = anchor.threadId
		? (await db.select({ id: messages.id }).from(messages)
			.where(and(eq(messages.mailboxId, anchor.mailboxId), eq(messages.threadId, anchor.threadId)))
			.orderBy(desc(messages.createdAt)).limit(OPEN_LIMIT)).map((row) => row.id)
		: [];
	const pending = await db.select({ messageId: map.messageId, folderPath: map.folderPath, uid: map.uid }).from(map)
		.where(and(inArray(map.messageId, [...new Set([messageId, ...ids])]), eq(map.bodyLoaded, false), eq(map.deleted, false)));
	if (!pending.length) return false;
	const [account]: Account[] = await db.select().from(emailClientAccounts).where(eq(emailClientAccounts.id, anchor.accountId)).limit(1);
	if (!account) return false;
	const session = await openAccount(env, account);
	try {
		await loadBodies(env, session, pending);
	} finally {
		await session.close();
	}
	return true;
}
