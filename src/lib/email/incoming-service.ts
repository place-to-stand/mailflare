import type { IncomingMailAdapter } from "@mailflare/plugin-sdk/mail";
import { EMAIL_APP_OFF_REASON, isEmailAppOn } from "@/lib/apps/mail-app";
import { getService } from "@/lib/apps/registers";
import type { BatchBudget } from "@/lib/deliverability/ingest";
import type { InboundQueueMessage } from "@/lib/email/inbound";
import type { IncomingMailServiceV1, ProviderMailInput } from "@/lib/email/incoming-service-types";
import type { IntakeActions, IntakeInput, IntakeResult } from "@/lib/email/intake-types";

/*
 * Where mail enters core. Receiving itself belongs to the Email app. With the app off, or not in the build, mail is
 * refused where the sender can still be told and dropped where it cannot. An Email app that is on but offers no
 * receiving (a release older than this core) is a temporary failure: nothing is refused or deleted, so mail is retried.
 */
async function incoming(env: CloudflareEnv): Promise<IncomingMailServiceV1 | null> {
	const service = await getService<IncomingMailServiceV1>(env, "mail.incoming.v1");
	if (!service && (await isEmailAppOn(env))) throw new Error("The Email app in this build is too old to receive mail: update the app-email plugin and redeploy");
	return service;
}

export async function handleIncomingMail(env: CloudflareEnv, message: IncomingMailAdapter): Promise<void> {
	const service = await incoming(env);
	if (service) return service.handle(env, message);
	message.reject(EMAIL_APP_OFF_REASON);
}

export async function intakeIncomingMail(env: CloudflareEnv, input: IntakeInput, actions: IntakeActions): Promise<IntakeResult> {
	const service = await incoming(env);
	if (service) return service.intake(env, input, actions);
	await actions.reject?.(EMAIL_APP_OFF_REASON);
	return { action: "reject", reason: EMAIL_APP_OFF_REASON };
}

export async function intakeProviderMail(env: CloudflareEnv, input: ProviderMailInput): Promise<{ delivered: number; dropped: string | null }> {
	const service = await incoming(env);
	return service ? service.intakeProvider(env, input) : { delivered: 0, dropped: EMAIL_APP_OFF_REASON };
}

export async function processInboundMessage(env: CloudflareEnv, payload: InboundQueueMessage, options: { reportBudget?: BatchBudget } = {}): Promise<void> {
	const service = await incoming(env);
	if (service) return service.process(env, payload, options);
	// Queued before the Email app went away: dropped once, never retried.
	await env.BUCKET.delete(payload.rawR2Key).catch(() => undefined);
}
