import { isMissingTableError } from "@mailflare/plugin-sdk/host/lib/database-errors";
import { listAccounts } from "./accounts";
import type { Account } from "./connect";
import { keyState } from "./secrets";

/** What must be in place before an account can be added, plus the caller's accounts when they can be read. */
export async function setupState(env: CloudflareEnv, userId: string): Promise<{ accounts: Account[]; missing: ("key" | "keyInvalid" | "database")[] }> {
	const key = keyState(env);
	const missing: ("key" | "keyInvalid" | "database")[] = key === "ok" ? [] : [key === "missing" ? "key" : "keyInvalid"];
	try {
		return { accounts: await listAccounts(env, userId), missing };
	} catch (error) {
		if (!isMissingTableError(error)) throw error;
		return { accounts: [], missing: [...missing, "database"] };
	}
}
