import { recordActivity } from "@mailflare/plugin-sdk/host/lib/activity/record";
import { isEmailAppOn } from "@mailflare/plugin-sdk/host/lib/apps/mail-app";
import { and, eq } from "drizzle-orm";
import { collectPluginSpamSignals, emitAfterReceive } from "@mailflare/plugin-sdk/host/lib/plugins/host";
import { getDb } from "@mailflare/plugin-sdk/host/db";
import { messages, users } from "@mailflare/plugin-sdk/host/db/schema";
import { newId } from "@mailflare/plugin-sdk/host/lib/ids";
import { buildSnippet, parseRawMime } from "@mailflare/plugin-sdk/host/lib/email/parse";
import { matchReportAddress } from "@mailflare/plugin-sdk/host/lib/deliverability/report-address";
import { ingestReportMail, type BatchBudget } from "@mailflare/plugin-sdk/host/lib/deliverability/ingest";
import { readTrustedDmarcResult } from "@mailflare/plugin-sdk/host/lib/spam/analyzers/authentication";
import { boundParsedEmail } from "@mailflare/plugin-sdk/host/lib/email/inbound-limits";
import { resolveInboundAddress, resolveInboxRuleDestination } from "@mailflare/plugin-sdk/host/lib/email/routing";
import { dispatchWebhooks } from "@mailflare/plugin-sdk/host/lib/email/webhooks";
import { upsertContactFromAddress } from "@mailflare/plugin-sdk/host/lib/contacts/service";
import { getEmailAddress } from "@mailflare/plugin-sdk/host/lib/email/address";
import { sendMailboxAutoReply } from "@mailflare/plugin-sdk/host/lib/email/auto-reply";
import { recordDsnBounces } from "@mailflare/plugin-sdk/host/lib/deliverability/suppression";
import { storeMessageAttachments } from "@mailflare/plugin-sdk/host/lib/email/attachments";
import { registerInboundInvite } from "@mailflare/plugin-sdk/host/lib/calendar/invite-store";
import { isMissingTableError } from "@mailflare/plugin-sdk/host/lib/database-errors";
import { inboundAttachmentLimitReason } from "@mailflare/plugin-sdk/host/lib/email/inbound-attachments";
import { inboundMessageId } from "@mailflare/plugin-sdk/host/lib/email/inbound-id";
import { extractUnsubscribeLinkFromBody, extractUnsubscribeUrlFromRaw } from "@mailflare/plugin-sdk/host/lib/email/unsubscribe";
import { resolveThreadId } from "@mailflare/plugin-sdk/host/lib/email/threading";
import { applyFolderLabel } from "@mailflare/plugin-sdk/host/lib/labels/service";
import { normalizeMessageId } from "@mailflare/plugin-sdk/host/lib/email/thread-lookup";
import { analyzeSpam, observeSpamSender } from "@mailflare/plugin-sdk/host/lib/spam/service";
import { getMailboxNotificationUserIds, notifyUsersOfNewMessage } from "@mailflare/plugin-sdk/host/lib/realtime/utils";
import { scheduleAutoDraft } from "@mailflare/plugin-sdk/host/lib/agent/jobs/utils";
import { isSilentPromotion } from "@mailflare/plugin-sdk/host/lib/promotions/mode-utils";
import { loadPromotionModes, type PromotionMode } from "@mailflare/plugin-sdk/host/lib/promotions/settings";
import { buildNewMessageNotification } from "@mailflare/plugin-sdk/host/lib/email/inbound-notification";
import { readHeaderMap } from "@mailflare/plugin-sdk/host/lib/email/provider-trace";
import { isForwardedMarkerValid, MAILFLARE_FORWARDED_HEADER } from "./account-forwarding";
import { classifyInboundCategory } from "@mailflare/plugin-sdk/host/lib/promotions/classify";
import type { InboundQueueMessage } from "@mailflare/plugin-sdk/host/lib/email/inbound";

/** True when the address is a mailbox or alias owned by the user, so their own mail never counts as unread. */
export async function processInboundMessage(
	env: CloudflareEnv,
	payload: InboundQueueMessage,
	options: { reportBudget?: BatchBudget } = {},
): Promise<void> {
	// Mail queued before the Email app was switched off is dropped once, never retried.
	if (!(await isEmailAppOn(env))) {
		await env.BUCKET.delete(payload.rawR2Key).catch(() => undefined);
		return;
	}
	const db = getDb(env);
	// DMARC aggregate reports bypass mailboxes entirely (see report-address.ts); they are parsed into stats and discarded.
	const reportTarget = await matchReportAddress(env, payload.to);
	if (reportTarget) {
		// The From header, not the envelope sender: it is what the DMARC verdict aligned to.
		const from = Object.entries(payload.headers ?? {}).find(([name]) => name.toLowerCase() === "from")?.[1] ?? null;
		await ingestReportMail(env, reportTarget, { rawR2Key: payload.rawR2Key, authenticated: readTrustedDmarcResult(payload.headers, payload.verdicts) === "pass", from }, { batchBudget: options.reportBudget });
		return;
	}
	// The sender is passed so that sender-based block rules resolve the same way here as they
	// do in the Worker email handler.
	const marker = Object.entries(payload.headers ?? {}).find(([name]) => name.toLowerCase() === MAILFLARE_FORWARDED_HEADER.toLowerCase())?.[1];
	const decision = await resolveInboundAddress(db, payload.to, payload.from, { headers: payload.headers, alreadyForwarded: await isForwardedMarkerValid(env, marker, payload.headers ?? {}) });

	// Nothing references the raw object on these paths, so keep it from piling up in storage.
	const dropRaw = () => env.BUCKET.delete(payload.rawR2Key).catch((error) => console.error(`Raw cleanup failed for ${payload.rawR2Key}`, error));

	if (!decision) {
		console.warn(`No routing for inbound address: ${payload.to}`);
		await dropRaw();
		return;
	}

	if (decision.action === "reject") {
		console.warn(`Rejected inbound: ${payload.to}`);
		await dropRaw();
		return;
	}

	// A forward decision reaches the queue when the rule keeps a copy or the forward
	// failed; either way it is stored if there is a mailbox to store it in.
	if (!decision.mailbox) {
		await dropRaw();
		return;
	}
	const [stored] = await db.select({ id: messages.id }).from(messages).where(and(
		eq(messages.mailboxId, decision.mailbox.mailboxId),
		eq(messages.rawR2Key, payload.rawR2Key),
	)).limit(1);
	if (stored) {
		try {
			const [existing] = await db.select().from(messages).where(eq(messages.id, stored.id)).limit(1);
			if (existing && Date.now() - existing.createdAt.getTime() < 30 * 60_000) await scheduleAutoDraft(env, { mailboxId: decision.mailbox.mailboxId, sourceMessageId: existing.id, ownerUserId: decision.mailbox.userId, sender: existing.fromAddr, headers: payload.headers, status: existing.status, folderId: existing.folderId, spamVerdict: existing.spamVerdict, spamAnalysisError: existing.spamAnalysisError });
		} catch (error) { console.error("Auto-draft recovery failed", error); }
		return;
	}

	const raw = await env.BUCKET.get(payload.rawR2Key);
	if (!raw) {
		console.error(`Missing R2 object: ${payload.rawR2Key}`);
		return;
	}

	const buffer = await raw.arrayBuffer();
	let parsed: Awaited<ReturnType<typeof parseRawMime>>;
	try {
		parsed = boundParsedEmail(await parseRawMime(buffer));
	} catch (error) {
		// Deterministic: a retry would repeat the same expensive parse, so drop the message.
		console.warn(`Inbound MIME rejected for ${payload.to}`, error);
		await env.BUCKET.delete(payload.rawR2Key);
		return;
	}
	const attachmentLimitReason = inboundAttachmentLimitReason(parsed.attachments);
	if (attachmentLimitReason) {
		console.warn(`Inbound attachment limit reached for ${payload.to}: ${attachmentLimitReason}`);
		await env.BUCKET.delete(payload.rawR2Key);
		return;
	}
	const messageId = await inboundMessageId(payload.rawR2Key);
	const snippet = buildSnippet(parsed.text, parsed.html);
	const deliveredAddress = getEmailAddress(payload.to) || `${decision.mailbox.localPart}@${decision.mailbox.hostname}`;
	// Keep the whole To header so reply-all can address everyone; rules and
	// webhooks still see the envelope recipient the message was delivered to.
	const toAddr = parsed.toAddr ?? payload.to;
	const fromAddr = parsed.fromAddr ?? payload.from;
	const destination = await resolveInboxRuleDestination(db, {
		mailboxId: decision.mailbox.mailboxId,
		toAddress: payload.to,
		fromAddress: fromAddr,
		subject: parsed.subject,
		content: [parsed.text, parsed.html, snippet].filter(Boolean).join(" "),
		headers: payload.headers,
	});
	let spamAnalysis: Awaited<ReturnType<typeof analyzeSpam>> | null = null;
	let spamAnalysisError: string | null = null;
	const [owner] = await db.select({ enabled: users.spamProtectionEnabled, strictness: users.spamStrictness }).from(users).where(eq(users.id, decision.mailbox.userId)).limit(1);
	if (owner?.enabled !== false) {
		try {
			spamAnalysis = await analyzeSpam(env, {
				mailboxId: decision.mailbox.mailboxId,
				userId: decision.mailbox.userId,
				envelopeFrom: payload.from,
				headers: payload.headers,
				verdicts: payload.verdicts,
				senderIp: payload.senderIp,
				strictness: owner?.strictness,
				message: parsed,
				pluginSignals: (event) => collectPluginSpamSignals(env, event),
			});
		} catch (error) {
			spamAnalysisError = error instanceof Error ? error.message.slice(0, 300) : "Spam analysis failed";
			console.error(`Spam analysis failed for ${messageId}`, error);
		}
	}
	if (destination.status === "spam" && spamAnalysis) {
		spamAnalysis = {
			score: 100,
			verdict: "spam",
			signals: [{ id: "mailbox_rule_spam", score: 100, reason: "A mailbox rule marked this message as spam" }],
			fingerprint: spamAnalysis?.fingerprint ?? "",
		};
	}
	const status = destination.status === "received" && spamAnalysis?.verdict === "spam"
		? "spam"
		: destination.status;
	// A routing rule that names a folder applies that label. The message stays in the inbox.
	const filedLabelId = status === "spam" || status === "trash" ? null : destination.folderId;
	const folderId = null;
	// A contact the database cannot hold (e.g. an over-long address) must not lose the mail.
	const contact = await upsertContactFromAddress(env, {
		userId: decision.mailbox.userId,
		address: fromAddr,
		source: "inbound",
		// Spam senders are strangers at best; do not announce them to Gravatar.
		lookupAvatar: status !== "spam" && status !== "trash",
	}).catch((error) => {
		console.error(`Contact upsert failed for ${messageId}`, error);
		return null;
	});
	const { category, senderAddress } = await classifyInboundCategory(db, {
		mailboxId: decision.mailbox.mailboxId,
		from: fromAddr,
		headers: payload.headers ?? readHeaderMap(buffer),
		contactSource: contact?.source,
	});
	let threadId: string;
	try {
		threadId = await resolveThreadId(db, {
			mailboxId: decision.mailbox.mailboxId,
			messageId: parsed.messageId,
			inReplyTo: parsed.inReplyTo,
			references: parsed.references,
			senderAddress: getEmailAddress(fromAddr),
		});
	} catch (error) {
		console.error("Inbound thread lookup failed", {
			rawR2Key: payload.rawR2Key,
			recipient: payload.to,
			referenceCount: parsed.references.length,
			error,
		});
		threadId = normalizeMessageId(parsed.messageId) ?? newId("thr");
	}

	try {
		const inserted = await db.insert(messages).values({
			id: messageId,
			userId: decision.mailbox.userId,
			mailboxId: decision.mailbox.mailboxId,
			folderId,
			direction: "inbound",
			providerMessageId: parsed.messageId,
			fromAddr,
			toAddr,
			ccAddr: parsed.ccAddr,
			replyTo: parsed.replyTo,
			subject: parsed.subject,
			snippet,
			textBody: parsed.text,
			htmlBody: parsed.html,
			rawR2Key: payload.rawR2Key,
			status,
			// The From header is forgeable, so mail "from yourself" is not treated as already read.
			read: false,
			threadId,
			inReplyTo: parsed.inReplyTo,
			references: parsed.references.length ? parsed.references.join(" ") : null,
			hasUnsubscribe: !!extractUnsubscribeUrlFromRaw(buffer) || !!extractUnsubscribeLinkFromBody(parsed.html, parsed.text),
			category,
			senderAddress,
			spamScore: spamAnalysis?.score ?? null,
			spamVerdict: spamAnalysis?.verdict ?? null,
			spamSignals: spamAnalysis ? JSON.stringify(spamAnalysis.signals) : null,
			spamAnalyzedAt: spamAnalysis ? new Date() : null,
			spamAnalysisError,
		}).onConflictDoNothing().returning({ id: messages.id });
		if (filedLabelId) await applyFolderLabel(db, decision.mailbox.mailboxId, threadId || messageId, filedLabelId);
		if (!inserted.length) return;
		await storeMessageAttachments(env, messageId, parsed.attachments);
		if (status !== "spam" && status !== "trash") {
			try {
				await registerInboundInvite(env, { userId: decision.mailbox.userId, mailboxId: decision.mailbox.mailboxId, messageId, senderAddress: fromAddr, attachments: parsed.attachments });
			} catch (error) {
				// Calendar owns the invitation tables; after its data was removed an invitation is just a message.
				if (!isMissingTableError(error)) throw error;
			}
		}
		if (spamAnalysis) {
			try {
				await observeSpamSender(env, decision.mailbox.mailboxId, parsed, spamAnalysis.fingerprint);
			} catch (error) {
				console.error(`Spam reputation observation failed for ${messageId}`, error);
			}
			console.info(JSON.stringify({
				messageId,
				spamScore: spamAnalysis.score,
				verdict: spamAnalysis.verdict,
				signals: spamAnalysis.signals.map((signal) => signal.id),
			}));
		}
	} catch (error) {
		await db.delete(messages).where(eq(messages.id, messageId));
		throw error;
	}

	await emitAfterReceive(env, { messageId, mailboxId: decision.mailbox.mailboxId });
	// Once per stored message: a retried delivery returns above, and imports do not come through here.
	await recordActivity(env, { type: "email.received", targetUserId: decision.mailbox.userId, mailboxId: decision.mailbox.mailboxId, metadata: { kind: status } });

	// A returned message is still delivered to the mailbox; recording its failed recipients is best effort.
	try {
		await recordDsnBounces(env, { mailboxId: decision.mailbox.mailboxId, raw: buffer, authenticated: readTrustedDmarcResult(payload.headers, payload.verdicts) === "pass" });
	} catch (error) {
		console.error(`Bounce recording failed for ${messageId}`, error);
	}

	if (status === "received") {
		try {
			await sendMailboxAutoReply(env, {
				mailboxId: decision.mailbox.mailboxId,
				userId: decision.mailbox.userId,
				deliveredAddress,
				fromAddress: fromAddr,
				envelopeFrom: payload.from,
				incomingMessageId: parsed.messageId,
				headers: payload.headers,
			});
		} catch (error) {
			console.error(`Auto-reply failed for mailbox ${decision.mailbox.mailboxId}`, error);
		}
	}

	if (status === "spam" || status === "trash") {
		console.info(`No notification for ${messageId}: filed as ${status}`);
	} else {
		const notificationUserIds = await getMailboxNotificationUserIds(
			env,
			decision.mailbox.mailboxId,
			decision.mailbox.userId,
		);
		// Promotions a `separate` mailbox files away are not announced. Any lookup failure announces: delivery and notification never depend on this.
		const mode = category === "promotions"
			? (await loadPromotionModes(db, [decision.mailbox.mailboxId]).catch(() => new Map<string, PromotionMode>())).get(decision.mailbox.mailboxId)
			: undefined;
		await notifyUsersOfNewMessage(env, notificationUserIds, buildNewMessageNotification({
			messageId,
			mailboxId: decision.mailbox.mailboxId,
			fromAddr,
			contact,
			subject: parsed.subject,
			category,
		}), { silent: isSilentPromotion(category, mode) });
	}
	// Spam and blocked mail carry an unauthenticated From; consumers acting on it would be fooled.
	if (status !== "spam" && status !== "trash") {
		await dispatchWebhooks(env, decision.mailbox.userId, "message.inbound", {
			messageId,
			from: fromAddr,
			to: payload.to,
			cc: parsed.ccAddr ?? undefined,
			subject: parsed.subject,
			threadId,
			spamScore: spamAnalysis?.score,
			spamVerdict: spamAnalysis?.verdict,
			category,
		});
	}
	try {
		await scheduleAutoDraft(env, { mailboxId: decision.mailbox.mailboxId, sourceMessageId: messageId, ownerUserId: decision.mailbox.userId, sender: fromAddr, headers: payload.headers, status, folderId, spamVerdict: spamAnalysis?.verdict, spamAnalysisError });
	} catch (error) { console.error("Auto-draft scheduling failed", error); }
}
