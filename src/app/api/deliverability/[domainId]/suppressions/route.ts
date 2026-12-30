import { NextResponse } from "next/server";
import { getEnv } from "@/lib/cloudflare";
import { isMissingTableError } from "@/lib/database-errors";
import { authorizeDomainAdmin } from "@/lib/deliverability/access";
import { recordSuppression } from "@/lib/deliverability/suppression";
import { cleanAddress } from "@/lib/deliverability/suppression-utils";
import { listSuppressions } from "@/lib/deliverability/suppression-admin";

type Params = { params: Promise<{ domainId: string }> };

export async function GET(request: Request, { params }: Params) {
	const { domainId } = await params;
	const env = getEnv();
	const access = await authorizeDomainAdmin(env, request, domainId, false);
	if (access.error) return access.error;
	const query = new URL(request.url).searchParams;
	try {
		return NextResponse.json(await listSuppressions(env, domainId, {
			q: query.get("q") ?? undefined,
			reason: query.get("reason") ?? undefined,
			offset: Number(query.get("offset")),
			limit: Number(query.get("limit")),
		}));
	} catch (error) {
		if (isMissingTableError(error)) return NextResponse.json({ error: "Apply pending database migrations first", code: "MIGRATION_REQUIRED" }, { status: 409 });
		throw error;
	}
}

/** Blocks an address by hand. */
export async function POST(request: Request, { params }: Params) {
	const { domainId } = await params;
	const env = getEnv();
	const access = await authorizeDomainAdmin(env, request, domainId, true);
	if (access.error) return access.error;
	const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
	const email = cleanAddress(body?.email);
	if (!email) return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
	try {
		await recordSuppression(env, { domainId, email, reason: "manual", source: "admin", userId: access.user.id });
		return NextResponse.json({ email }, { status: 201 });
	} catch (error) {
		if (isMissingTableError(error)) return NextResponse.json({ error: "Apply pending database migrations first", code: "MIGRATION_REQUIRED" }, { status: 409 });
		throw error;
	}
}
