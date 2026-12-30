import { openAccountMessage } from "@/lib/mail-accounts";
import { and, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/db";
import { messages, outboundJobs } from "@/db/schema";
import { newId } from "@/lib/ids";
import { getMessageContactNames } from "@/lib/contacts/service";
import { isOthersDraft } from "@/lib/email/draft-access";
import { getMailboxAccessLevel, getMessageWithAccess } from "@/lib/mailboxes/access";
import { listMessageAttachments } from "@/lib/email/attachments";
import { getMessageThreadForAnchor } from "@/lib/email/thread-view";
import { extractUnsubscribeLinkFromBody, getUnsubscribeUrlFromRawR2Key } from "@/lib/email/unsubscribe";
import type { SessionUser } from "@/lib/auth/types";
import type { ProviderVerdicts } from "@/lib/spam/types";

export type InboundQueueMessage = {
	from: string;
	to: string;
	rawR2Key: string;
	headers?: Record<string, string>;
	verdicts?: ProviderVerdicts;
	senderIp?: string;
};

export async function storeRawToR2(
	env: CloudflareEnv,
	from: string,
	to: string,
	raw: ArrayBuffer,
): Promise<string> {
	const key = `inbound/${Date.now()}-${newId()}.eml`;
	await env.BUCKET.put(key, raw, {
		httpMetadata: { contentType: "message/rfc822" },
		customMetadata: { from, to },
	});
	return key;
}

export async function getMessageWithBody(env: CloudflareEnv, userId: string, messageId: string) {
	const db = getDb(env);
	const [message] = await db
		.select()
		.from(messages)
		.where(eq(messages.id, messageId))
		.limit(1);
	if (!message || message.userId !== userId) return null;
	const contactNames = await getMessageContactNames(env, userId, message.fromAddr, message.toAddr);
	const attachments = await listMessageAttachments(env, messageId);
	const unsubscribe = await getUnsubscribeUrlFromRawR2Key(env, message.rawR2Key);
	const [scheduledJob] = message.direction === "outbound" && message.status === "queued"
		? await db
			.select({ scheduledAt: outboundJobs.scheduledAt })
			.from(outboundJobs)
			.where(and(eq(outboundJobs.messageId, messageId), eq(outboundJobs.status, "queued"), isNotNull(outboundJobs.scheduledAt)))
			.limit(1)
		: [];
	return {
		message: { ...message, ...contactNames },
		body: message,
		attachments,
		unsubscribeUrl: unsubscribe?.url ?? null,
		unsubscribeViaBody: unsubscribe ? null : extractUnsubscribeLinkFromBody(message.htmlBody, message.textBody),
		scheduledAt: scheduledJob?.scheduledAt?.toISOString() ?? null,
	};
}

export async function getMessageWithBodyForUser(env: CloudflareEnv, user: SessionUser, messageId: string, includeThread = false) {
	const db = getDb(env);
	let found = await getMessageWithAccess(db, user, messageId);
	if (!found?.access.canRead || isOthersDraft(found.message, user.id)) return null;
	if (await openAccountMessage(env, messageId)) found = (await getMessageWithAccess(db, user, messageId)) ?? found;
	const message = { ...found.message, mailboxId: found.access.mailbox.id };
	const threadRequest = includeThread && message.threadId
		? getMessageThreadForAnchor(env, { ...message, viewerId: user.id }, true)
		: null;
	const [scheduledJob, contactNames, attachments, unsubscribe, thread] = await Promise.all([
		message.direction === "outbound" && message.status === "queued"
			? db
				.select({ scheduledAt: outboundJobs.scheduledAt })
				.from(outboundJobs)
				.where(and(eq(outboundJobs.messageId, messageId), eq(outboundJobs.status, "queued"), isNotNull(outboundJobs.scheduledAt)))
				.limit(1)
			: Promise.resolve([]),
		threadRequest ? null : getMessageContactNames(env, message.userId, message.fromAddr, message.toAddr),
		threadRequest ? null : listMessageAttachments(env, messageId),
		getUnsubscribeUrlFromRawR2Key(env, message.rawR2Key),
		threadRequest,
	]);
	const { rawR2Key, textBody, htmlBody, ...header } = message;
	void rawR2Key;
	return {
		message: {
			...header,
			...(thread ? { fromContactName: thread.anchor.fromContactName, toContactName: thread.anchor.toContactName } : contactNames),
		},
		body: { textBody: textBody ?? null, htmlBody: htmlBody ?? null },
		attachments: thread?.anchor.attachments ?? attachments ?? [],
		...(includeThread ? { thread: thread?.messages ?? [] } : {}),
		unsubscribeUrl: unsubscribe?.url ?? null,
		unsubscribeViaBody: unsubscribe ? null : extractUnsubscribeLinkFromBody(htmlBody, textBody),
		scheduledAt: scheduledJob[0]?.scheduledAt?.toISOString() ?? null,
	};
}

export async function getMessageBodyForUser(env: CloudflareEnv, user: SessionUser, messageId: string) {
	const db = getDb(env);
	let found = await getMessageWithAccess(db, user, messageId);
	if (!found?.access.canRead || isOthersDraft(found.message, user.id)) return null;
	if (await openAccountMessage(env, messageId)) found = (await getMessageWithAccess(db, user, messageId)) ?? found;
	return { body: { textBody: found.message.textBody, htmlBody: found.message.htmlBody } };
}

export async function getMessageMetadataForUser(env: CloudflareEnv, user: SessionUser, messageId: string) {
	const db = getDb(env);
	const [message] = await db
		.select({ mailboxId: messages.mailboxId, rawR2Key: messages.rawR2Key, htmlBody: messages.htmlBody, textBody: messages.textBody, status: messages.status, privateDraft: messages.privateDraft, userId: messages.userId })
		.from(messages)
		.where(eq(messages.id, messageId))
		.limit(1);
	if (!message?.mailboxId || isOthersDraft(message, user.id)) return null;
	const access = await getMailboxAccessLevel(db, user, message.mailboxId);
	if (!access?.canRead) return null;
	const [attachments, unsubscribe] = await Promise.all([
		listMessageAttachments(env, messageId),
		getUnsubscribeUrlFromRawR2Key(env, message.rawR2Key),
	]);
	return {
		attachments,
		unsubscribeUrl: unsubscribe?.url ?? null,
		unsubscribeViaBody: unsubscribe ? null : extractUnsubscribeLinkFromBody(message.htmlBody, message.textBody),
	};
}
