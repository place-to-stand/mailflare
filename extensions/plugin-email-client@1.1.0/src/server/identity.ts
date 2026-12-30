/**
 * The name and picture of an added account. App passwords give mail only, so the name is read from the account's own
 * sent mail, and the picture is the address's Gravatar (as the desktop app does); without either, initials show.
 */
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@mailflare/plugin-sdk/host/db";
import { mailboxes, messages } from "@mailflare/plugin-sdk/host/db/schema";
import { avatarPreviewKeyFor } from "@mailflare/plugin-sdk/host/lib/avatar-images";
import { getEmailAddress, getEmailDisplayName } from "@mailflare/plugin-sdk/host/lib/email/address";
import type { Account } from "./connect";

const MAX_PICTURE = 2 * 1024 * 1024;
const TYPES = new Set(["image/gif", "image/jpeg", "image/png", "image/webp"]);

export const pictureKey = (mailboxId: string) => `email-client/avatars/${mailboxId}`;

async function download(url: string): Promise<{ data: ArrayBuffer; contentType: string } | null> {
	const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
	const contentType = response.headers.get("Content-Type")?.split(";", 1)[0]?.trim().toLowerCase();
	if (!response.ok || !contentType || !TYPES.has(contentType)) return null;
	const data = await response.arrayBuffer();
	return data.byteLength <= MAX_PICTURE ? { data, contentType } : null;
}

async function savePicture(env: CloudflareEnv, account: Account): Promise<void> {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(account.email));
	const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
	// d=404: no stand-in picture, so the initials stay.
	const base = `https://gravatar.com/avatar/${hash}?d=404&r=g&s=`;
	const full = await download(`${base}256`);
	if (!full) return;
	const key = pictureKey(account.mailboxId);
	await env.BUCKET.put(key, full.data, { httpMetadata: { contentType: full.contentType } });
	const preview = await download(`${base}16`);
	if (preview) await env.BUCKET.put(avatarPreviewKeyFor(key), preview.data, { httpMetadata: { contentType: preview.contentType } });
	await getDb(env).update(mailboxes).set({ avatarKey: key }).where(eq(mailboxes.id, account.mailboxId));
}

/** The name the account signs its own mail with, unless one was typed when adding it. */
async function saveName(env: CloudflareEnv, account: Account): Promise<void> {
	const db = getDb(env);
	const sent = await db.select({ from: messages.fromAddr }).from(messages)
		.where(and(eq(messages.mailboxId, account.mailboxId), eq(messages.direction, "outbound")))
		.orderBy(desc(messages.createdAt)).limit(20);
	const name = sent
		.filter((row) => getEmailAddress(row.from).toLowerCase() === account.email)
		.map((row) => getEmailDisplayName(row.from)?.trim())
		.find((value) => value && !value.includes("@"));
	// Still the address: nothing was typed.
	if (name) await db.update(mailboxes).set({ displayName: name.slice(0, 100) }).where(and(eq(mailboxes.id, account.mailboxId), eq(mailboxes.displayName, account.email)));
}

/** Both are extras: a failure leaves the address and initials, never a failed sign-in. */
export async function fillIdentity(env: CloudflareEnv, account: Account): Promise<void> {
	for (const step of [saveName, savePicture]) {
		await step(env, account).catch((error) => console.error("Could not read the account's name or picture", error));
	}
}
