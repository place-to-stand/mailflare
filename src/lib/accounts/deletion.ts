import { and, eq, inArray, isNotNull, isNull, lte, ne, not, notInArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { domains, mailboxAccess, mailboxes, messages, sessions, users } from "@/db/schema";
import { EXTERNAL_ZONE_ID } from "@/lib/domains/external";
import { canManageUsers, isPrimaryAdmin } from "@/lib/auth/admin";
import type { SessionUser } from "@/lib/auth/types";
import { emitAccountEvent } from "@/lib/apps/registers";
import { getAccountSeatError } from "@/lib/licenses/seats";
import { avatarKeyFor } from "@/app/api/profile/avatar/utils";
import { getAccountPurgeCutoff } from "./deletion-utils";
import type { DeleteAccountsInput, DeleteAccountsResult } from "./deletion-types";
import { recordActivities } from "@/lib/activity/record";

const CHUNK = 50;

function chunks<T>(items: T[], size = CHUNK): T[][] {
	const out: T[][] = [];
	for (let index = 0; index < items.length; index += size) out.push(items.slice(index, index + size));
	return out;
}

/** Tells the apps to hand one account's data to another (Drive files, calendar events). A failing app is listed on Admin -> System. */
export async function transferAccountData(env: CloudflareEnv, fromId: string, fromName: string, toId: string): Promise<void> {
	await emitAccountEvent(env, "user.transferred", { userId: fromId, fromName, toUserId: toId });
}

/**
 * Fork guard: purging a user cascades through foreign keys to the domains and mailboxes they own, which would take
 * every other user's mailbox on those domains and every shared inbox with it. Refuse until those are moved or removed.
 */
async function getSharedOwnershipError(db: ReturnType<typeof getDb>, account: Pick<typeof users.$inferSelect, "id" | "email">): Promise<string | null> {
	const [foreignMailbox] = await db
		.select({ id: mailboxes.id })
		.from(mailboxes)
		.innerJoin(domains, eq(domains.id, mailboxes.domainId))
		// The placeholder domain of outside addresses is handed to the primary admin by the purge itself.
		.where(and(eq(domains.userId, account.id), ne(domains.zoneId, EXTERNAL_ZONE_ID), ne(mailboxes.userId, account.id)))
		.limit(1);
	if (foreignMailbox) return `${account.email} owns a domain with other people's mailboxes. Move the domain to another admin first`;
	const [shared] = await db
		.select({ id: mailboxAccess.id })
		.from(mailboxAccess)
		.innerJoin(mailboxes, eq(mailboxes.id, mailboxAccess.mailboxId))
		.where(and(eq(mailboxes.userId, account.id), ne(mailboxAccess.userId, account.id)))
		.limit(1);
	if (shared) return `${account.email} owns a mailbox shared with other people. Move or unshare it first`;
	return null;
}

/**
 * Soft-deletes accounts: they are disabled, signed out and stamped with `deletedAt`. They can be restored until the
 * scheduled purge removes them after the retention window. Optionally hands their Drive and calendar data to another account.
 */
export async function deleteAccounts(env: CloudflareEnv, actor: SessionUser, input: DeleteAccountsInput): Promise<DeleteAccountsResult> {
	if (!canManageUsers(actor)) return { ok: false, status: 403, error: "You do not have permission to manage users" };
	const ids = [...new Set(input.ids)];
	if (!ids.length) return { ok: false, status: 400, error: "Select at least one account" };
	const db = getDb(env);
	const targets: (typeof users.$inferSelect)[] = [];
	for (const group of chunks(ids)) targets.push(...(await db.select().from(users).where(inArray(users.id, group))));
	if (targets.length !== ids.length) return { ok: false, status: 404, error: "Account not found" };
	for (const target of targets) {
		if (target.id === actor.id) return { ok: false, status: 400, error: "You cannot delete your own account" };
		if (target.isPrimaryAdmin) return { ok: false, status: 403, error: "The primary admin cannot be deleted" };
		if (!isPrimaryAdmin(actor) && target.role === "admin") return { ok: false, status: 403, error: "Only the primary admin can manage admin accounts" };
		if (target.deletedAt) return { ok: false, status: 409, error: `${target.email} is already deleted` };
		const sharedError = await getSharedOwnershipError(db, target);
		if (sharedError) return { ok: false, status: 409, error: sharedError };
	}
	const transferToId = input.transferToId || null;
	if (transferToId) {
		const [recipient] = await db.select().from(users).where(eq(users.id, transferToId)).limit(1);
		if (!recipient || recipient.disabled || recipient.deletedAt || ids.includes(recipient.id)) {
			return { ok: false, status: 400, error: "Choose an active account to transfer data to" };
		}
		if (!isPrimaryAdmin(actor) && recipient.role === "admin" && recipient.id !== actor.id) {
			return { ok: false, status: 403, error: "Only the primary admin can transfer data to an admin account" };
		}
		for (const target of targets) await transferAccountData(env, target.id, target.name || target.email, recipient.id);
	}
	const now = new Date();
	for (const group of chunks(ids)) {
		await db.update(users).set({ deletedAt: now, disabled: true }).where(inArray(users.id, group));
		await db.delete(sessions).where(inArray(sessions.userId, group));
	}
	await recordActivities(env, targets.map((target) => ({ type: "account.deleted", actorUserId: actor.id, targetUserId: target.id, metadata: { email: target.email } })));
	return { ok: true, deleted: ids.length };
}

export async function restoreAccount(env: CloudflareEnv, actor: SessionUser, id: string): Promise<DeleteAccountsResult> {
	if (!canManageUsers(actor)) return { ok: false, status: 403, error: "You do not have permission to manage users" };
	const db = getDb(env);
	const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1);
	if (!target) return { ok: false, status: 404, error: "Account not found" };
	if (!target.deletedAt) return { ok: false, status: 409, error: "Account is not deleted" };
	if (!isPrimaryAdmin(actor) && target.role === "admin") return { ok: false, status: 403, error: "Only the primary admin can manage admin accounts" };
	const seatError = await getAccountSeatError(env);
	if (seatError) return { ok: false, status: 403, error: seatError };
	await db.update(users).set({ deletedAt: null, disabled: false }).where(eq(users.id, id));
	return { ok: true, deleted: 0 };
}

async function purgeAccount(env: CloudflareEnv, account: typeof users.$inferSelect): Promise<void> {
	const db = getDb(env);
	// Sharing can change during the restore window, so check again before anything is removed.
	const sharedError = await getSharedOwnershipError(db, account);
	if (sharedError) throw new Error(sharedError);
	// Each app cleans up what only it owns, before the rows it looks them up by go away. A failure is recorded and
	// never stops the purge: the account must stay deletable whatever one app does.
	await emitAccountEvent(env, "user.deleted", { userId: account.id });
	const owned = await db.select({ id: mailboxes.id }).from(mailboxes).where(eq(mailboxes.userId, account.id));
	// Messages cascade with messages.user_id. Mail this user wrote in mailboxes they do not own belongs to that
	// mailbox, so hand it to the mailbox owner instead of deleting it with the account. Private drafts stay the
	// author's and go with the account: handing one over would make it the owner's own draft.
	const ownedIds = owned.map((mailbox) => mailbox.id);
	await db
		.update(messages)
		.set({ userId: sql`(SELECT ${mailboxes.userId} FROM ${mailboxes} WHERE ${mailboxes.id} = ${messages.mailboxId})` })
		.where(and(eq(messages.userId, account.id), isNotNull(messages.mailboxId), not(messages.privateDraft), ownedIds.length ? notInArray(messages.mailboxId, ownedIds) : undefined));
	await env.BUCKET.delete(account.avatarKey ?? avatarKeyFor(account.id));
	// The placeholder domain of an outside address (gmail.com) is shared: deleting its creator must not take
	// everyone else's accounts along.
	const [primary] = await db.select({ id: users.id }).from(users).where(eq(users.isPrimaryAdmin, true)).limit(1);
	if (primary) await db.update(domains).set({ userId: primary.id }).where(and(eq(domains.userId, account.id), eq(domains.zoneId, EXTERNAL_ZONE_ID)));
	await db.delete(users).where(eq(users.id, account.id));
}

/** Removes accounts whose restore window has ended, with their data. Runs from the daily scheduled handler. */
export async function runAccountRetention(env: CloudflareEnv, now = new Date()): Promise<number> {
	const db = getDb(env);
	const expired = await db.select().from(users).where(and(isNotNull(users.deletedAt), lte(users.deletedAt, getAccountPurgeCutoff(now)))).limit(20);
	let removed = 0;
	for (const account of expired) {
		try {
			await purgeAccount(env, account);
			removed += 1;
		} catch (error) {
			console.error("Account purge failed", { userId: account.id, error });
		}
	}
	return removed;
}
