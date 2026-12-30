"use client";

import { useCurrentUser } from "@/hooks/use-current-user";
import type { CurrentUser } from "@/hooks/use-current-user";
import type { ResolvedSetting } from "./app-settings-types";
import { generalSettingsApps, resolveSettings, usesCoreSettings } from "./app-settings-utils";
import { useAppsAnswer, useAppOn } from "./use-visible-apps";

/** Whether this account holds what a registered setting asks for. Each screen's API checks again. */
export function maySee(entry: Pick<ResolvedSetting, "permission">, user: CurrentUser | null): boolean {
	if (entry.permission === "none") return true;
	if (!user) return false;
	if (entry.permission === "mailboxes") return user.canManageMailboxes === true;
	if (entry.permission === "primary") return user.isPrimaryAdmin;
	if (entry.permission === "domains") return user.isPrimaryAdmin || user.canManageDomains;
	return user.isPrimaryAdmin || user.canManageUsers;
}

const allSettings = resolveSettings();

/**
 * The registered settings of the apps that are on: admin settings follow the installation, user settings also the
 * account's own switches. Everything built is listed until the server has answered.
 */
export function useAppSettings(scope: "admin" | "user"): ResolvedSetting[] {
	const user = useCurrentUser();
	const answer = useAppsAnswer(user?.id);
	const open = scope === "admin" ? answer?.on : answer?.apps.map((app) => app.id);
	return allSettings.filter((entry) => entry.scope === scope && (!open || open.includes(entry.app)));
}

/** The apps that are on whose admin switches core's General screen still shows (releases that register nothing). */
export function useGeneralSettingsApps(): string[] {
	const user = useCurrentUser();
	const answer = useAppsAnswer(user?.id);
	return generalSettingsApps().filter((id) => !answer?.on || answer.on.includes(id));
}

/** Whether core's own settings screens still show the parts that belong to this app (on, and registering nothing). */
export function useShowsCoreSettings(appId: string): boolean {
	const user = useCurrentUser();
	const on = useAppOn(appId, user?.id);
	return on && usesCoreSettings(appId);
}
