import { definePlugin } from "@mailflare/plugin-sdk";

function keyError(key: string | undefined): string | null {
	if (!key) return "MAILFLARE_ENCRYPTION_KEY is not set";
	return key.length < 16 ? "MAILFLARE_ENCRYPTION_KEY is too short" : null;
}

/**
 * Outside accounts (Gmail, any IMAP/SMTP server) as mailboxes of the inbox. The server is the source of truth; this keeps
 * a partial copy in step. Screens and handlers live in `./pages` and `./routes`.
 */
export default definePlugin({
	id: "email-client",
	version: "1.1.0",
	mailflare: ">=0.6.0",
	name: "Email accounts",
	description: "Add Gmail, Outlook or any IMAP/SMTP account and use it inside the inbox.",
	capabilities: ["env"],
	env: ["MAILFLARE_ENCRYPTION_KEY", "COWORKINC_MICROSOFT_CLIENT_ID", "COWORKINC_MICROSOFT_CLIENT_SECRET"],
	configError: (env) => keyError(env.MAILFLARE_ENCRYPTION_KEY),
	registers: {
		"setup.checks": [
			{
				id: "encryption-key",
				title: "Encryption key for email accounts",
				run: (ctx) => {
					const key = ctx.env?.MAILFLARE_ENCRYPTION_KEY;
					const message = keyError(key);
					if (!message) return { status: "ok", message: "Set" };
					return { status: key ? "invalid" : "missing", message, fix: "Set MAILFLARE_ENCRYPTION_KEY (16 characters or more) on the server." };
				},
			},
		],
		"mail.accounts": {
			sender: async (env, mailboxId) => (await import("./server/hooks")).sender(env as CloudflareEnv, mailboxId) as Promise<((message: unknown) => Promise<{ messageId: string }>) | null>,
			open: async (env, messageId) => (await import("./server/hooks")).open(env as CloudflareEnv, messageId),
			deleted: async (env, messageId) => (await import("./server/hooks")).deleted(env as CloudflareEnv, messageId),
		},
		"app.jobs": [
			{ id: "email-client-sync", name: "Email accounts sync", schedule: "spaced", run: async ({ env, now }) => (await import("./server/sync")).syncDueAccounts(env as CloudflareEnv, now) },
		],
		"account.events": [
			{ id: "email-client-removed", event: "user.deleted", handler: async ({ env, userId }) => (await import("./server/accounts")).removeUserAccounts(env as CloudflareEnv, userId) },
			{ id: "email-client-transferred", event: "user.transferred", handler: async ({ env, userId }) => (await import("./server/accounts")).removeUserAccounts(env as CloudflareEnv, userId) },
		],
	},
});
