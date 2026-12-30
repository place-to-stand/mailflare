import type { B2Config } from "./types";

type S3Name = "PROVIDER" | "ENDPOINT" | "BUCKET" | "REGION" | "ACCESS_KEY_ID" | "SECRET_ACCESS_KEY";

type B2Env = Partial<Record<
	| "B2_KEY_ID" | "B2_APPLICATION_KEY" | "B2_BUCKET" | "B2_ENDPOINT"
	| "AWS_ACCESS_KEY_ID" | "AWS_SECRET_ACCESS_KEY" | "AWS_REGION" | "AWS_DEFAULT_REGION"
	| "COWORKINC_STORAGE" | "MAILFLARE_STORAGE"
	| `${"COWORKINC_" | "MAILFLARE_" | ""}S3_${S3Name}`, string>>;

const ENDPOINT_PATTERN = /^s3\.([a-z0-9-]+)\.backblazeb2\.com$/;

/** Accepts `s3.us-west-004.backblazeb2.com` with or without a scheme or trailing slash. */
export function normalizeB2Endpoint(value: string): string {
	return value.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "").toLowerCase();
}

export function b2RegionFromEndpoint(endpoint: string): string | null {
	return ENDPOINT_PATTERN.exec(endpoint)?.[1] ?? null;
}

/**
 * Backblaze B2 settings from the Worker environment (B2_KEY_ID, B2_APPLICATION_KEY, B2_BUCKET, B2_ENDPOINT).
 * Returns null when any is missing, which leaves the R2 binding (or local files) in use.
 */
export function getB2Config(env: B2Env): B2Config | null {
	const keyId = env.B2_KEY_ID?.trim();
	const applicationKey = env.B2_APPLICATION_KEY?.trim();
	const bucket = env.B2_BUCKET?.trim();
	const endpoint = env.B2_ENDPOINT ? normalizeB2Endpoint(env.B2_ENDPOINT) : "";
	if (!keyId || !applicationKey || !bucket || !endpoint) return null;
	const region = b2RegionFromEndpoint(endpoint);
	if (!region) return null;
	return { keyId, applicationKey, bucket, endpoint, region };
}

const AWS_REGION_PATTERN = /^[a-z]{2}(-gov|-iso[a-z]?)?-[a-z]+-\d$/;
const REGION_PATTERN = /^[a-z0-9-]+$/;

/** The services `COWORKINC_S3_PROVIDER` knows the address of, from the region. `custom` takes `COWORKINC_S3_ENDPOINT`. */
const S3_ENDPOINTS: Record<string, (region: string) => string> = {
	aws: (region) => `s3.${region}.amazonaws.com`,
	backblaze: (region) => `s3.${region}.backblazeb2.com`,
	wasabi: (region) => `s3.${region}.wasabisys.com`,
	digitalocean: (region) => `${region}.digitaloceanspaces.com`,
};

/** An S3 setting: `COWORKINC_S3_*`, else the older `MAILFLARE_S3_*` or `S3_*` name. Empty counts as unset. */
export function s3Setting(env: B2Env, name: S3Name): string | undefined {
	return env[`COWORKINC_S3_${name}`]?.trim() || env[`MAILFLARE_S3_${name}`]?.trim() || env[`S3_${name}`]?.trim() || undefined;
}

const s3Provider = (env: B2Env) => s3Setting(env, "PROVIDER")?.toLowerCase() ?? "aws";

function parseCustomEndpoint(value: string | undefined): Pick<B2Config, "endpoint" | "basePath" | "insecure"> | null {
	const text = value?.trim();
	if (!text) return null;
	try {
		const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
		if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password || url.search || url.hash) return null;
		const basePath = url.pathname.replace(/\/+$/, "");
		return { endpoint: url.host, ...(basePath && { basePath }), ...(url.protocol === "http:" && { insecure: true }) };
	} catch {
		return null;
	}
}

/**
 * S3 settings: AWS unless `COWORKINC_S3_PROVIDER` names another service. Every provider takes COWORKINC_S3_BUCKET,
 * COWORKINC_S3_ACCESS_KEY_ID and COWORKINC_S3_SECRET_ACCESS_KEY. Only AWS falls back to the AWS_* variables the SES integration uses,
 * so AWS keys are never sent to another service. `B2_*` wins when both are configured.
 */
export function getS3Config(env: B2Env): B2Config | null {
	const provider = s3Provider(env);
	const aws = provider === "aws";
	const bucket = s3Setting(env, "BUCKET");
	const keyId = s3Setting(env, "ACCESS_KEY_ID") ?? (aws ? env.AWS_ACCESS_KEY_ID?.trim() : undefined);
	const applicationKey = s3Setting(env, "SECRET_ACCESS_KEY") ?? (aws ? env.AWS_SECRET_ACCESS_KEY?.trim() : undefined);
	if (!bucket || !keyId || !applicationKey) return null;
	if (provider === "custom") {
		const location = parseCustomEndpoint(s3Setting(env, "ENDPOINT"));
		if (!location) return null;
		// Path-style (host/bucket/key) is what MinIO, R2 and most self-hosted services accept.
		return { keyId, applicationKey, bucket, region: s3Setting(env, "REGION") ?? "us-east-1", pathStyle: true, ...location };
	}
	const region = s3Setting(env, "REGION") ?? (aws ? (env.AWS_REGION ?? env.AWS_DEFAULT_REGION)?.trim() : undefined);
	if (!Object.hasOwn(S3_ENDPOINTS, provider) || !region || !(aws ? AWS_REGION_PATTERN : REGION_PATTERN).test(region)) return null;
	return { keyId, applicationKey, bucket, region, endpoint: S3_ENDPOINTS[provider](region) };
}

/** What S3 needs for the chosen provider. */
export function describeS3Problem(env: B2Env): string {
	const provider = s3Provider(env);
	if (provider === "aws") return "AWS S3 needs COWORKINC_S3_BUCKET, COWORKINC_S3_REGION and credentials (COWORKINC_S3_ACCESS_KEY_ID and COWORKINC_S3_SECRET_ACCESS_KEY, or AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY).";
	if (provider === "custom") return "COWORKINC_S3_PROVIDER=custom needs COWORKINC_S3_ENDPOINT (an http or https address), COWORKINC_S3_BUCKET, COWORKINC_S3_ACCESS_KEY_ID and COWORKINC_S3_SECRET_ACCESS_KEY.";
	if (!Object.hasOwn(S3_ENDPOINTS, provider)) return `COWORKINC_S3_PROVIDER must be one of ${[...Object.keys(S3_ENDPOINTS), "custom"].join(", ")}.`;
	return `COWORKINC_S3_PROVIDER=${provider} needs COWORKINC_S3_BUCKET, COWORKINC_S3_REGION, COWORKINC_S3_ACCESS_KEY_ID and COWORKINC_S3_SECRET_ACCESS_KEY.`;
}

/** `COWORKINC_STORAGE` (or the older `MAILFLARE_STORAGE`), with `b2` as another spelling of `backblaze`. */
function namedStorage(env: B2Env): string {
	const value = (env.COWORKINC_STORAGE?.trim() || env.MAILFLARE_STORAGE?.trim() || "").toLowerCase();
	return value === "b2" ? "backblaze" : value;
}

/** The bucket this plugin serves: the one the storage setting names, else Backblaze B2 ahead of S3. */
export function getObjectStorageConfig(env: B2Env): (B2Config & { provider: "backblaze" | "s3" }) | null {
	const named = namedStorage(env);
	const b2 = named === "s3" ? null : getB2Config(env);
	if (b2) return { ...b2, provider: "backblaze" };
	const s3 = named === "backblaze" ? null : getS3Config(env);
	return s3 ? { ...s3, provider: "s3" } : null;
}

/** Why the bucket cannot be used, or null when nothing is wrong. */
export function describeProblem(env: B2Env): string | null {
	if (getObjectStorageConfig(env)) return null;
	const named = namedStorage(env);
	if (named === "s3") return describeS3Problem(env);
	if (named === "backblaze") return describeB2Problem({ ...env, COWORKINC_S3_BUCKET: undefined, MAILFLARE_S3_BUCKET: undefined, S3_BUCKET: undefined }) ?? "Set B2_KEY_ID, B2_APPLICATION_KEY, B2_BUCKET and B2_ENDPOINT.";
	return describeB2Problem(env);
}

/** Names the variables that are set without exposing values, so a half-finished setup can be diagnosed. */
export function describeB2Problem(env: B2Env): string | null {
	if (!getB2Config(env) && !(env.B2_KEY_ID || env.B2_APPLICATION_KEY || env.B2_BUCKET || env.B2_ENDPOINT) && s3Setting(env, "BUCKET") && !getS3Config(env)) {
		return describeS3Problem(env);
	}
	const present = [env.B2_KEY_ID, env.B2_APPLICATION_KEY, env.B2_BUCKET, env.B2_ENDPOINT].filter((value) => value?.trim()).length;
	if (present === 0 || getB2Config(env)) return null;
	if (getS3Config(env)) return null;
	if (present < 4) return "Backblaze B2 needs B2_KEY_ID, B2_APPLICATION_KEY, B2_BUCKET and B2_ENDPOINT together.";
	return "B2_ENDPOINT must look like s3.us-west-004.backblazeb2.com.";
}
