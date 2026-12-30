import { NextResponse } from "next/server";
import { getCurrentUser } from "@mailflare/plugin-sdk/host/lib/auth/cookies";
import { getEnv } from "@mailflare/plugin-sdk/host/lib/cloudflare";
import { getMessageBodyForUser, getMessageWithBodyForUser } from "@mailflare/plugin-sdk/host/lib/email/inbound";
import { appGate } from "@mailflare/plugin-sdk/host/lib/apps/gate";
import { readDeliveryFailures } from "../delivery-utils";

type MessageRouteParams = {
	params: Promise<{ messageId: string }>;
};

async function getHandler(request: Request, { params }: MessageRouteParams) {
	const env = getEnv();
	const user = await getCurrentUser(env, request);
	if (!user) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const { messageId } = await params;
	const view = new URL(request.url).searchParams.get("view");
	if (view === "body") {
		const data = await getMessageBodyForUser(env, user, messageId);
		return data ? NextResponse.json(data) : NextResponse.json({ error: "Not found" }, { status: 404 });
	}
	const data = await getMessageWithBodyForUser(env, user, messageId, view === "reader");
	if (!data) {
		return NextResponse.json({ error: "Not found" }, { status: 404 });
	}

	const failures = await readDeliveryFailures(env, user, [data.message, ...(data.thread ?? []).filter(({ id }) => id !== messageId)]);
	return NextResponse.json({
		...data,
		message: { ...data.message, deliveryFailure: failures.get(messageId) },
		...(data.thread ? {
			thread: data.thread.map((message) => ({ ...message, deliveryFailure: failures.get(message.id) })),
		} : {}),
	});
}

export const GET = appGate("app-email", getHandler);
