/** What the system asks of this app (the `mail.accounts` register). */
import { eq } from "drizzle-orm";
import type { OutboundProviderMessage } from "@mailflare/plugin-sdk/mail";
import { getDb } from "@mailflare/plugin-sdk/host/db";
import { emailClientAccounts, emailClientMessages } from "@mailflare/plugin-sdk/host/db/schema";
import { isMissingTableError } from "@mailflare/plugin-sdk/host/lib/database-errors";

/** Before the app's migration has run there are no outside accounts, so every mailbox is an ordinary one. */
async function orWithout<T>(work: () => Promise<T>, without: T): Promise<T> {
	try {
		return await work();
	} catch (error) {
		if (isMissingTableError(error)) return without;
		throw error;
	}
}

export async function sender(env: CloudflareEnv, mailboxId: string) {
	const [account] = await orWithout(() => getDb(env).select().from(emailClientAccounts).where(eq(emailClientAccounts.mailboxId, mailboxId)).limit(1), []);
	if (!account) return null;
	const { sendFromAccount } = await import("./send");
	return (message: OutboundProviderMessage) => sendFromAccount(env, account, message);
}

export async function open(env: CloudflareEnv, messageId: string): Promise<boolean> {
	return orWithout(async () => (await import("./bodies")).openMessage(env, messageId), false);
}

export async function deleted(env: CloudflareEnv, messageId: string): Promise<void> {
	await orWithout(async () => {
		await getDb(env).update(emailClientMessages).set({ deleted: true }).where(eq(emailClientMessages.messageId, messageId));
	}, undefined);
}
