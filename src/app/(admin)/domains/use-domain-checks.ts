import { useLanguage } from "@/components/language-provider";
import { resolveAlias } from "@/lib/plugins/alias";
import { useVisibleApps } from "@/plugins/use-visible-apps";
import { useProviderChecks } from "./use-provider-checks";
import { domainSummaryRecords, getDnsAuthStatusLabel } from "./utils";
import type { DnsStatusSummary, Domain, DomainPlatform } from "./types";

/** What works and what is missing for a domain, for its row in the list and its own page. */
export function useDomainChecks(item: Domain, dns: DnsStatusSummary | undefined, platform: DomainPlatform) {
	const { t } = useLanguage();
	const auth = dns?.auth;
	const provider = useProviderChecks(item);
	// Without the Email app a domain is only a domain: no mail badges, checks or settings. Unknown counts as on.
	const apps = useVisibleApps();
	const mailOff = apps !== null && !apps.some((app) => app.id === resolveAlias("app-email"));
	// Off Workers, or on a manual zone, only the published MX says whether mail can arrive.
	const byMx = platform.runtime !== "cloudflare" || item.zoneId === "manual";
	const routingOk = byMx ? auth?.mx === "ok" : item.routingEnabled;
	const checks = [
		...provider.checks,
		...(auth ? domainSummaryRecords(item, platform).map((record) => ({
			id: `dns-${record}`,
			label: record.toUpperCase(),
			title: `${record.toUpperCase()} · ${getDnsAuthStatusLabel(auth[record], t)}`,
			ok: auth[record] === "ok",
		})) : []),
	];
	// Incomplete: not active, or any shown check failing. Only then is there something to ignore.
	const incomplete = item.status !== "active" || checks.some((check) => !check.ok);
	return { provider, mailOff, routingOk, checks, incomplete };
}
