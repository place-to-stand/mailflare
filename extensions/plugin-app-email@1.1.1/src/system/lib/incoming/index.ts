import type { IncomingMailServiceV1 } from "@mailflare/plugin-sdk/host/lib/email/incoming-service-types";

/* What core asks of the Email app when mail arrives. Each step is loaded on first use. */
export const incomingMail: IncomingMailServiceV1 = {
	handle: async (env, message) => (await import("./handler")).handleIncomingMail(env, message),
	intake: async (env, input, actions) => (await import("./intake")).intakeIncomingMail(env, input, actions),
	intakeProvider: async (env, input) => (await import("./provider-intake")).intakeProviderMail(env, input),
	process: async (env, payload, options) => (await import("./process")).processInboundMessage(env, payload, options),
};
