import type { StorageStatus } from "@/lib/storage/b2-types";

/** The names `COWORKINC_STORAGE` takes besides the id of a storage plugin. `backblaze` and `s3` are served by the `storage-s3` plugin. */
export const BUILTIN_STORAGE = ["backblaze", "s3", "r2", "files", "vercel-blob"] as const;

type StorageEnv = { COWORKINC_STORAGE?: string; MAILFLARE_STORAGE?: string; MAILFLARE_RUNTIME?: string };

/** What a storage plugin gives the selection: its id, whether its own variables are set, and what to report. */
export type StorageCandidate = {
	id: string;
	configured?(env: Readonly<Record<string, unknown>>): boolean;
	problem?(env: Readonly<Record<string, unknown>>): string | null;
	status?(env: Readonly<Record<string, unknown>>): { provider: string; bucket: string; endpoint: string } | null;
};

export type StorageChoice =
	| { source: "plugin"; provider: string }
	| { source: "platform"; provider: "r2" | "files" | "vercel-blob" };

/** The connector id of the S3-compatible plugin, which also serves Backblaze B2. */
export const S3_CONNECTOR = "s3";

/** The chosen storage cannot be used. The message names it and says what to do; nothing else is used instead. */
export class StorageSelectionError extends Error {}

/** `COWORKINC_STORAGE` (or the older `MAILFLARE_STORAGE`) as a name: trimmed, lower case, with `b2` as another spelling of `backblaze`. Null when unset. */
export function requestedStorage(env: Pick<StorageEnv, "COWORKINC_STORAGE" | "MAILFLARE_STORAGE">): string | null {
	const read = (value: unknown) => (typeof value === "string" ? value.trim().toLowerCase() : "");
	const value = read(env.COWORKINC_STORAGE) || read(env.MAILFLARE_STORAGE);
	if (!value) return null;
	return value === "b2" ? "backblaze" : value;
}

function runtimeProvider(env: StorageEnv): "r2" | "files" | "vercel-blob" {
	if (env.MAILFLARE_RUNTIME === "vercel") return "vercel-blob";
	return env.MAILFLARE_RUNTIME === "node" ? "files" : "r2";
}

const RUNTIME_NAME = { r2: "Cloudflare Workers", files: "the self-hosted Node server", "vercel-blob": "Vercel" } as const;

/**
 * Which storage serves `BUCKET`.
 *
 * `COWORKINC_STORAGE` set: exactly that one, ahead of everything else (`B2_*` and `S3_*` included). It is one of
 * `backblaze` (or `b2`), `s3`, `r2`, `files`, `vercel-blob`, or the id of a storage plugin. When it is missing from
 * the build, not set up or not available on this runtime, this throws and names it. It never falls back.
 *
 * Not set: B2 or S3, then another plugin whose variables are set, then the platform's own (R2 on Workers, files on
 * Node, Vercel Blob on Vercel).
 */
export function selectStorage(env: StorageEnv, candidates: StorageCandidate[]): StorageChoice {
	const named = requestedStorage(env);
	const vars = env as unknown as Readonly<Record<string, unknown>>;
	const plugins = candidates.filter((candidate) => candidate.id !== "r2").sort((a, b) => Number(b.id === S3_CONNECTOR) - Number(a.id === S3_CONNECTOR));
	if (!named) {
		const plugin = plugins.find((candidate) => candidate.configured?.(vars));
		if (plugin) return { source: "plugin", provider: plugin.id };
		return { source: "platform", provider: runtimeProvider(env) };
	}
	if (named === "backblaze" || named === "s3") {
		const label = named === "s3" ? "S3" : "Backblaze B2";
		const s3 = plugins.find((candidate) => candidate.id === S3_CONNECTOR);
		if (!s3) throw new StorageSelectionError(`COWORKINC_STORAGE=${named}, but the "storage-s3" plugin is not in this build.`);
		if (!s3.configured?.(vars)) throw new StorageSelectionError(`COWORKINC_STORAGE=${named}, but ${label} is not set up. ${s3.problem?.(vars) ?? ""}`.trim());
		return { source: "plugin", provider: S3_CONNECTOR };
	}
	if (named === "r2" || named === "files" || named === "vercel-blob") {
		if (runtimeProvider(env) !== named) throw new StorageSelectionError(`COWORKINC_STORAGE=${named}, but ${named} is only available on ${RUNTIME_NAME[named]}. Name a storage this runtime has, or unset COWORKINC_STORAGE.`);
		return { source: "platform", provider: named };
	}
	if (!plugins.some((candidate) => candidate.id === named)) {
		throw new StorageSelectionError(`COWORKINC_STORAGE=${named}, but there is no storage "${named}" in this build. Add its plugin to "plugins" in mailflare.config.json and redeploy, or use one of ${BUILTIN_STORAGE.join(", ")}.`);
	}
	return { source: "plugin", provider: named };
}

/** The storage status for a choice. Credentials are never part of it. */
export function storageStatusOf(choice: StorageChoice, candidates: StorageCandidate[] = [], env: object = {}): StorageStatus {
	const status = choice.source === "plugin" ? candidates.find((candidate) => candidate.id === choice.provider)?.status?.(env as Readonly<Record<string, unknown>>) : null;
	return { provider: choice.provider, configured: true, bucket: null, endpoint: null, ...status };
}
