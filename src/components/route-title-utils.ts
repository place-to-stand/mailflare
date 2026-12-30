import { settingsNavSectionsFor } from "@/components/settings/settings-nav-utils";
import type { TranslationKey } from "@/lib/i18n/types";
import { resolveSettings } from "@/plugins/app-settings-utils";

const appSettings = resolveSettings();

const staticRouteTitles: Array<[string, TranslationKey]> = [
	["/settings", "settings.nav.settings"],
	["/admin", "admin.title"],
	["/domains", "admin.nav.domains"],
	["/api-keys", "admin.nav.apiKeys"],
	["/general", "admin.nav.general"],
	["/agent", "admin.nav.agent"],
	["/accounts", "admin.nav.accounts"],
	["/activity", "admin.nav.activity"],
	["/backups", "admin.nav.backups"],
	["/branding", "admin.nav.branding"],
	["/licenses", "admin.nav.licenses"],
	["/ai-usage", "aiUsage.title"],
	["/calendar", "account.calendar"],
	["/booking", "booking.title"],
	["/drive", "drive.title"],
	["/contacts", "navigation.contacts"],
	["/subscriptions", "navigation.subscriptions"],
	["/compose", "compose.pageTitle"],
];

const routeTitles: Array<[string, TranslationKey]> = [
	...staticRouteTitles,
	...appSettings.filter((entry) => entry.scope === "admin").map((entry): [string, TranslationKey] => [entry.target, entry.label as TranslationKey]),
	...settingsNavSectionsFor(appSettings.filter((entry) => entry.scope === "user")).flatMap((section) => section.items.map((item): [string, TranslationKey] => [item.href, item.labelKey])),
];

export function getRouteTitleKey(pathname: string): TranslationKey | null {
	let best: [string, TranslationKey] | null = null;
	for (const entry of routeTitles) {
		const [path] = entry;
		if (pathname !== path && !pathname.startsWith(`${path}/`)) continue;
		if (!best || path.length > best[0].length) best = entry;
	}
	return best ? best[1] : null;
}
