import { getPrimaryDomain } from "@mailflare/plugin-sdk/host/lib/user";
import { addAccount, toView } from "../server/accounts";
import { fillIdentity } from "../server/identity";
import { setupState } from "../server/missing";
import { microsoftClient } from "../server/microsoft";
import { syncAccount } from "../server/sync";
import { userRoute } from "./shared";

export const GET = userRoute(async ({ env, userId }) => {
	const { accounts, missing } = await setupState(env, userId);
	return { accounts: accounts.map(toView), missing, microsoft: !!microsoftClient(env), mainDomain: (await getPrimaryDomain(env))?.hostname ?? null };
});

export const POST = userRoute(async ({ env, userId, body }) => {
	const account = await addAccount(env, userId, body);
	// The first copy. A failure here is shown on the account, which is already added.
	await syncAccount(env, account, { catchUp: true }).catch((error) => console.error("First sync failed", error));
	// After the first copy, which brings in the sent mail the name is read from.
	await fillIdentity(env, account);
	return { account: toView(account) };
});
