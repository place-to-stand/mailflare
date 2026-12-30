import { NextResponse } from "next/server";
import { appGate } from "@mailflare/plugin-sdk/host/lib/apps/gate";
import { getCurrentUser } from "@mailflare/plugin-sdk/host/lib/auth/cookies";
import { getEnv } from "@mailflare/plugin-sdk/host/lib/cloudflare";
import { AccountError, ownAccount } from "../server/accounts";
import type { Account } from "../server/connect";

type Context = { params: Promise<Record<string, string>> };
type Input = { env: CloudflareEnv; userId: string; body: Record<string, unknown>; context: Context };

/** Signed in, app on, and errors as JSON. */
export function userRoute(handler: (input: Input) => Promise<unknown>) {
	return appGate("email-client", async (request: Request, context: Context) => {
		const env = getEnv();
		const user = await getCurrentUser(env, request);
		if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		// Changes need a JSON body, which another site cannot send without the browser asking first.
		if (request.method !== "GET" && !request.headers.get("content-type")?.includes("application/json")) {
			return NextResponse.json({ error: "Send JSON" }, { status: 415 });
		}
		const body = request.method === "GET" ? {} : ((await request.json().catch(() => ({}))) as Record<string, unknown>);
		try {
			return NextResponse.json(await handler({ env, userId: user.id, body, context }));
		} catch (error) {
			const status = error instanceof AccountError ? 400 : 502;
			return NextResponse.json({ error: error instanceof Error ? error.message : "Something went wrong" }, { status });
		}
	});
}

/** As `userRoute`, for one of the caller's own accounts (`[id]`). */
export function accountRoute(handler: (account: Account, input: Input) => Promise<unknown>) {
	return userRoute(async (input) => {
		const account = await ownAccount(input.env, input.userId, (await input.context.params).id);
		if (!account) throw new AccountError("Account not found");
		return handler(account, input);
	});
}
