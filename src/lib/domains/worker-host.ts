import { cfRequest, findZoneByHostname } from "@/lib/cloudflare-api";
import { getEmailWorkerName } from "@/lib/cloudflare-api-utils";
import { hasCloudflareCredentials, isOffWorkers } from "@/lib/runtime";

type WorkerDomain = { hostname: string; service: string };

/** Only a Worker on Cloudflare, with API credentials, can attach a hostname to itself. */
export function canAttachWorkerHost(env: CloudflareEnv): boolean {
	return !isOffWorkers(env) && hasCloudflareCredentials(env);
}

/**
 * Attaches a hostname to this Worker as a custom domain; Cloudflare adds its DNS record and certificate.
 * A hostname already serving something else is left alone.
 */
export async function attachWorkerHost(env: CloudflareEnv, hostname: string): Promise<void> {
	if (!canAttachWorkerHost(env)) throw new Error("This installation cannot add custom domains");
	const zone = await findZoneByHostname(env, hostname);
	if (!zone) throw new Error(`No Cloudflare zone found for ${hostname}`);
	const { account } = await cfRequest<{ account: { id: string } }>(env, `/zones/${zone.id}`);
	const path = `/accounts/${account.id}/workers/domains`;
	const service = getEmailWorkerName(env);
	const [attached] = await cfRequest<WorkerDomain[]>(env, `${path}?hostname=${encodeURIComponent(hostname)}`);
	if (attached) {
		if (attached.service !== service) throw new Error(`${hostname} is already used by the Worker ${attached.service}`);
		return;
	}
	await cfRequest(env, path, { method: "PUT", body: JSON.stringify({ zone_id: zone.id, hostname, service, environment: "production" }) });
}
