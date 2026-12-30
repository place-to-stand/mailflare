import { recordActivity } from "@/lib/activity/record";
import { NextResponse } from "next/server";
import { activeActivityTypes } from "@/lib/activity/registry";
import { readActivitySwitches, setActivitySwitch } from "@/lib/activity/settings";
import { getEnv } from "@/lib/cloudflare";
import { authorizeActivityAdmin } from "../utils";

export async function GET(request: Request) {
	const env = getEnv();
	const auth = await authorizeActivityAdmin(env, request);
	if (auth.error) return auth.error;
	const [types, on] = await Promise.all([activeActivityTypes(env), readActivitySwitches(env)]);
	return NextResponse.json({ types: types.map(({ type, label, description, group, app }) => ({ type, label, description, group, app, on: on.has(type) })) });
}

export async function PUT(request: Request) {
	const env = getEnv();
	const auth = await authorizeActivityAdmin(env, request);
	if (auth.error) return auth.error;
	const body = await request.json().catch(() => null) as { type?: unknown; on?: unknown } | null;
	const type = typeof body?.type === "string" ? body.type : "";
	if (typeof body?.on !== "boolean" || !(await activeActivityTypes(env)).some((entry) => entry.type === type)) {
		return NextResponse.json({ error: "Unknown activity type" }, { status: 400 });
	}
	// Which switch, not which way. Written first when this very switch goes off, after when it comes on.
	const change = { type: "workspace.security_changed", actorUserId: auth.userId, metadata: { names: [`activity:${type}`] }, request };
	if (!body.on && type === change.type) await recordActivity(env, change);
	await setActivitySwitch(env, type, body.on);
	if (body.on || type !== change.type) await recordActivity(env, change);
	return NextResponse.json({ type, on: body.on });
}
