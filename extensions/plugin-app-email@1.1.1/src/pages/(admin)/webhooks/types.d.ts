export type WebhookEvent = "message.inbound" | "message.outbound" | "message.failed";

export type WebhookDeliveryStats = {
	total: number;
	delivered: number;
	failing: number;
	pending: number;
	lastAttemptAt: number | null;
};

export type Webhook = {
	id: string;
	url: string;
	description: string | null;
	events: WebhookEvent[];
	enabled: boolean;
	maxAttempts: number;
	createdAt: string | number;
	stats: WebhookDeliveryStats;
};

export type WebhookDelivery = {
	id: string;
	eventType: string;
	status: "pending" | "delivered" | "failed" | "retrying" | "exhausted";
	attempts: number;
	maxAttempts: number;
	responseStatus: number | null;
	error: string | null;
	durationMs: number | null;
	lastAttemptAt: string | number | null;
	nextRetryAt: string | number | null;
	createdAt: string | number;
	payload?: string;
	/** Set in the list across all webhooks. */
	webhookId?: string;
	target?: string;
};

export type CreateWebhookInput = {
	url: string;
	description?: string;
	events: WebhookEvent[];
	maxAttempts: number;
	/** Step-up grant, sent when the server asks to confirm the webhook. */
	stepUpToken?: string;
};

export type UpdateWebhookInput = {
	stepUpToken?: string;
	url?: string;
	description?: string | null;
	events?: WebhookEvent[];
	enabled?: boolean;
	maxAttempts?: number;
	rotateSecret?: true;
};

export type WebhookActivityData = {
	/** Missing on a Mailflare without the event list. */
	list?: boolean;
	days: number;
	points: { status: WebhookDelivery["status"]; createdAt: string | number }[];
	recent: {
		id: string;
		eventType: string;
		status: WebhookDelivery["status"];
		target: string;
		createdAt: string | number;
	}[];
};
