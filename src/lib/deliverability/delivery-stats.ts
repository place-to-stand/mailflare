import { and, asc, eq, gte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { deliveryDailyStats as stats } from "@/db/schema";
import { isMissingTableError } from "@/lib/database-errors";

export type DeliveryCounts = { sent: number; bounced: number; complained: number };
export type DeliveryDay = DeliveryCounts & { day: string };

const DAY_MS = 86_400_000;
const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Adds to today's counters. Counting never breaks sending or bounce handling: before the migration it does nothing, and other failures are only logged. */
export async function countDelivery(env: CloudflareEnv, domainId: string, counts: Partial<DeliveryCounts>, now = Date.now()): Promise<void> {
	const { sent = 0, bounced = 0, complained = 0 } = counts;
	if (!sent && !bounced && !complained) return;
	const day = isoDay(now);
	try {
		await getDb(env).insert(stats).values({ id: `${domainId}:${day}`, domainId, day, sent, bounced, complained }).onConflictDoUpdate({
			target: stats.id,
			set: { sent: sql`${stats.sent} + ${sent}`, bounced: sql`${stats.bounced} + ${bounced}`, complained: sql`${stats.complained} + ${complained}` },
		});
	} catch (error) {
		if (!isMissingTableError(error)) console.error("Delivery count skipped", error);
	}
}

/** One entry per day, oldest first and ending today, with zeros for quiet days. */
export async function getDeliveryStats(env: CloudflareEnv, domainId: string, days: number, now = Date.now()): Promise<DeliveryDay[]> {
	const first = isoDay(now - (days - 1) * DAY_MS);
	const rows = await getDb(env).select({ day: stats.day, sent: stats.sent, bounced: stats.bounced, complained: stats.complained })
		.from(stats).where(and(eq(stats.domainId, domainId), gte(stats.day, first))).orderBy(asc(stats.day));
	const byDay = new Map(rows.map((row) => [row.day, row]));
	return Array.from({ length: days }, (_, index) => {
		const day = isoDay(now - (days - 1 - index) * DAY_MS);
		const row = byDay.get(day);
		return { day, sent: Number(row?.sent ?? 0), bounced: Number(row?.bounced ?? 0), complained: Number(row?.complained ?? 0) };
	});
}
