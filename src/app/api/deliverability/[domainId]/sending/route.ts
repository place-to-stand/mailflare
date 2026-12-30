import { NextResponse } from "next/server";
import { getEnv } from "@/lib/cloudflare";
import { authorizeDomainAdmin } from "@/lib/deliverability/access";
import { getDeliveryStats } from "@/lib/deliverability/delivery-stats";
import { normalizeDays } from "@/lib/deliverability/dmarc-stats";
import { migrationRequired } from "@/lib/deliverability/route-utils";
import { getSuppressionMode } from "@/lib/deliverability/suppression";

type Params = { params: Promise<{ domainId: string }> };

/** `?days=7|30|90`. Bounces and complaints are only counted while `tracking` is on. */
export async function GET(request: Request, { params }: Params) {
	const { domainId } = await params;
	const env = getEnv();
	const access = await authorizeDomainAdmin(env, request, domainId, false);
	if (access.error) return access.error;
	const days = normalizeDays(new URL(request.url).searchParams.get("days"));
	try {
		return NextResponse.json({ days, tracking: await getSuppressionMode(env) !== "off", series: await getDeliveryStats(env, domainId, days) });
	} catch (error) {
		return migrationRequired(error);
	}
}
