import { NextResponse } from "next/server";
import { appGate } from "@mailflare/plugin-sdk/host/lib/apps/gate";
import { getCurrentUser } from "@mailflare/plugin-sdk/host/lib/auth/cookies";
import { getEnv } from "@mailflare/plugin-sdk/host/lib/cloudflare";
import { retryFailedOutbound } from "@mailflare/plugin-sdk/host/lib/email/outbound-retry";
import type { RetryDeliveryParams } from "./types";

async function postHandler(request: Request, { params }: RetryDeliveryParams) {
	const env = getEnv();
	const user = await getCurrentUser(env, request);
	if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

	const { messageId } = await params;
	const version = request.headers.get("If-Match")?.match(/^"([\w-]{1,100})"$/)?.[1];
	if (!version) return NextResponse.json({ error: "A delivery failure version is required" }, { status: 400 });

	try {
		const result = await retryFailedOutbound(env, user, messageId, version);
		if (result === "not-found") return NextResponse.json({ error: "Message not found" }, { status: 404 });
		if (result === "forbidden") return NextResponse.json({ error: "You cannot resend this message" }, { status: 403 });
		if (result === "conflict") return NextResponse.json({ error: "This delivery can no longer be retried" }, { status: 409 });
		return NextResponse.json({ ok: true });
	} catch {
		return NextResponse.json({ error: "Delivery retry failed" }, { status: 502 });
	}
}

export const POST = appGate("app-email", postHandler);
