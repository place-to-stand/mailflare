import { recordActivity } from "@/lib/activity/record";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/cookies";
import { getEnv } from "@/lib/cloudflare";
import { activateLicense } from "@/lib/licenses/service";
import {
	getLicenseErrorResponse,
	getLicenseInstanceUrl,
	parseLicenseKeyRequest,
	requireLicenseAdmin,
} from "../utils";

export async function POST(request: Request) {
	const env = getEnv();
	const forbidden = await requireLicenseAdmin(env, request);
	if (forbidden) return forbidden;

	try {
		const { licenseKey, plan } = await parseLicenseKeyRequest(request);
		if (!plan) return NextResponse.json({ error: "Choose Pro or Team" }, { status: 400 });
		const license = await activateLicense(env, licenseKey, getLicenseInstanceUrl(request), plan);
		const actor = await getCurrentUser(env, request);
		await recordActivity(env, { type: "workspace.settings_changed", actorUserId: actor?.id, metadata: { names: ["license"] }, request });
		return NextResponse.json({ license });
	} catch (error) {
		return getLicenseErrorResponse(error);
	}
}
