import en from "@/lib/i18n/en.json";
import type { TranslationKey } from "@/lib/i18n/types";

// Text keys each of core's admin pages uses, so a search can find a setting by its wording and not only by the page name.
// An app's screens bring their own (`search` of the registered setting).
const pageKeyPrefixes: Record<string, string[]> = {
	"/admin": ["admin.title"],
	"/domains": ["domains.", "aws.", "resend.", "ses."],
	"/api-keys": ["apiKeys.", "adminKeys."],
	"/general": ["general."],
	"/agent": ["agentAdmin."],
	"/accounts": ["accounts."],
	"/activity": ["activity."],
	"/backups": ["backups."],
	"/branding": ["branding."],
	"/licenses": ["licenses."],
};

const allKeys = Object.keys(en) as TranslationKey[];

export function matchesAdminSearch(query: string, href: string, names: string[], t: (key: TranslationKey) => string, prefixes?: string[]): boolean {
	return matchesPageSearch(query, prefixes ?? pageKeyPrefixes[href] ?? [], names, t);
}

/** True when the query is in one of the page's names, or in any text whose key starts with one of its prefixes. */
export function matchesPageSearch(query: string, prefixes: string[], names: string[], t: (key: TranslationKey) => string): boolean {
	const needle = query.trim().toLocaleLowerCase();
	if (!needle) return true;
	const includes = (text: string) => text.toLocaleLowerCase().includes(needle);
	if (names.some(includes)) return true;
	return allKeys.some((key) => prefixes.some((prefix) => key.startsWith(prefix)) && includes(t(key)));
}
