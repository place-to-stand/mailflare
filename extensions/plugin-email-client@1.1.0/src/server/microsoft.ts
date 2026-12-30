/**
 * "Sign in with Microsoft" (authorization code with PKCE). Outlook.com takes no password over IMAP or SMTP, so the
 * installation needs its own app registration in Microsoft Entra.
 */
const AUTHORITY = "https://login.microsoftonline.com/common/oauth2/v2.0";
const SCOPES = "https://outlook.office.com/IMAP.AccessAsUser.All https://outlook.office.com/SMTP.Send offline_access openid email profile";

export function microsoftClient(env: CloudflareEnv): { id: string; secret: string } | null {
	const values = env as unknown as Record<string, string | undefined>;
	const id = values.COWORKINC_MICROSOFT_CLIENT_ID?.trim();
	const secret = values.COWORKINC_MICROSOFT_CLIENT_SECRET?.trim();
	return id && secret ? { id, secret } : null;
}

function requireClient(env: CloudflareEnv) {
	const client = microsoftClient(env);
	if (!client) throw new Error("Outlook sign-in is not set up on this server");
	return client;
}

const base64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export const newVerifier = () => base64Url(crypto.getRandomValues(new Uint8Array(32)));

export async function authorizeUrl(env: CloudflareEnv, input: { redirectUri: string; state: string; verifier: string }): Promise<string> {
	const challenge = base64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input.verifier))));
	const query = new URLSearchParams({
		client_id: requireClient(env).id,
		response_type: "code",
		redirect_uri: input.redirectUri,
		scope: SCOPES,
		state: input.state,
		code_challenge: challenge,
		code_challenge_method: "S256",
		prompt: "select_account",
	});
	return `${AUTHORITY}/authorize?${query}`;
}

type TokenReply = { access_token?: string; refresh_token?: string; id_token?: string; expires_in?: number; error_description?: string };

async function token(env: CloudflareEnv, grant: Record<string, string>): Promise<TokenReply & { access_token: string }> {
	const client = requireClient(env);
	const response = await fetch(`${AUTHORITY}/token`, {
		method: "POST",
		body: new URLSearchParams({ client_id: client.id, client_secret: client.secret, ...grant }),
		signal: AbortSignal.timeout(15_000),
	});
	const reply = (await response.json().catch(() => ({}))) as TokenReply;
	if (!response.ok || !reply.access_token) {
		// The first line is the reason; the rest is trace ids.
		throw new Error(`Microsoft refused the sign-in: ${reply.error_description?.split("\n")[0]?.slice(0, 200) ?? response.status}. Sign in again.`);
	}
	return reply as TokenReply & { access_token: string };
}

export async function refreshAccess(env: CloudflareEnv, refreshToken: string) {
	const reply = await token(env, { grant_type: "refresh_token", refresh_token: refreshToken, scope: SCOPES });
	return { accessToken: reply.access_token, refreshToken: reply.refresh_token, expiresIn: reply.expires_in ?? 3600 };
}

/** The ID token comes straight from Microsoft over TLS, so it is read without checking its signature. */
export async function redeemCode(env: CloudflareEnv, input: { code: string; redirectUri: string; verifier: string }) {
	const reply = await token(env, { grant_type: "authorization_code", code: input.code, redirect_uri: input.redirectUri, code_verifier: input.verifier });
	const payload = reply.id_token?.split(".")[1]?.replace(/-/g, "+").replace(/_/g, "/");
	const claims = payload
		? (JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(payload), (char) => char.charCodeAt(0)))) as { email?: string; preferred_username?: string; name?: string })
		: {};
	if (!reply.refresh_token) throw new Error("Microsoft did not allow offline access");
	return { email: claims.email ?? claims.preferred_username ?? "", name: claims.name ?? "", refreshToken: reply.refresh_token };
}
