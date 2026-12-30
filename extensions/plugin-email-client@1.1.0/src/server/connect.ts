import { eq } from "drizzle-orm";
import { getDb } from "@mailflare/plugin-sdk/host/db";
import { emailClientAccounts } from "@mailflare/plugin-sdk/host/db/schema";
import { openMailSocket } from "@mailflare/plugin-sdk/host/lib/mail-connectors/socket";
import { Imap } from "./imap";
import { refreshAccess } from "./microsoft";
import { findProvider } from "./providers";
import { seal, unseal } from "./secrets";
import type { SmtpConfig } from "./smtp";

export type Account = typeof emailClientAccounts.$inferSelect;

export const secretContext = (account: Pick<Account, "id" | "userId" | "imapHost" | "smtpHost">) =>
	`email-client:${account.id}:${account.userId}:${account.imapHost}:${account.smtpHost}`;

export const connector = (env: CloudflareEnv) => (options: { hostname: string; port: number; tls: "on" | "starttls" | "off" }) => openMailSocket(env, options);

const tokens = new Map<string, { accessToken: string; expires: number }>();

/** The saved secret is a password, or for a browser sign-in the refresh token that buys a short-lived access token. */
async function credential(env: CloudflareEnv, account: Account): Promise<{ password: string } | { accessToken: string }> {
	const cached = tokens.get(account.secret);
	if (cached && cached.expires > Date.now()) return { accessToken: cached.accessToken };
	const secret = await unseal(env, account.secret, secretContext(account));
	if (!findProvider(account.provider)?.oauth) return { password: secret };
	const fresh = await refreshAccess(env, secret);
	if (fresh.refreshToken && fresh.refreshToken !== secret) {
		account.secret = await seal(env, fresh.refreshToken, secretContext(account));
		await getDb(env).update(emailClientAccounts).set({ secret: account.secret }).where(eq(emailClientAccounts.id, account.id));
	}
	tokens.set(account.secret, { accessToken: fresh.accessToken, expires: Date.now() + (fresh.expiresIn - 120) * 1000 });
	return { accessToken: fresh.accessToken };
}

export async function openAccount(env: CloudflareEnv, account: Account): Promise<Imap> {
	const login = await credential(env, account);
	return Imap.open(connector(env), { host: account.imapHost, port: account.imapPort, security: account.imapSecurity }, account.username, "password" in login ? login.password : login);
}

export async function smtpConfig(env: CloudflareEnv, account: Account): Promise<SmtpConfig> {
	return {
		hostname: account.smtpHost,
		port: account.smtpPort,
		security: account.smtpSecurity,
		username: account.username,
		...(await credential(env, account)),
		clientName: account.email.slice(account.email.lastIndexOf("@") + 1),
		connect: connector(env),
	};
}
