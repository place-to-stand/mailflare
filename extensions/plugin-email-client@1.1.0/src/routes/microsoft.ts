/** The two ends of "Sign in with Microsoft". Both are page visits, so they answer with redirects, not JSON. */
import { NextResponse } from "next/server";
import { appGate } from "@mailflare/plugin-sdk/host/lib/apps/gate";
import { getCurrentUser } from "@mailflare/plugin-sdk/host/lib/auth/cookies";
import { expectedRequestOrigin } from "@mailflare/plugin-sdk/host/lib/auth/origin";
import { getEnv } from "@mailflare/plugin-sdk/host/lib/cloudflare";
import { addMicrosoftAccount } from "../server/accounts";
import { fillIdentity } from "../server/identity";
import { authorizeUrl, newVerifier, redeemCode } from "../server/microsoft";
import { seal, unseal } from "../server/secrets";
import { syncAccount } from "../server/sync";

const STATE_CONTEXT = "email-client:microsoft-state";
const STATE_MINUTES = 10;

const redirectUri = (request: Request) => `${expectedRequestOrigin(request)}/api/email-client/oauth/microsoft/callback`;

/** The reason travels in a short-lived cookie, so a crafted link cannot put words on the screen. */
function failed(request: Request, error: unknown): NextResponse {
	const response = NextResponse.redirect(`${expectedRequestOrigin(request)}/email-accounts`);
	response.cookies.set("email_client_error", error instanceof Error ? error.message : "Something went wrong", { path: "/", maxAge: 60, sameSite: "lax" });
	return response;
}

function visit(handler: (env: CloudflareEnv, userId: string, request: Request) => Promise<NextResponse>) {
	return appGate("email-client", async (request: Request) => {
		const env = getEnv();
		const user = await getCurrentUser(env, request);
		if (!user) return NextResponse.redirect(`${expectedRequestOrigin(request)}/login`);
		return handler(env, user.id, request).catch((error) => failed(request, error));
	});
}

export const start = visit(async (env, userId, request) => {
	const verifier = newVerifier();
	const state = await seal(env, JSON.stringify({ userId, verifier, expires: Date.now() + STATE_MINUTES * 60_000 }), STATE_CONTEXT);
	return NextResponse.redirect(await authorizeUrl(env, { redirectUri: redirectUri(request), state, verifier }));
});

export const callback = visit(async (env, userId, request) => {
	const query = new URL(request.url).searchParams;
	const code = query.get("code");
	if (!code) throw new Error("The Microsoft sign-in was not completed");
	const state = await unseal(env, query.get("state") ?? "", STATE_CONTEXT)
		.then((value) => JSON.parse(value) as { userId: string; verifier: string; expires: number })
		.catch(() => null);
	// Only the person who started it can finish it.
	if (!state || state.userId !== userId || state.expires < Date.now()) throw new Error("The sign-in took too long. Try again.");
	const signIn = await redeemCode(env, { code, redirectUri: redirectUri(request), verifier: state.verifier });
	const { account, added } = await addMicrosoftAccount(env, userId, signIn);
	await syncAccount(env, account, { catchUp: added }).catch((error) => console.error("First sync failed", error));
	if (added) await fillIdentity(env, account);
	return NextResponse.redirect(`${expectedRequestOrigin(request)}/`);
});
