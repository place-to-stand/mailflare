import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { contacts } from "@/db/schema";
import { getEmailAddress } from "@/lib/email/address";
import { analyzeAuthentication } from "./analyzers/authentication";
import { isSharedMailDomain } from "./domain-utils";
import { analyzeSenderHistory } from "./sender-history";
import type { SpamAnalysisInput, SpamAnalysisResult, SpamBrand, SpamSignal } from "./types";
import { SPAM_STRICTNESS_THRESHOLDS, SPAM_THRESHOLDS } from "./weights";

/** On a domain, or under it, of a brand the admin added. A public mailbox domain never counts. */
function isOnBrandDomain(address: string, brands: SpamBrand[] = []): boolean {
	const host = address.slice(address.lastIndexOf("@") + 1);
	return brands.some((brand) => brand.domains.some((domain) => !isSharedMailDomain(domain) && (host === domain || host.endsWith(`.${domain}`))));
}

/**
 * The scoring core does on its own, when no plugin brings a spam engine: blocked senders, the receiving side's
 * authentication verdicts, what the user knows about the sender and what plugins add through `email:spamSignals`.
 * Plugins are told the facts only core has about the sender (`sender`), never the contacts themselves.
 */
export async function analyzeSpam(db: AppDatabase, input: SpamAnalysisInput): Promise<SpamAnalysisResult> {
	const spamThreshold = SPAM_STRICTNESS_THRESHOLDS[input.strictness ?? "normal"] ?? SPAM_THRESHOLDS.spam;
	const sender = getEmailAddress(input.message.fromAddr ?? input.envelopeFrom).toLowerCase();
	const [contact] = sender ? await db.select().from(contacts).where(and(eq(contacts.userId, input.userId), eq(contacts.email, sender))).limit(1) : [];
	if (contact?.blocked) return { score: 100, verdict: "spam", signals: [{ id: "blocked_sender", score: 100, reason: "Sender is blocked" }], fingerprint: "" };

	const signals: SpamSignal[] = [...analyzeAuthentication(input.headers, input.verdicts)];
	const failed = new Set(signals.map((signal) => signal.id));
	const authPolicyReason = failed.has("dmarc_failed")
		? "DMARC authentication failed"
		: failed.has("spf_failed") && failed.has("dkim_failed")
			? "Both SPF and DKIM authentication failed"
			: failed.has("provider_spam_verdict")
				? "The receiving mail provider classified this message as spam"
				: null;
	const history = sender
		? await analyzeSenderHistory(db, { mailboxId: input.mailboxId, sender, contactSource: contact?.source, authenticated: !authPolicyReason && failed.has("dmarc_passed") })
		: { signals: [], known: false, reported: false };
	signals.push(...history.signals);
	if (input.pluginSignals) {
		const { subject, fromAddr, replyTo, text, html, attachments } = input.message;
		const facts = { address: sender, verified: !authPolicyReason && failed.has("dmarc_passed"), known: history.known || isOnBrandDomain(sender, input.brands), reported: history.reported };
		signals.push(...await input.pluginSignals({ mailboxId: input.mailboxId, subject, from: fromAddr ?? input.envelopeFrom, replyTo, text, html, attachments: attachments.map(({ filename, type }) => ({ filename, type })), sender: facts }).catch(() => []));
	}
	const total = () => signals.reduce((sum, signal) => sum + signal.score, 0);
	if (authPolicyReason && total() < spamThreshold) signals.push({ id: "auth_policy", score: spamThreshold - total(), reason: `${authPolicyReason}; filed as spam by authentication policy` });
	const score = Math.max(0, Math.min(100, total()));
	const verdict = score >= spamThreshold ? "spam" : score >= SPAM_THRESHOLDS.suspicious ? "suspicious" : "inbox";
	return { score, verdict, signals, fingerprint: "" };
}
