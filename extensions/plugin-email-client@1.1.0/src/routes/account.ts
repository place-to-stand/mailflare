import { removeAccount, setCheckInterval } from "../server/accounts";
import { syncAccount } from "../server/sync";
import { accountRoute } from "./shared";

export const PATCH = accountRoute(async (account, { env, body }) => {
	await setCheckInterval(env, account, body.intervalMinutes);
	return { ok: true };
});

/** "Check now". */
export const POST = accountRoute(async (account, { env }) => ({ changed: await syncAccount(env, account) }));

/** Removes the connection and the local copy; call again while `remaining` is above 0. */
export const DELETE = accountRoute(async (account, { env }) => ({ remaining: await removeAccount(env, account) }));
