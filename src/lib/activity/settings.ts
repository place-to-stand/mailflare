import { createPluginStorage } from "@/lib/plugins/storage";

/** One record per switched-on type, so two changes at once never overwrite each other. No record means off. */
const SWITCHES = "activity-switches";
const store = (env: CloudflareEnv) => createPluginStorage(env, "$core");

/**
 * Switches are read on every received message, download and tool call, so they are kept in memory for a moment. Saving
 * clears it here; another Worker isolate or server process catches up when its copy expires.
 */
const CACHE_MS = 30_000;
let cached: { on: Set<string>; until: number } | null = null;

/** The types that are on. A failed read counts as all off. */
export async function readActivitySwitches(env: CloudflareEnv): Promise<Set<string>> {
	if (cached && Date.now() < cached.until) return cached.on;
	try {
		const rows = await store(env).list<{ type: string }>(SWITCHES);
		const on = new Set(rows.map((row) => row.id));
		cached = { on, until: Date.now() + CACHE_MS };
		return on;
	} catch {
		return new Set();
	}
}

export async function setActivitySwitch(env: CloudflareEnv, type: string, on: boolean): Promise<void> {
	if (on) await store(env).put(SWITCHES, type, { type });
	else await store(env).delete(SWITCHES, type);
	cached = null;
}
