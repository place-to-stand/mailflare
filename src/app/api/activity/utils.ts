import { recordAccessDenied } from "@/lib/activity/record";
import { and, desc, eq, inArray, like, notLike, or, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { requireSessionUser } from "@/lib/api/auth";
import { isPrimaryAdmin } from "@/lib/auth/admin";
import type { ActivityFilter } from "@/lib/activity/types";

/** D1 takes 100 bound parameters a query: long lists go in several queries. */
const CHUNK = 80;

export async function authorizeActivityAdmin(env: CloudflareEnv, request: Request) {
	const auth = await requireSessionUser(env, request);
	if (auth.error) return { error: auth.error };
	if (!isPrimaryAdmin(auth.user)) {
		await recordAccessDenied(env, auth.user.id, "activity", request);
		return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
	}
	return { error: null, userId: auth.user.id };
}

const chunks = <T,>(items: T[]): T[][] => Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, index) => items.slice(index * CHUNK, (index + 1) * CHUNK));

/** The newest rows the filter lets through. */
export async function listActivityRows(env: CloudflareEnv, filter: ActivityFilter, limit: number) {
	const db = getDb(env);
	const conditions: SQL[] = chunks(filter.actions).map((actions) => inArray(auditLogs.action, actions));
	for (const prefix of filter.prefixes) conditions.push(like(auditLogs.action, `${prefix}%`));
	for (const { action, match, exclude } of filter.matched) {
		conditions.push(and(
			eq(auditLogs.action, action),
			or(...match.map((text) => like(auditLogs.metadata, `%${text}%`))),
			...exclude.map((text) => notLike(auditLogs.metadata, `%${text}%`)),
		)!);
	}
	const results = await Promise.all(conditions.map((condition) => db
		.select({ id: auditLogs.id, action: auditLogs.action, metadata: auditLogs.metadata, createdAt: auditLogs.createdAt, actorUserId: auditLogs.actorUserId, targetUserId: auditLogs.targetUserId })
		.from(auditLogs)
		.where(condition)
		.orderBy(desc(auditLogs.createdAt))
		.limit(limit)));
	return results.flat().sort((a, b) => Number(b.createdAt) - Number(a.createdAt)).slice(0, limit);
}

export async function emailsOfUsers(env: CloudflareEnv, ids: string[]): Promise<Map<string, string>> {
	const emails = new Map<string, string>();
	for (const part of chunks([...new Set(ids)])) {
		const rows = await getDb(env).select({ id: users.id, email: users.email }).from(users).where(inArray(users.id, part));
		for (const row of rows) emails.set(row.id, row.email);
	}
	return emails;
}
