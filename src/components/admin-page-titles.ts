import type { TranslationKey } from "@/lib/i18n/types";
import { resolveSettings } from "@/plugins/app-settings-utils";

// Titles shown in the phone top bar, keyed by exact path. Detail pages are absent on purpose:
// they keep their own in-page heading.
export const adminPageTitles: Record<string, TranslationKey> = {
	...Object.fromEntries(resolveSettings().filter((entry) => entry.scope === "admin").map((entry) => [entry.target, entry.label as TranslationKey])),
	"/admin": "admin.title",
	"/domains": "admin.nav.domains",
	"/updates": "admin.nav.system",
	"/updates/installed": "admin.nav.system",
	"/updates/library": "admin.nav.system",
	"/api-keys": "admin.section.apiKeysTitle",
	"/general": "admin.nav.general",
	"/agent": "admin.nav.agent",
	"/accounts": "admin.nav.accounts",
	"/activity": "admin.nav.activity",
	"/backups": "admin.nav.backups",
	"/branding": "admin.nav.branding",
	"/licenses": "admin.nav.licenses",
	"/ai-usage": "admin.page.aiUsage",
};
