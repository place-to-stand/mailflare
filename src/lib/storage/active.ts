import { S3_CONNECTOR, selectStorage, storageStatusOf, type StorageChoice } from "@/lib/storage/selection";
import type { StorageStatus } from "@/lib/storage/b2-types";
import { findStorageConnector, storagePlugins } from "@/lib/platform/registry";

/** The storage in use, from `COWORKINC_STORAGE` or else the variables that are set. Throws when the named one cannot be used. */
export function activeStorage(env: CloudflareEnv): StorageChoice {
	return selectStorage(env, storagePlugins());
}

/** The storage in use, as reported to admins. */
export function activeStorageStatus(env: CloudflareEnv): StorageStatus {
	return storageStatusOf(activeStorage(env), storagePlugins(), env);
}

/** What is half set up in the S3-compatible storage, or null. */
export function storageWarning(env: CloudflareEnv): string | null {
	return findStorageConnector(S3_CONNECTOR)?.problem?.(env as unknown as Record<string, unknown>) ?? null;
}
