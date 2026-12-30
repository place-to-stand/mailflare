import { definePlugin } from "@mailflare/plugin-sdk";
import { getDb } from "@mailflare/plugin-sdk/host/db";
import { getSpamIntelligenceConfig } from "@mailflare/plugin-sdk/host/lib/spam/settings";
import type { SpamEngine } from "@mailflare/plugin-sdk/host/lib/spam/types";

/* The engine is loaded on first use, not when the server starts. */
const engine: SpamEngine = {
	async analyze(env, input) {
		const [{ analyzeSpam }, { ExternalSpamIntelligenceProvider }] = await Promise.all([import("./engine"), import("./providers/external")]);
		const intelligence = await getSpamIntelligenceConfig(env);
		return analyzeSpam(getDb(env), { ...input, brands: intelligence.brands, intelligenceProvider: new ExternalSpamIntelligenceProvider(intelligence, env.BUCKET) });
	},
	async observe(env, mailboxId, message, fingerprint) {
		const [{ getReputationKeys }, { recordReputationObservation }] = await Promise.all([import("./analyzers/reputation"), import("./repository")]);
		await recordReputationObservation(env, mailboxId, getReputationKeys(message, fingerprint));
	},
	async feedback(env, user, messageId, classification, access) {
		const { applySpamFeedback } = await import("./feedback");
		return applySpamFeedback(env, user, messageId, classification, access);
	},
};

export default definePlugin({
	id: "email-spamlite",
	version: "0.1.0",
	mailflare: ">=0.7.0",
	name: "Spam filter (SpamLite)",
	requires: ["app-email"],
	capabilities: ["messages:content"],
	hooks: { "email:spamEngine": { handler: () => engine } },
});
