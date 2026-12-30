import type { PluginContext, PluginDefinition, SpamSignalsEvent } from "@mailflare/plugin-sdk";
import type { SpamSignal } from "@/lib/spam/types";
import { DEFAULT_HOOK_TIMEOUT_MS, runHook } from "./bus-utils";

const HOOK = "email:spamSignals";
/** Scoring holds up delivery, so it gets less than the general hook limit. */
const MAX_TIMEOUT_MS = 5000;
const MAX_SIGNALS = 10;
const MAX_SCORE = 90;
const MIN_SCORE = -10;
const MAX_ID = 60;
const MAX_REASON = 300;
const MAX_METADATA = 1000;

/** Plain JSON of limited size, or nothing. */
function cleanMetadata(value: unknown): Record<string, unknown> | undefined {
	if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
	const json = JSON.stringify(value);
	return json && json.length <= MAX_METADATA ? (JSON.parse(json) as Record<string, unknown>) : undefined;
}

/** Cuts scores, the last ones first, until the plugin's total is inside its limits. */
function limitTotal(signals: SpamSignal[]): void {
	let total = signals.reduce((sum, signal) => sum + signal.score, 0);
	for (let index = signals.length - 1; index >= 0; index--) {
		const { score } = signals[index];
		const cut = total > MAX_SCORE ? Math.min(Math.max(score, 0), total - MAX_SCORE) : total < MIN_SCORE ? Math.max(Math.min(score, 0), total - MIN_SCORE) : 0;
		signals[index].score -= cut;
		total -= cut;
	}
}

/** What core accepts from one plugin. Anything malformed is left out. */
export function sanitizeSpamSignals(pluginId: string, result: unknown): SpamSignal[] {
	if (!Array.isArray(result)) return [];
	const signals: SpamSignal[] = [];
	for (const item of result.slice(0, MAX_SIGNALS)) {
		const { id, score, reason, metadata } = (item ?? {}) as Record<string, unknown>;
		if (typeof id !== "string" || !id || typeof reason !== "string" || typeof score !== "number" || !Number.isFinite(score)) continue;
		const extra = cleanMetadata(metadata);
		signals.push({
			id: `${pluginId}:${id.slice(0, MAX_ID)}`,
			score: Math.round(Math.max(-100, Math.min(100, score))),
			reason: reason.slice(0, MAX_REASON),
			...(extra ? { metadata: extra } : {}),
		});
	}
	limitTotal(signals);
	return signals;
}

/** Asks every plugin with the capability, one at a time. A plugin that fails or is slow adds nothing. */
export async function runSpamSignalHook(
	plugins: PluginDefinition[],
	event: SpamSignalsEvent,
	context: (plugin: PluginDefinition) => PluginContext,
	onError: (pluginId: string, error: unknown) => void,
): Promise<SpamSignal[]> {
	const allowed = plugins
		.filter((plugin) => plugin.hooks?.[HOOK] && plugin.capabilities.includes("messages:content"))
		.map((plugin) => {
			const definition = plugin.hooks![HOOK]!;
			return { ...plugin, hooks: { ...plugin.hooks, [HOOK]: { ...definition, timeout: Math.min(definition.timeout ?? DEFAULT_HOOK_TIMEOUT_MS, MAX_TIMEOUT_MS) } } };
		});
	const outcomes = await runHook(allowed, HOOK, {
		context,
		// Each plugin gets its own copy.
		event: () => ({ ...event, ...(event.sender ? { sender: { ...event.sender } } : {}), attachments: event.attachments.map((attachment) => ({ ...attachment })) }),
		onError: (pluginId, _hook, error) => onError(pluginId, error),
	});
	return outcomes.flatMap(({ pluginId, result }) => {
		try {
			return sanitizeSpamSignals(pluginId, result);
		} catch (error) {
			onError(pluginId, error);
			return [];
		}
	});
}
