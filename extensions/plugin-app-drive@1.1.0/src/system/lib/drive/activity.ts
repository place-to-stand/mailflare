import { recordActivity } from "@mailflare/plugin-sdk/host/lib/activity/record";

/**
 * Logs one line for one real download: the file was asked for as a download and sent from its first byte. Previews,
 * thumbnails, HEAD requests and the later ranges of a resumed or split download are left out.
 */
export async function recordDownload(env: CloudflareEnv, request: Request, response: Response, input: { actorUserId?: string; targetUserId?: string; itemId: string; kind: "owner" | "member" | "public_link" | "attachment" }): Promise<void> {
	const range = request.headers.get("Range");
	if (new URL(request.url).searchParams.get("download") !== "1") return;
	if (request.method !== "GET" || !response.ok || (range && !/^bytes=0-/.test(range.trim()))) return;
	const { itemId, kind, ...who } = input;
	await recordActivity(env, { type: "drive.downloaded", ...who, metadata: { itemId, kind }, request });
}
