import { eq, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { messages, spamFeedback, spamReputation } from "@/db/schema";
import { excluded, greatest } from "@/db/sql";
import type { SessionUser } from "@/lib/auth/types";
import { getEmailAddress } from "@/lib/email/address";
import { getMailboxAccessLevel } from "@/lib/mailboxes/access";
import type { MailboxAccessLevel } from "@/lib/mailboxes/types";
import type { ReputationKey, SpamClassification } from "./types";
import { TOKENIZER_VERSION } from "./weights";

/**
 * "Spam" / "Not spam" without an engine plugin: moves the message and counts its sender for that mailbox only, in the
 * tables and shape the engines use. Returns the mailbox when something new was learned, true when only moved, else false.
 */
export async function applyBasicSpamFeedback(db: AppDatabase, user: SessionUser, messageId: string, classification: SpamClassification, access?: MailboxAccessLevel | null): Promise<string | boolean> {
	const [message] = await db.select({ mailboxId: messages.mailboxId, direction: messages.direction, fromAddr: messages.fromAddr }).from(messages).where(eq(messages.id, messageId)).limit(1);
	const mailboxId = message?.mailboxId;
	if (!mailboxId || message.direction !== "inbound") return false;
	const resolved = access === undefined ? await getMailboxAccessLevel(db, user, mailboxId) : access;
	if (!resolved?.canManage) return false;
	const move = db.update(messages).set({ status: classification === "spam" ? "spam" : "received", folderId: null }).where(eq(messages.id, messageId));
	const [previous] = await db.select().from(spamFeedback).where(eq(spamFeedback.messageId, messageId)).limit(1);
	const sender = getEmailAddress(message.fromAddr ?? "").toLowerCase();
	const keys: ReputationKey[] = previous ? JSON.parse(previous.reputationKeys) : sender ? [{ type: "email", key: sender }] : [];
	if (previous?.classification === classification || !keys.length) {
		await move;
		return true;
	}
	const now = new Date();
	const count = (target: SpamClassification, amount: 1 | -1) => keys.map((key) => {
		const spamCount = target === "spam" ? amount : 0;
		const hamCount = target === "ham" ? amount : 0;
		return db.insert(spamReputation)
			.values({ mailboxId, type: key.type, key: key.key, messagesSeen: amount > 0 ? 1 : 0, spamCount, hamCount, firstSeenAt: now, lastSeenAt: now })
			.onConflictDoUpdate({
				target: [spamReputation.mailboxId, spamReputation.type, spamReputation.key],
				set: {
					spamCount: greatest(0, sql`${spamReputation.spamCount} + ${excluded(spamReputation.spamCount)}`),
					hamCount: greatest(0, sql`${spamReputation.hamCount} + ${excluded(spamReputation.hamCount)}`),
					lastSeenAt: now,
				},
			});
	});
	await db.batch([
		...(previous ? count(previous.classification, -1) : []),
		...count(classification, 1),
		db.insert(spamFeedback)
			.values({ messageId, mailboxId, actorUserId: user.id, classification, trainingTokens: "[]", reputationKeys: JSON.stringify(keys), tokenizerVersion: TOKENIZER_VERSION, createdAt: now, updatedAt: now })
			.onConflictDoUpdate({ target: spamFeedback.messageId, set: { actorUserId: user.id, classification, updatedAt: now } }),
		move,
	] as never);
	return mailboxId;
}
