import { NextResponse } from "next/server";
import { and, desc, eq, gte } from "drizzle-orm";
import { getEnv } from "@/lib/cloudflare";
import { getDb } from "@/db";
import { webhookDeliveries, webhooks } from "@/db/schema";
import { requireSessionUser } from "@/lib/api/auth";
import { isPrimaryAdmin } from "@/lib/auth/admin";
import { parseLimit } from "@/lib/api/query-params";

const DAYS = 14;
const MAX_POINTS = 10_000;
const RECENT = 8;
const MAX_PAYLOAD_PREVIEW = 2000;

/**
 * Delivery activity across all of the caller's webhooks: points for the graph and the newest events.
 * With `limit`, answers the event list instead, optionally for one webhook (`webhookId`).
 */
export async function GET(request: Request) {
	const env = getEnv();
	const auth = await requireSessionUser(env, request);
	if (auth.error) return auth.error;
	const user = auth.user;
	if (!isPrimaryAdmin(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
	const db = getDb(env);
	const params = new URL(request.url).searchParams;
	if (params.has("limit")) {
		const webhookId = params.get("webhookId");
		const events = await db
			.select({
				id: webhookDeliveries.id,
				webhookId: webhookDeliveries.webhookId,
				target: webhooks.url,
				eventType: webhookDeliveries.eventType,
				status: webhookDeliveries.status,
				attempts: webhookDeliveries.attempts,
				maxAttempts: webhooks.maxAttempts,
				responseStatus: webhookDeliveries.responseStatus,
				error: webhookDeliveries.error,
				durationMs: webhookDeliveries.durationMs,
				lastAttemptAt: webhookDeliveries.lastAttemptAt,
				nextRetryAt: webhookDeliveries.nextRetryAt,
				createdAt: webhookDeliveries.createdAt,
				payload: webhookDeliveries.payload,
			})
			.from(webhookDeliveries)
			.innerJoin(webhooks, eq(webhooks.id, webhookDeliveries.webhookId))
			.where(and(eq(webhooks.userId, user.id), webhookId ? eq(webhooks.id, webhookId) : undefined))
			.orderBy(desc(webhookDeliveries.createdAt))
			.limit(parseLimit(params.get("limit"), 100, 200));
		return NextResponse.json({ events: events.map((row) => ({ ...row, payload: row.payload.slice(0, MAX_PAYLOAD_PREVIEW) })) });
	}
	const since = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000);

	const points = await db
		.select({ status: webhookDeliveries.status, createdAt: webhookDeliveries.createdAt })
		.from(webhookDeliveries)
		.innerJoin(webhooks, eq(webhooks.id, webhookDeliveries.webhookId))
		.where(and(eq(webhooks.userId, user.id), gte(webhookDeliveries.createdAt, since)))
		.orderBy(desc(webhookDeliveries.createdAt))
		.limit(MAX_POINTS);

	const recent = await db
		.select({
			id: webhookDeliveries.id,
			status: webhookDeliveries.status,
			eventType: webhookDeliveries.eventType,
			target: webhooks.url,
			createdAt: webhookDeliveries.createdAt,
		})
		.from(webhookDeliveries)
		.innerJoin(webhooks, eq(webhooks.id, webhookDeliveries.webhookId))
		.where(eq(webhooks.userId, user.id))
		.orderBy(desc(webhookDeliveries.createdAt))
		.limit(RECENT);

	// `list` tells the screen that the event list above exists.
	return NextResponse.json({ days: DAYS, points, recent, list: true });
}
