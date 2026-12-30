import { recordActivity } from "@/lib/activity/record";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/cookies";
import { getEnv } from "@/lib/cloudflare";
import { deactivateLicense } from "@/lib/licenses/service";
import { getLicenseErrorResponse, requireLicenseAdmin } from "../utils";

export async function POST(request: Request) {
	const env = getEnv();
	const forbidden = await requireLicenseAdmin(env, request);
	if (forbidden) return forbidden;

	try {
		const license = await deactivateLicense(env);
		const actor = await getCurrentUser(env, request);
		await recordActivity(env, { type: "workspace.settings_changed", actorUserId: actor?.id, metadata: { names: ["license"] }, request });
		return NextResponse.json({ license });
	} catch (error) {
		return getLicenseErrorResponse(error);
	}
}
