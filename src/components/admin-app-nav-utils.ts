import type { ResolvedSetting } from "@/plugins/app-settings-types";
import type { BuiltApp } from "@/plugins/app-types";
import type { AdminNavApp, AdminNavItemSource, AdminNavPlugin } from "./admin-app-nav-types";

/** The settings of each app together, in the order the apps come in. */
export function groupSettingsByApp(entries: readonly ResolvedSetting[], apps: readonly BuiltApp[]): AdminNavApp[] {
	const groups = new Map<string, AdminNavApp>();
	for (const entry of entries) {
		const group = groups.get(entry.app);
		if (group) group.entries.push(entry);
		else groups.set(entry.app, { id: entry.app, labelKey: entry.group, image: apps.find((app) => app.id === entry.app)?.icon ?? "", entries: [entry] });
	}
	return [...groups.values()];
}

/**
 * The app rows of the admin menu: each app's screens, then the admin pages of the plugins that belong to it. A plugin
 * that belongs to no app gets a row of its own.
 */
export function adminAppItems(entries: readonly ResolvedSetting[], plugins: readonly AdminNavPlugin[], apps: readonly BuiltApp[]): AdminNavItemSource[] {
	const items: AdminNavItemSource[] = groupSettingsByApp(entries, apps).map((group) => ({ ...group, plugins: [], single: group.entries.length === 1 }));
	for (const plugin of plugins) {
		const app = apps.find((candidate) => candidate.id === plugin.app);
		const item = app && items.find((candidate) => candidate.id === app.id);
		if (item) {
			item.plugins.push(plugin);
			item.single = false;
		} else if (app) items.push({ id: app.id, labelKey: app.labelKey ?? app.name, image: app.icon, entries: [], plugins: [plugin], single: false });
		else items.push({ id: plugin.id, labelKey: plugin.title, image: "/icon-96.png", entries: [], plugins: [plugin], single: true });
	}
	return items;
}
