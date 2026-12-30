import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@mailflare/plugin-sdk/host/db";
import { mailboxAccess, users } from "@mailflare/plugin-sdk/host/db/schema";
import { requireTeamSharingAdmin } from "@mailflare/plugin-sdk/host/app/api/accounts/utils";
import { newId } from "@mailflare/plugin-sdk/host/lib/ids";
import { mailboxAccessSchema } from "@mailflare/plugin-sdk/host/lib/validators";
import type { MailboxAccessRouteParams } from "./types";
import { getSharedMailboxForAdmin } from "./utils";
import { appGate } from "@mailflare/plugin-sdk/host/lib/apps/gate";
import { recordActivity } from "@mailflare/plugin-sdk/host/lib/activity/record";

async function getHandler(request: Request, { params }: MailboxAccessRouteParams) {
	const access = await requireTeamSharingAdmin(request);
	if (access.error) return access.error;
	const { id } = await params;
	const db = getDb(access.env);
	const mailbox = await getSharedMailboxForAdmin(db, id, access.user!.id);
	if (!mailbox) return NextResponse.json({ error: "Shared inbox not found" }, { status: 404 });

	const [members, availableUsers] = await Promise.all([
		db
			.select({
				id: mailboxAccess.id,
				userId: mailboxAccess.userId,
				userEmail: users.email,
				userName: users.name,
				permission: mailboxAccess.permission,
				createdAt: mailboxAccess.createdAt,
			})
			.from(mailboxAccess)
			.innerJoin(users, eq(mailboxAccess.userId, users.id))
			.where(eq(mailboxAccess.mailboxId, id)),
		db
			.select({ id: users.id, email: users.email, name: users.name, role: users.role })
			.from(users)
			.where(and(eq(users.createdByUserId, access.user!.id), eq(users.disabled, false))),
	]);

	return NextResponse.json({ members, availableUsers });
}

async function postHandler(request: Request, { params }: MailboxAccessRouteParams) {
	const access = await requireTeamSharingAdmin(request);
	if (access.error) return access.error;
	const parsed = mailboxAccessSchema.safeParse(await request.json());
	if (!parsed.success) return NextResponse.json({ error: "Choose a valid account" }, { status: 400 });
	const { id } = await params;
	const db = getDb(access.env);
	const mailbox = await getSharedMailboxForAdmin(db, id, access.user!.id);
	if (!mailbox) return NextResponse.json({ error: "Shared inbox not found" }, { status: 404 });
	const [user] = await db
		.select({ id: users.id })
		.from(users)
		.where(and(eq(users.id, parsed.data.userId), eq(users.createdByUserId, access.user!.id), eq(users.disabled, false)))
		.limit(1);
	if (!user) return NextResponse.json({ error: "Account not found" }, { status: 404 });

	const [previous] = await db
		.select({ permission: mailboxAccess.permission })
		.from(mailboxAccess)
		.where(and(eq(mailboxAccess.mailboxId, id), eq(mailboxAccess.userId, user.id)))
		.limit(1);

	await db
		.insert(mailboxAccess)
		.values({
			id: newId("mac"),
			mailboxId: id,
			userId: user.id,
			permission: parsed.data.permission,
			createdByUserId: access.user!.id,
		})
		.onConflictDoUpdate({
			target: [mailboxAccess.mailboxId, mailboxAccess.userId],
			set: { permission: parsed.data.permission, createdByUserId: access.user!.id },
		});
	// Saving the same level again changes nothing.
	if (previous?.permission !== parsed.data.permission) await recordActivity(access.env, { type: previous ? "email.mailbox_permission_changed" : "email.mailbox_shared", actorUserId: access.user!.id, targetUserId: user.id, mailboxId: id, metadata: { address: `${mailbox.localPart}@${mailbox.hostname}`, role: parsed.data.permission }, request });
	return NextResponse.json({ ok: true });
}

async function deleteHandler(request: Request, { params }: MailboxAccessRouteParams) {
	const access = await requireTeamSharingAdmin(request);
	if (access.error) return access.error;
	const { id } = await params;
	const userId = new URL(request.url).searchParams.get("userId");
	if (!userId) return NextResponse.json({ error: "Account is required" }, { status: 400 });
	const db = getDb(access.env);
	const mailbox = await getSharedMailboxForAdmin(db, id, access.user!.id);
	if (!mailbox) return NextResponse.json({ error: "Shared inbox not found" }, { status: 404 });
	const removed = await db
		.delete(mailboxAccess)
		.where(and(eq(mailboxAccess.mailboxId, id), eq(mailboxAccess.userId, userId)))
		.returning({ id: mailboxAccess.id });
	if (removed.length) await recordActivity(access.env, { type: "email.mailbox_unshared", actorUserId: access.user!.id, targetUserId: userId, mailboxId: id, metadata: { address: `${mailbox.localPart}@${mailbox.hostname}` }, request });
	return NextResponse.json({ ok: true });
}

export const GET = appGate("app-email", getHandler);
export const POST = appGate("app-email", postHandler);
export const DELETE = appGate("app-email", deleteHandler);
