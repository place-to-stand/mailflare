import type { IncomingMailAdapter } from "@mailflare/plugin-sdk/mail";
import type { BatchBudget } from "@/lib/deliverability/ingest";
import type { InboundQueueMessage } from "@/lib/email/inbound";
import type { IntakeActions, IntakeInput, IntakeResult } from "@/lib/email/intake-types";
import type { ProviderVerdicts } from "@/lib/spam/types";

export type ProviderMailInput = { provider: string; from: string; recipients: string[]; raw: ArrayBuffer; headers?: Record<string, string>; verdicts?: ProviderVerdicts };

/** What the Email app offers as `mail.incoming.v1`. */
export type IncomingMailServiceV1 = {
	handle(env: CloudflareEnv, message: IncomingMailAdapter): Promise<void>;
	intake(env: CloudflareEnv, input: IntakeInput, actions: IntakeActions): Promise<IntakeResult>;
	intakeProvider(env: CloudflareEnv, input: ProviderMailInput): Promise<{ delivered: number; dropped: string | null }>;
	process(env: CloudflareEnv, payload: InboundQueueMessage, options?: { reportBudget?: BatchBudget }): Promise<void>;
};
