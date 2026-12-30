/**
 * The admin and user settings apps register (`mailflare.app.settings`), as the frames around them read them. Pure, so it
 * runs in the browser and in tests. Core lists nothing of its own here except the fallback for old releases.
 */
import { resolveAlias } from "@/lib/plugins/alias";
import { bestMatch, isUnder, type Params } from "./app-match-utils";
import type { ResolvedSetting } from "./app-settings-types";
import type { BuiltApp } from "./app-types";
import { builtApps } from "./generated-apps";
import { legacyAppSettings } from "./legacy-app-settings";

type Scope = "admin" | "user";

const legacyOf = (appId: string) => Object.entries(legacyAppSettings).find(([id]) => resolveAlias(id) === appId)?.[1];

/** The address (admin) or `?settings=` value (user) of an app's screen that has no address of its own. */
function generalTarget(scope: Scope, app: string, page: string): string {
	const rest = page.replace(scope === "admin" ? /^admin\// : /^settings\//, "");
	return scope === "admin" ? `/admin/apps/${app}/${rest}` : `apps/${app}/${rest}`;
}

/** Every setting the apps of a build register, in menu order, whether or not the app is on. */
export function resolveSettings(apps: readonly BuiltApp[] = builtApps): ResolvedSetting[] {
	return [...apps]
		.sort((a, b) => a.order - b.order)
		.flatMap((app) => {
			const declared = app.settings ?? legacyOf(app.id)?.settings ?? [];
			return declared.map((entry: (typeof declared)[number] & { group?: string; slot?: "general" | "mailbox" }) => ({
				...entry,
				app: app.id,
				group: entry.group ?? app.labelKey ?? app.name,
				target: entry.address ?? generalTarget(entry.scope, app.id, entry.page),
				permission: entry.permission ?? (entry.scope === "admin" ? "primary" : "none"),
			}));
		});
}

/** Whether core still shows this app's settings itself: the app is in the build and its release registers nothing. */
export function usesCoreSettings(appId: string, apps: readonly BuiltApp[] = builtApps): boolean {
	const id = resolveAlias(appId);
	return apps.some((app) => app.id === id && !app.settings);
}

/** The apps whose admin switches core's General screen still shows. */
export function generalSettingsApps(apps: readonly BuiltApp[] = builtApps): string[] {
	return apps.filter((app) => !app.settings && legacyOf(app.id)?.general).map((app) => app.id);
}

/** The admin entry an address belongs to: the one with the longest address at or above it. */
export function adminSettingAt(entries: readonly ResolvedSetting[], pathname: string): ResolvedSetting | null {
	let best: ResolvedSetting | null = null;
	for (const entry of entries) if (entry.scope === "admin" && isUnder(entry.target, pathname) && entry.target.length > (best?.target.length ?? 0)) best = entry;
	return best;
}

/**
 * The screen behind a general address (`apps/<app>/<rest>`): a key of the app's `pages` export under `admin/` or
 * `settings/` that a registration of that app covers, so nothing else of the app can be opened this way.
 */
export function matchSettingPage(entries: readonly ResolvedSetting[], scope: Scope, appId: string, rest: string, pageKeys: readonly string[]): { entry: ResolvedSetting; key: string; params: Params } | null {
	const app = resolveAlias(appId);
	const prefix = scope === "admin" ? "admin/" : "settings/";
	const found = bestMatch(pageKeys.filter((key) => key.startsWith(prefix)), `${prefix}${rest}`);
	if (!found) return null;
	const entry = entries.find((candidate) => candidate.scope === scope && candidate.app === app && isUnder(candidate.page, found.pattern));
	return entry ? { entry, key: found.pattern, params: found.params } : null;
}
