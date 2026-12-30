import { recordAccessDenied, recordActivity } from "@/lib/activity/record";
import { getEnv } from "@/lib/cloudflare";
import { requireSessionUser } from "@/lib/api/auth";
import { isPrimaryAdmin } from "@/lib/auth/admin";
import { hasValidSessionMutationOrigin } from "@/lib/auth/origin";
import { getDomainForUser } from "@/lib/domains/service";
import { connectorRoute } from "@/lib/mail-connectors/registry";

/** The domain named by `?domain=`, whose saved setup keeps the last permission report. */
async function domainOf(env: CloudflareEnv, request: Request, userId: string | undefined) {
	const id = new URL(request.url).searchParams.get("domain");
	return id && userId ? getDomainForUser(env, userId, id) : null;
}

async function authorize(request: Request, mutation: boolean) {
	const env = getEnv();
	const auth = await requireSessionUser(env, request);
	if (auth.error) return { env, error: auth.error };
	if (!isPrimaryAdmin(auth.user)) {
		await recordAccessDenied(env, auth.user.id, "aws", request);
		return { env, error: Response.json({ error: "Only the primary administrator can manage AWS credentials" }, { status: 403 }) };
	}
	if (mutation && !hasValidSessionMutationOrigin(request)) return { env, error: Response.json({ error: "Invalid origin" }, { status: 403 }) };
	return { env, error: null, userId: auth.user.id };
}

async function handle(request: Request, route: "aws.get" | "aws.put" | "aws.post" | "aws.delete") {
	const access = await authorize(request, route !== "aws.get");
	if (access.error) return access.error;
	const domain = (await domainOf(access.env, request, access.userId)) ?? undefined;
	const response = await connectorRoute(access.env, "ses", route, { request, domain });
	// `aws.post` only re-checks what is saved.
	if ((route === "aws.put" || route === "aws.delete") && response.ok) await recordActivity(access.env, { type: "workspace.security_changed", actorUserId: access.userId, metadata: { names: ["awsCredentials"] }, request });
	return response;
}

export const GET = (request: Request) => handle(request, "aws.get");
/** Validates the credentials against AWS before saving them. */
export const PUT = (request: Request) => handle(request, "aws.put");
/** Re-runs the capability checks against the saved credentials. */
export const POST = (request: Request) => handle(request, "aws.post");
export const DELETE = (request: Request) => handle(request, "aws.delete");
