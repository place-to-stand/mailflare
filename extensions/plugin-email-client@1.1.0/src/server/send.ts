import { buildMime, envelopeAddress } from "@mailflare/plugin-sdk/mime";
import type { OutboundProviderMessage } from "@mailflare/plugin-sdk/mail";
import { openAccount, smtpConfig, type Account } from "./connect";
import { listFolders } from "./folders";
import { quote } from "./imap";
import { findProvider } from "./providers";
import { sendSmtp } from "./smtp";

/** Puts a copy in the server's Sent folder, unless the server already did that itself. */
async function saveSent(env: CloudflareEnv, account: Account, message: OutboundProviderMessage, messageId: string): Promise<void> {
	const session = await openAccount(env, account);
	try {
		const sent = (await listFolders(session)).find((folder) => folder.role === "sent");
		if (!sent) return;
		await session.select(sent.path);
		if ((await session.search(`HEADER Message-ID ${quote(messageId.replace(/^<|>$/g, ""))}`)).length) return;
		await session.command(`APPEND ${quote(sent.path)} (\\Seen)`, new TextEncoder().encode(buildMime(message, messageId, { bcc: true })));
	} finally {
		await session.close();
	}
}

export async function sendFromAccount(env: CloudflareEnv, account: Account, message: OutboundProviderMessage): Promise<{ messageId: string }> {
	const config = await smtpConfig(env, account);
	const messageId = message.headers?.["Message-ID"] ?? `<${crypto.randomUUID()}@${config.clientName}>`;
	const recipients = [...message.to, ...(message.cc ?? []), ...(message.bcc ?? [])].map(envelopeAddress);
	await sendSmtp(config, { from: envelopeAddress(message.from), to: [...new Set(recipients)] }, buildMime(message, messageId));
	if (!findProvider(account.provider)?.savesSent) {
		// The message is already out: a copy that cannot be filed must not fail the send.
		await saveSent(env, account, message, messageId).catch((error) => console.error("Could not file the sent copy", error));
	}
	return { messageId };
}
