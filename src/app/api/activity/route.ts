import { NextResponse } from "next/server";
import { builtActivityTypes } from "@/lib/activity/registry";
import { readActivitySwitches } from "@/lib/activity/settings";
import { activityDetail, readMetadata, safeMetadata } from "@/lib/activity/display-utils";
import { activityFilter, ALWAYS_SHOWN_ACTIONS, typeOfAction } from "@/lib/activity/types-utils";
import { parseLimit } from "@/lib/api/query-params";
import { getEnv } from "@/lib/cloudflare";
import { authorizeActivityAdmin, emailsOfUsers, listActivityRows } from "./utils";

export async function GET(request: Request) {
	const env = getEnv();
	const auth = await authorizeActivityAdmin(env, request);
	if (auth.error) return auth.error;

	const limit = parseLimit(new URL(request.url).searchParams.get("limit"), 100, 200);
	const types = builtActivityTypes();
	const rows = await listActivityRows(env, activityFilter(types, await readActivitySwitches(env)), limit);
	const parsed = rows.map((row) => ({ row, metadata: readMetadata(row.metadata) }));
	const actorOf = ({ row, metadata }: (typeof parsed)[number]) => row.actorUserId ?? (typeof metadata.actorUserId === "string" ? metadata.actorUserId : null);
	const emails = await emailsOfUsers(env, parsed.flatMap((item) => [actorOf(item), item.row.targetUserId]).filter((id): id is string => !!id));

	const activities = parsed.map((item) => {
		const { row, metadata } = item;
		const signIn = ALWAYS_SHOWN_ACTIONS.includes(row.action);
		const actorId = actorOf(item);
		const actor = actorId ? emails.get(actorId) ?? null : null;
		const target = row.targetUserId ? emails.get(row.targetUserId) ?? null : null;
		const type = typeOfAction(types, row.action);
		return {
			id: row.id,
			action: row.action,
			metadata: signIn ? row.metadata : JSON.stringify(safeMetadata(metadata)),
			createdAt: row.createdAt,
			// A row with no one signed in (a wrong password) is about the account it names.
			actorEmail: actor ?? target,
			label: type?.label ?? null,
			group: type?.group ?? "signins",
			detail: signIn ? "" : activityDetail(metadata, target, actor ?? target),
		};
	});

	return NextResponse.json({ activities });
}
