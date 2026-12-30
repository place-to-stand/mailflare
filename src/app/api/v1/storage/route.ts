import { NextResponse } from "next/server";
import { getEnv } from "@/lib/cloudflare";
import { authenticateAdminApiKey } from "@/lib/api/admin-auth";
import { testStorage } from "@/lib/storage/health";
import { activeStorageStatus, storageWarning } from "@/lib/storage/active";

/** Which object storage is active. Credentials are never returned. */
export async function GET(request: Request) {
	const env = getEnv();
	const auth = await authenticateAdminApiKey(env, request, "storage");
	if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	return NextResponse.json({ storage: activeStorageStatus(env), warning: storageWarning(env) });
}

/** Round-trips a small object through the active storage. */
export async function POST(request: Request) {
	const env = getEnv();
	const auth = await authenticateAdminApiKey(env, request, "storage");
	if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	const result = await testStorage(env);
	return NextResponse.json({ storage: activeStorageStatus(env), ...result }, { status: result.ok ? 200 : 502 });
}
