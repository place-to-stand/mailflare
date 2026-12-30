import { authFetch } from "@/lib/auth/client";
import type { TranslationKey } from "@/lib/i18n/types";
import type { Translator } from "@/lib/i18n/utils";
import type { ActivitySwitchChange, ActivitySwitchItem } from "./types";

const CORE_GROUPS = ["signins", "security", "accounts", "admin", "email", "email_admin", "assistant"];

export async function fetchActivitySwitches(): Promise<ActivitySwitchItem[]> {
	const response = await authFetch("/api/activity/settings", { cache: "no-store" });
	const body = (await response.json()) as { types?: ActivitySwitchItem[]; error?: string };
	if (!response.ok) throw new Error(body.error ?? "Failed to load activity settings");
	return body.types ?? [];
}

export async function saveActivitySwitch(change: ActivitySwitchChange): Promise<void> {
	const response = await authFetch("/api/activity/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change) });
	if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "Failed to save");
}

export function activityGroupName(group: string, t: Translator): string {
	return CORE_GROUPS.includes(group) ? t(`activity.group.${group}` as TranslationKey) : group;
}

/** Items in their groups, in the order the groups first appear. */
export function groupActivitySwitches(items: ActivitySwitchItem[]): [string, ActivitySwitchItem[]][] {
	const groups = new Map<string, ActivitySwitchItem[]>();
	for (const item of items) groups.set(item.group, [...(groups.get(item.group) ?? []), item]);
	return [...groups];
}
