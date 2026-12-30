import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { spamReputation } from "@/db/schema";
import { isMissingTableError } from "@/lib/database-errors";
import type { SpamSignal } from "./types";
import { SPAM_WEIGHTS } from "./weights";

/**
 * What this user and this mailbox know about a sender: reports raise the score; a saved or written-to contact and
 * "Not spam" lower it, but only for mail that passed DMARC, so a forged From address inherits nothing. `known` and
 * `reported` are about the address alone; whoever reads `known` must check DMARC itself.
 */
export async function analyzeSenderHistory(db: AppDatabase, input: { mailboxId: string; sender: string; contactSource?: string; authenticated: boolean }): Promise<{ signals: SpamSignal[]; known: boolean; reported: boolean }> {
	const [record] = await db.select().from(spamReputation)
		.where(and(eq(spamReputation.mailboxId, input.mailboxId), eq(spamReputation.type, "email"), eq(spamReputation.key, input.sender)))
		.limit(1)
		.catch((error) => {
			if (isMissingTableError(error)) return [];
			throw error;
		});
	if (record && record.spamCount > record.hamCount) {
		return { signals: [{ id: "reported_sender", score: SPAM_WEIGHTS.reputation.establishedSpam, reason: "You have marked mail from this sender as spam" }], known: false, reported: true };
	}
	// One reason only, the strongest: they are the same fact, that you know this sender.
	const signal: SpamSignal | null = input.contactSource === "outbound"
		? { id: "previously_sent", score: SPAM_WEIGHTS.relationships.previouslySentTo, reason: "You have previously sent email to this address" }
		: input.contactSource === "manual" || input.contactSource === "import"
			? { id: "manual_contact", score: SPAM_WEIGHTS.relationships.manuallySavedContact, reason: "Sender is in your saved or imported contacts" }
			: record && record.hamCount > record.spamCount
				? { id: "marked_not_spam", score: SPAM_WEIGHTS.reputation.establishedHam, reason: "You have marked mail from this sender as not spam" }
				: null;
	return { signals: signal && input.authenticated ? [signal] : [], known: !!signal, reported: false };
}
