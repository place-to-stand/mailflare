import { requireSessionUser } from "@/lib/api/auth";
import { getOnApps, getVisibleApps } from "@/lib/apps/availability";
import { getEnv } from "@/lib/cloudflare";

/** `apps`: what this account can open (what the installation has on, narrowed by its own switches). `on`: the ids the installation has on. */
export async function GET(request: Request) {
	const env = getEnv();
	const auth = await requireSessionUser(env, request);
	if (auth.error) return auth.error;
	const apps = await getVisibleApps(env, auth.user);
	return Response.json({ apps, on: await getOnApps(env) }, { headers: { "Cache-Control": "no-store" } });
}
