import { AccountError } from "../server/accounts";
import { searchServer } from "../server/sync";
import { accountRoute } from "./shared";

export const POST = accountRoute(async (account, { env, body }) => {
	const query = String(body.query ?? "").trim().slice(0, 200);
	if (!query) throw new AccountError("Type something to search for");
	return { added: await searchServer(env, account, query) };
});
