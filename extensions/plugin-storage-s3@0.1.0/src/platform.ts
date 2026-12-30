import { defineStorageConnector } from "@mailflare/plugin-sdk/platform";
import { openB2Bucket, presignPutUrl } from "./bucket";
import { describeProblem, getObjectStorageConfig } from "./config";

type Env = Readonly<Record<string, unknown>>;

const config = (env: Env) => getObjectStorageConfig(env as Parameters<typeof getObjectStorageConfig>[0]);

/** AWS S3, Backblaze B2 and other S3-compatible services. Also answers to `COWORKINC_STORAGE=backblaze`. */
export default defineStorageConnector({
	id: "s3",
	name: "S3-compatible storage",
	open: (env) => {
		const found = config(env);
		return found ? openB2Bucket(found) : null;
	},
	configured: (env) => !!config(env),
	problem: (env) => describeProblem(env as Parameters<typeof describeProblem>[0]),
	status: (env) => {
		const found = config(env);
		return found ? { provider: found.provider, bucket: found.bucket, endpoint: found.endpoint } : null;
	},
	presignPut: async (env, key, size, expiresSeconds) => {
		const found = config(env);
		if (!found) throw new Error("Object storage is not configured");
		return presignPutUrl(found, key, size, expiresSeconds);
	},
});
