import { recordDownload } from "../../../../../system/lib/drive/activity";
import { authorizeDrive } from "../../../../../system/lib/drive/auth";
import { getDriveItem, getDriveRole } from "@mailflare/plugin-sdk/host/lib/drive/access";
import { streamDriveFile } from "../../../../../system/lib/drive/content";
import type { DriveItemParams } from "../types";
import { appGate } from "@mailflare/plugin-sdk/host/lib/apps/gate";

async function getHandler(request: Request, { params }: DriveItemParams) {
	const { id } = await params;
	const auth = await authorizeDrive(request);
	if (auth.error) return auth.error;
	const { env, db, user } = auth;
	const item = await getDriveItem(db, id);
	if (!item || !(await getDriveRole(db, user.id, item))) return new Response("Not found", { status: 404 });
	const response = await streamDriveFile(env, request, item, new URL(request.url).searchParams.get("download") === "1");
	await recordDownload(env, request, response, { actorUserId: user.id, targetUserId: item.ownerId, itemId: item.id, kind: item.ownerId === user.id ? "owner" : "member" });
	return response;
}

export const GET = appGate("app-drive", getHandler);
