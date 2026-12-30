import type { TranslationKey } from "@/lib/i18n/types";
import { defaultTranslator, type Translator } from "@/lib/i18n/utils";
import { authFetch } from "@/lib/auth/client";
import type { ActivityLog, ActivityMetadata } from "./types";

export async function fetchActivity(): Promise<ActivityLog[]> {
	const res = await authFetch("/api/activity");
	const json = (await res.json()) as { activities?: ActivityLog[]; error?: string };
	if (!res.ok) throw new Error(json.error ?? "Failed to load activity");
	return json.activities ?? [];
}

export function getActivityLabel({ action, label }: Pick<ActivityLog, "action" | "label">, t: Translator = defaultTranslator): string {
	if (action === "auth.login") return t("activity.login");
	if (action === "auth.logout") return t("activity.logout");
	// A switch that covers several actions names each one; otherwise the type's own name says it.
	const key = `activity.action.${action}` as TranslationKey;
	const named = t(key);
	if (named !== key) return named;
	return label ? t(label as TranslationKey) : action;
}

export function getActivityMetadata(log: ActivityLog): ActivityMetadata {
	if (!log.metadata) return {};
	try {
		return JSON.parse(log.metadata) as ActivityMetadata;
	} catch {
		return {};
	}
}

/** "City, Country" from whichever parts are known, else "-". Cloudflare sends XX or T1 for an unknown country. */
export function getActivityLocation({ city, country }: ActivityMetadata): string {
	return [city, country === "XX" || country === "T1" ? null : country].filter(Boolean).join(", ") || "-";
}
