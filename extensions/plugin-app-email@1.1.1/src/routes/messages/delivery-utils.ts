import { inArray } from "drizzle-orm";
import { getDb } from "@mailflare/plugin-sdk/host/db";
import { outboundJobs } from "@mailflare/plugin-sdk/host/db/schema";
import type { SessionUser } from "@mailflare/plugin-sdk/host/lib/auth/types";
import { readOutboundFailure } from "@mailflare/plugin-sdk/host/lib/email/outbound-failure";
import type { OutboundFailure } from "@mailflare/plugin-sdk/host/lib/email/outbound-failure-types";
import { getMailboxAccessLevel } from "@mailflare/plugin-sdk/host/lib/mailboxes/access";
import type { Message } from "@mailflare/plugin-sdk/host/hooks/types";

/** These rows come from the authorized message or conversation reader in a single mailbox. */
export async function readDeliveryFailures(
	env: CloudflareEnv,
	user: SessionUser,
	rows: Array<Pick<Message, "id" | "mailboxId" | "userId" | "status" | "direction" | "providerMessageId">>,
): Promise<Map<string, OutboundFailure>> {
	const candidates = rows.filter((row) => row.direction === "outbound" && (
		row.status === "failed" || (!row.providerMessageId && (row.status === "archived" || row.status === "sent"))
	));
	const result = new Map<string, OutboundFailure>(
		candidates.filter((row) => row.status === "failed").map(({ id }) => [id, { kind: "unconfirmed" }]),
	);
	if (!candidates.length) return result;

	const db = getDb(env);
	const mailboxId = candidates[0].mailboxId;
	const canRetry = mailboxId && candidates.some((row) => row.status === "failed" && row.userId === user.id)
		? (await getMailboxAccessLevel(db, user, mailboxId))?.canSendOnBehalf
		: false;
	for (let offset = 0; offset < candidates.length; offset += 90) {
		const batch = candidates.slice(offset, offset + 90);
		const jobs = await db.select({
			id: outboundJobs.id,
			messageId: outboundJobs.messageId,
			userId: outboundJobs.userId,
			status: outboundJobs.status,
			error: outboundJobs.error,
		}).from(outboundJobs).where(inArray(outboundJobs.messageId, batch.map(({ id }) => id)));
		for (const row of batch) {
			const matches = jobs.filter((job) => job.messageId === row.id);
			const [job] = matches;
			if (matches.length !== 1 || job?.status !== "failed") continue;
			const failure = readOutboundFailure(job.error, job.id);
			const retryVersion = canRetry && row.status === "failed" && row.mailboxId === mailboxId && row.userId === user.id
				&& job.userId === user.id && !row.providerMessageId && failure.retrySafe
				? failure.version
				: undefined;
			result.set(row.id, {
				kind: failure.kind,
				reference: failure.reference,
				outcomeUnknown: failure.kind === "temporary" && !failure.retrySafe,
				retryVersion,
			});
		}
	}
	return result;
}
