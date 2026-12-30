import type { TranslationKey } from "@mailflare/plugin-sdk/host/lib/i18n/types";
import { defaultTranslator } from "@mailflare/plugin-sdk/host/lib/i18n/utils";
import { authFetch } from "@mailflare/plugin-sdk/host/lib/auth/client";
import { requestError } from "@mailflare/plugin-sdk/host/lib/http/client-error";
import { formatUserDate } from "@mailflare/plugin-sdk/host/lib/time/utils";
import type {
	CreateWebhookInput,
	UpdateWebhookInput,
	Webhook,
	WebhookActivityData,
	WebhookDelivery,
	WebhookEvent,
} from "./types";

export const WEBHOOK_EVENTS: { value: WebhookEvent; labelKey: TranslationKey; hintKey: TranslationKey }[] = [
	{ value: "message.inbound", labelKey: "webhooks.event.inbound", hintKey: "webhooks.event.inboundHint" },
	{ value: "message.outbound", labelKey: "webhooks.event.outbound", hintKey: "webhooks.event.outboundHint" },
	{ value: "message.failed", labelKey: "webhooks.event.failed", hintKey: "webhooks.event.failedHint" },
];

export const DELIVERY_STATUS_LABELS = {
	pending: "webhooks.status.pending",
	delivered: "webhooks.status.delivered",
	failed: "webhooks.status.failed",
	retrying: "webhooks.status.retrying",
	exhausted: "webhooks.status.exhausted",
} as const satisfies Record<string, TranslationKey>;

export const ACTIVITY_SERIES: {
	key: "delivered" | "failed" | "retrying" | "pending";
	statuses: WebhookDelivery["status"][];
	labelKey: TranslationKey;
	color: string;
}[] = [
	{ key: "delivered", statuses: ["delivered"], labelKey: "webhooks.status.delivered", color: "bg-success-accent" },
	{ key: "failed", statuses: ["failed", "exhausted"], labelKey: "webhooks.status.failed", color: "bg-danger" },
	{ key: "retrying", statuses: ["retrying"], labelKey: "webhooks.status.retrying", color: "bg-warning" },
	{ key: "pending", statuses: ["pending"], labelKey: "webhooks.status.pending", color: "bg-line-strong" },
];

/** One entry per day, oldest first, ending today, in the browser's time zone. */
export function bucketByDay(points: WebhookActivityData["points"], count: number) {
	const days = Array.from({ length: count }, (_, index) => {
		const date = new Date();
		date.setDate(date.getDate() - (count - 1 - index));
		return {
			key: date.toDateString(),
			label: formatUserDate(date, { month: "short", day: "numeric" }),
			delivered: 0,
			failed: 0,
			retrying: 0,
			pending: 0,
			total: 0,
		};
	});
	const byKey = new Map(days.map((day) => [day.key, day]));
	for (const point of points) {
		const day = byKey.get(new Date(point.createdAt).toDateString());
		const series = ACTIVITY_SERIES.find((item) => item.statuses.includes(point.status));
		if (!day || !series) continue;
		day[series.key] += 1;
		day.total += 1;
	}
	return days;
}

async function readJson<T>(res: Response): Promise<T> {
	const json = (await res.json()) as T & { error?: unknown; code?: unknown };
	if (!res.ok) {
		throw requestError(json, defaultTranslator("domains.requestFailed"));
	}
	return json;
}

export async function fetchWebhooks(): Promise<Webhook[]> {
	const json = await readJson<{ webhooks: Webhook[] }>(await authFetch("/api/webhooks"));
	return json.webhooks ?? [];
}

export async function fetchActivity(): Promise<WebhookActivityData> {
	return readJson<WebhookActivityData>(await authFetch("/api/webhooks/events"));
}

export async function fetchDeliveries(webhookId: string): Promise<WebhookDelivery[]> {
	const json = await readJson<{ deliveries: WebhookDelivery[] }>(
		await authFetch(`/api/webhooks/${webhookId}/deliveries?limit=50`),
	);
	return json.deliveries ?? [];
}

export async function fetchEvents(webhookId: string | null): Promise<WebhookDelivery[]> {
	const filter = webhookId ? `&webhookId=${encodeURIComponent(webhookId)}` : "";
	const json = await readJson<{ events?: WebhookDelivery[] }>(await authFetch(`/api/webhooks/events?limit=100${filter}`));
	return json.events ?? [];
}

export async function createWebhook(input: CreateWebhookInput) {
	return readJson<{ id: string; secret: string }>(
		await authFetch("/api/webhooks", {
			method: "POST",
			// A 401 means "confirm it is you", not "signed out": the page opens the step-up dialog.
			redirectOnUnauthorized: false,
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(input),
		}),
	);
}

export async function updateWebhook(id: string, input: UpdateWebhookInput) {
	return readJson<{ ok: boolean; secret?: string }>(
		await authFetch(`/api/webhooks/${id}`, {
			method: "PATCH",
			redirectOnUnauthorized: false,
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(input),
		}),
	);
}

export async function deleteWebhook(id: string) {
	return readJson(await authFetch(`/api/webhooks/${id}`, { method: "DELETE" }));
}

export async function testWebhook(id: string) {
	return readJson<{ deliveryId: string; status: string }>(
		await authFetch(`/api/webhooks/${id}/test`, { method: "POST" }),
	);
}

export async function retryDelivery(webhookId: string, deliveryId: string) {
	return readJson<{ status: string }>(
		await authFetch(`/api/webhooks/${webhookId}/deliveries/${deliveryId}/retry`, {
			method: "POST",
		}),
	);
}

/** Drizzle timestamps arrive as epoch seconds when they bypass the column mapper. */
export function formatTimestamp(value: string | number | null | undefined): string {
	if (value === null || value === undefined) return "—";
	const numeric = typeof value === "number" ? value : Date.parse(String(value));
	if (!Number.isFinite(numeric)) return "—";
	const ms = numeric < 1e12 ? numeric * 1000 : numeric;
	return formatUserDate(new Date(ms), { dateStyle: "medium", timeStyle: "short" });
}

/** Time of day when today, "Mar 4" this year, otherwise "Mar 4, 2025". */
export function formatShortTime(value: string | number | null | undefined): string {
	if (value === null || value === undefined) return "—";
	const numeric = typeof value === "number" ? value : Date.parse(String(value));
	if (!Number.isFinite(numeric)) return "—";
	const date = new Date(numeric < 1e12 ? numeric * 1000 : numeric);
	const day = (input: Date) => formatUserDate(input, { year: "numeric", month: "short", day: "numeric" });
	const year = (input: Date) => formatUserDate(input, { year: "numeric" });
	const now = new Date();
	if (day(date) === day(now)) return formatUserDate(date, { timeStyle: "short" });
	if (year(date) === year(now)) return formatUserDate(date, { month: "short", day: "numeric" });
	return day(date);
}

export function formatDuration(ms: number | null): string {
	if (ms === null || ms === undefined) return "—";
	return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;
}

export function isRetryable(delivery: WebhookDelivery): boolean {
	return delivery.status !== "delivered";
}
