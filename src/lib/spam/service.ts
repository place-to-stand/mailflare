import { and, eq, gte } from "drizzle-orm";
import { getDb } from "@/db";
import { auditLogs, spamFeedback } from "@/db/schema";
import { recordActivity } from "@/lib/activity/record";
import type { SessionUser } from "@/lib/auth/types";
import type { ParsedEmail } from "@/lib/email/parse";
import { createAuditLog } from "@/lib/mailboxes/audit";
import type { MailboxAccessLevel } from "@/lib/mailboxes/types";
import { emitSpamFeedback, getSpamEngine } from "@/lib/plugins/host";
import { applyBasicSpamFeedback } from "./basic-feedback";
import { analyzeSpam as analyzeBasic } from "./engine";
import { getSpamIntelligenceConfig } from "./settings";
import type { SpamAnalysisInput, SpamAnalysisResult, SpamClassification } from "./types";

/** Spam scoring and training: the enabled spam engine plugin, or core's basic checks without one. */
export async function analyzeSpam(env: CloudflareEnv, input: SpamAnalysisInput): Promise<SpamAnalysisResult> {
	const engine = await getSpamEngine(env);
	if (engine) return engine.analyze(env, input);
	const { brands } = await getSpamIntelligenceConfig(env);
	return analyzeBasic(getDb(env), { ...input, brands });
}

/** Lets the engine remember a delivered message's sender. */
export async function observeSpamSender(env: CloudflareEnv, mailboxId: string, message: ParsedEmail, fingerprint: string): Promise<void> {
	await (await getSpamEngine(env))?.observe(env, mailboxId, message, fingerprint);
}

export async function applySpamFeedback(env: CloudflareEnv, user: SessionUser, messageId: string, classification: SpamClassification, access?: MailboxAccessLevel | null): Promise<boolean> {
	const [before] = await getDb(env).select({ classification: spamFeedback.classification }).from(spamFeedback).where(eq(spamFeedback.messageId, messageId)).limit(1);
	// Stored times are whole seconds.
	const startedAt = new Date(Math.floor(Date.now() / 1000) * 1000);
	const done = await applyFeedback(env, user, messageId, classification, access);
	// Plugins hear of a change once, not of the same click again.
	if (done && before?.classification !== classification) {
		await emitSpamFeedback(env, messageId, classification);
		if (classification === "spam") await recordSpamReport(env, user.id, messageId, startedAt);
	}
	return done;
}

/** Core's basic checks and some engines log the report themselves; this covers an engine that does not. */
async function recordSpamReport(env: CloudflareEnv, userId: string, messageId: string, since: Date): Promise<void> {
	try {
		const [logged] = await getDb(env).select({ id: auditLogs.id }).from(auditLogs)
			.where(and(eq(auditLogs.messageId, messageId), eq(auditLogs.action, "email.spam_feedback"), gte(auditLogs.createdAt, since))).limit(1);
		if (!logged) await recordActivity(env, { type: "email.spam_reported", actorUserId: userId });
	} catch (error) {
		console.error("Spam report could not be recorded", error);
	}
}

async function applyFeedback(env: CloudflareEnv, user: SessionUser, messageId: string, classification: SpamClassification, access?: MailboxAccessLevel | null): Promise<boolean> {
	const engine = await getSpamEngine(env);
	if (engine) return engine.feedback(env, user, messageId, classification, access);
	const result = await applyBasicSpamFeedback(getDb(env), user, messageId, classification, access);
	if (typeof result === "string") await createAuditLog(env, { actorUserId: user.id, mailboxId: result, messageId, action: "email.spam_feedback", metadata: { classification } });
	return !!result;
}
