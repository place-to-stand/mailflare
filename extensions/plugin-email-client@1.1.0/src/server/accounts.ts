/** Adding, changing and removing accounts. A removal only touches this installation, never the server. */
import { and, count, eq } from "drizzle-orm";
import { getDb } from "@mailflare/plugin-sdk/host/db";
import { domains, emailClientAccounts as accounts, emailClientMessages as map, mailboxes, messages, users } from "@mailflare/plugin-sdk/host/db/schema";
import { avatarPreviewKeyFor } from "@mailflare/plugin-sdk/host/lib/avatar-images";
import { EXTERNAL_ZONE_ID } from "@mailflare/plugin-sdk/host/lib/domains/external";
import { deleteMessageWithObjects } from "@mailflare/plugin-sdk/host/lib/email/message-cleanup";
import { newId } from "@mailflare/plugin-sdk/host/lib/ids";
import { pictureKey } from "./identity";
import { openAccount, secretContext, smtpConfig, type Account } from "./connect";
import { checkEndpoint, findProvider, INTERVALS, OTHER_PROVIDER, type Endpoint } from "./providers";
import { encryptionReady, seal } from "./secrets";
import { checkSmtp } from "./smtp";

export class AccountError extends Error {}

const DELETE_BATCH = 200;

export type AccountView = { id: string; mailboxId: string; email: string; provider: string; intervalMinutes: number; lastSyncedAt: string | null; lastError: string | null };

export const toView = (account: Account): AccountView => ({
	id: account.id,
	mailboxId: account.mailboxId,
	email: account.email,
	provider: account.provider,
	intervalMinutes: account.intervalMinutes,
	lastSyncedAt: account.lastSyncedAt?.toISOString() ?? null,
	lastError: account.lastError,
});

export async function listAccounts(env: CloudflareEnv, userId: string): Promise<Account[]> {
	return getDb(env).select().from(accounts).where(eq(accounts.userId, userId));
}

export async function ownAccount(env: CloudflareEnv, userId: string, id: string): Promise<Account | null> {
	const [account] = await getDb(env).select().from(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, userId))).limit(1);
	return account ?? null;
}

export type AddInput = { provider?: unknown; email?: unknown; password?: unknown; username?: unknown; displayName?: unknown; imap?: unknown; smtp?: unknown };

type Parsed = { email: string; localPart: string; hostname: string; password: string; provider: string; username: string; imap: Endpoint; smtp: Endpoint; displayName: string };

function parseInput(input: AddInput): Parsed {
	const email = String(input.email ?? "").trim().toLowerCase();
	const match = /^([a-z0-9!#$%&'*+/=?^_`{|}~.-]{1,64})@([a-z0-9.-]{3,253})$/.exec(email);
	if (!match) throw new AccountError("Enter a valid email address");
	const [, localPart, hostname] = match;
	const preset = findProvider(String(input.provider));
	if (preset?.oauth) throw new AccountError(`Sign in to ${preset.name} with its button`);
	const password = String(input.password ?? "");
	if (!password) throw new AccountError("Enter the password");
	if (!preset && input.provider !== OTHER_PROVIDER) throw new AccountError("Choose a provider");
	let imap, smtp;
	try {
		imap = preset?.imap ?? checkEndpoint("imap", input.imap);
		smtp = preset?.smtp ?? checkEndpoint("smtp", input.smtp);
	} catch (error) {
		throw new AccountError((error as Error).message);
	}
	// A known provider signs in with the address itself, so the address is proven and not just claimed.
	const username = preset ? email : String(input.username ?? "").trim() || email;
	const displayName = String(input.displayName ?? "").trim().slice(0, 100);
	return { email, localPart, hostname, password, provider: preset?.id ?? OTHER_PROVIDER, username, imap, smtp, displayName };
}

/** Both logins are tried before anything is saved. */
async function verify(env: CloudflareEnv, account: Account): Promise<void> {
	try {
		const session = await openAccount(env, account);
		await session.close();
		await checkSmtp(await smtpConfig(env, account));
	} catch (error) {
		throw new AccountError(`Could not sign in: ${error instanceof Error ? error.message : "no answer from the server"}.${findProvider(account.provider)?.oauth ? "" : " Many providers need an app password here."}`);
	}
}

/** Attaches an outside address to this account as one more inbox, readable by its owner only. */
export async function addAccount(env: CloudflareEnv, userId: string, input: AddInput): Promise<Account> {
	requireKey(env);
	return createAccount(env, userId, parseInput(input));
}

function requireKey(env: CloudflareEnv): void {
	if (!encryptionReady(env)) throw new AccountError("Set MAILFLARE_ENCRYPTION_KEY (at least 16 characters) on the server first");
}

/**
 * After a Microsoft sign-in: adds the address, or renews the sign-in of one this user already added. The IMAP and SMTP
 * logins with the token are what prove the address. `added` is false for a renewal.
 */
export async function addMicrosoftAccount(env: CloudflareEnv, userId: string, signIn: { email: string; name: string; refreshToken: string }): Promise<{ account: Account; added: boolean }> {
	requireKey(env);
	const email = signIn.email.trim().toLowerCase();
	const [localPart, hostname] = email.split("@");
	const preset = findProvider("outlook")!;
	const db = getDb(env);
	const [existing] = await db.select().from(accounts).where(and(eq(accounts.email, email), eq(accounts.userId, userId), eq(accounts.provider, preset.id))).limit(1);
	if (existing) {
		const account = { ...existing, secret: await seal(env, signIn.refreshToken, secretContext(existing)), lastError: null };
		await verify(env, account);
		await db.update(accounts).set({ secret: account.secret, lastError: null }).where(eq(accounts.id, account.id));
		return { account, added: false };
	}
	if (!localPart || !hostname) throw new AccountError("Microsoft did not give an email address for this sign-in");
	const account = await createAccount(env, userId, {
		email, localPart, hostname, password: signIn.refreshToken, provider: preset.id, username: email,
		imap: preset.imap, smtp: preset.smtp, displayName: signIn.name.trim().slice(0, 100),
	});
	return { account, added: true };
}

async function createAccount(env: CloudflareEnv, userId: string, parsed: Parsed): Promise<Account> {
	const { email, localPart, hostname } = parsed;

	const db = getDb(env);
	const [added] = await db.select({ id: accounts.id }).from(accounts).where(eq(accounts.email, email)).limit(1);
	if (added) throw new AccountError("This address has already been added");
	const [domain] = await db.select().from(domains).where(eq(domains.hostname, hostname)).limit(1);
	if (domain && domain.zoneId !== EXTERNAL_ZONE_ID) throw new AccountError(`${hostname} is a domain of this Mailflare. Create a mailbox for it instead.`);
	const [primary] = await db.select({ id: users.id }).from(users).where(eq(users.isPrimaryAdmin, true)).limit(1);

	const id = newId("eca");
	const identity = { id, userId, imapHost: parsed.imap.host, smtpHost: parsed.smtp.host };
	const account: Account = {
		...identity,
		mailboxId: newId("mbx"),
		email,
		provider: parsed.provider,
		username: parsed.username,
		secret: await seal(env, parsed.password, secretContext(identity)),
		imapPort: parsed.imap.port,
		imapSecurity: parsed.imap.security,
		smtpPort: parsed.smtp.port,
		smtpSecurity: parsed.smtp.security,
		intervalMinutes: 5,
		lastSyncedAt: null,
		lastViewedAt: new Date(),
		lastError: null,
		lockedUntil: null,
		createdAt: new Date(),
	};
	await verify(env, account);

	const domainId = domain?.id ?? newId("dom");
	// Shared by everyone on this address ending, so it belongs to the primary admin. "pending" keeps other
	// mailboxes that use all domains from getting addresses on it.
	if (!domain) await db.insert(domains).values({ id: domainId, userId: primary?.id ?? userId, hostname, zoneId: EXTERNAL_ZONE_ID, status: "pending", sendingProvider: "none", receivingProvider: "none" });
	await db.insert(mailboxes).values({ id: account.mailboxId, userId, domainId, localPart, displayName: parsed.displayName || email, useAllDomains: false });
	await db.insert(accounts).values(account);
	return account;
}

export async function setCheckInterval(env: CloudflareEnv, account: Account, minutes: unknown): Promise<void> {
	if (!INTERVALS.includes(Number(minutes))) throw new AccountError(`Check every ${INTERVALS.join(", ")} minutes`);
	await getDb(env).update(accounts).set({ intervalMinutes: Number(minutes) }).where(eq(accounts.id, account.id));
}

/**
 * Deletes the local copy in batches, then the connection. Returns how many messages are left; call again until 0.
 * The server keeps everything.
 */
export async function removeAccount(env: CloudflareEnv, account: Account): Promise<number> {
	const db = getDb(env);
	// Held so no sync runs meanwhile, and no mapping so no deletion is ever sent to the server.
	await db.update(accounts).set({ lockedUntil: new Date(Date.now() + 3_600_000) }).where(eq(accounts.id, account.id));
	await db.delete(map).where(eq(map.accountId, account.id));
	const batch = await db.select({ id: messages.id, rawR2Key: messages.rawR2Key }).from(messages).where(eq(messages.mailboxId, account.mailboxId)).limit(DELETE_BATCH);
	for (const message of batch) await deleteMessageWithObjects(env, db, message.id, message.rawR2Key);
	const [{ left }] = await db.select({ left: count() }).from(messages).where(eq(messages.mailboxId, account.mailboxId));
	if (left) return left;
	const [mailbox] = await db.select({ domainId: mailboxes.domainId }).from(mailboxes).where(eq(mailboxes.id, account.mailboxId)).limit(1);
	for (const key of [pictureKey(account.mailboxId), avatarPreviewKeyFor(pictureKey(account.mailboxId))]) await env.BUCKET.delete(key);
	await db.delete(accounts).where(eq(accounts.id, account.id));
	await db.delete(mailboxes).where(eq(mailboxes.id, account.mailboxId));
	if (mailbox) {
		const [{ used }] = await db.select({ used: count() }).from(mailboxes).where(eq(mailboxes.domainId, mailbox.domainId));
		if (!used) await db.delete(domains).where(and(eq(domains.id, mailbox.domainId), eq(domains.zoneId, EXTERNAL_ZONE_ID)));
	}
	return 0;
}

/** The Mailflare account was deleted or handed over: its added accounts go, so nobody else gets the password. */
export async function removeUserAccounts(env: CloudflareEnv, userId: string): Promise<void> {
	for (const account of await listAccounts(env, userId)) while (await removeAccount(env, account)) { /* next batch */ }
}
