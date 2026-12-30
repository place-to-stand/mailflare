import { matchesPageSearch } from "@/components/admin-search-utils";
import type { TranslationKey } from "@/lib/i18n/types";
import type { ResolvedSetting } from "@/plugins/app-settings-types";
import type { BuiltApp } from "@/plugins/app-types";
import type { SettingsNavExtension, SettingsNavItem, SettingsNavNode, SettingsNavSection } from "./settings-nav-types";

/** Core's own settings pages. Apps register theirs; `settingsNavSectionsFor` puts them together. */
const coreSections: SettingsNavSection[] = [
	{
		labelKey: "settings.nav.general",
		items: [
			{
				href: "/settings/appearance",
				searchPrefixes: ["settingsPage.appearance.", "settings.theme.", "settings.reading.", "settings.threading."],
				labelKey: "settings.nav.appearance",
			},
			{
				href: "/settings/account",
				searchPrefixes: ["accountSettings.", "settings.account.", "settings.profile.", "settings.timeZone.", "settings.signature.", "settings.forwarding", "avatar.", "language."],
				labelKey: "settings.nav.account",
			},
			// Password sits on its own, at the address it has always had under Access.
			{
				href: "/settings/credentials/password",
				searchPrefixes: ["settings.password.", "signIn.", "passkey.", "twoStep.", "mfa."],
				labelKey: "settings.nav.password",
			},
			{
				href: "/settings/credentials",
				searchPrefixes: ["settingsPage.security.", "devices.", "apiKeys.", "appPasswords.", "settingsPage.appPasswords.", "emailClients.", "mcp."],
				labelKey: "settings.nav.credentials",
				children: [
					{ id: "api-keys", labelKey: "settings.nav.apiKeys" },
					{ id: "app-passwords", labelKey: "settings.nav.appPasswords" },
					{ id: "mcp", labelKey: "settings.nav.mcpCredentials" },
					{ id: "devices", labelKey: "settings.nav.devices" },
				],
			},
			{
				href: "/settings/notifications",
				searchPrefixes: ["settings.notifications.", "settings.push."],
				labelKey: "settingsPage.inbox.notifications",
			},
			{
				href: "/settings/import-export",
				searchPrefixes: ["import.", "importPage.", "importJobs.", "export."],
				labelKey: "settings.nav.importExport",
			},
		],
	},
];

export function isActiveSettingsPath(pathname: string, href: string): boolean {
	return pathname === href || pathname.startsWith(`${href}/`);
}

const item = (entry: ResolvedSetting): SettingsNavItem => ({
	href: `/settings/${entry.target}`,
	labelKey: entry.label as TranslationKey,
	searchPrefixes: entry.search ?? [],
	icon: entry.icon,
	mainPage: entry.mainPage,
	requiresMailboxAccess: entry.permission === "mailboxes",
	children: entry.children?.map((child) => ({ id: child.id, labelKey: child.label as TranslationKey, requiresSendAs: child.when === "send-as" })),
});

/**
 * The settings menu: core's pages, then one section per app with what it registers. Releases that register nothing keep
 * their old places (`slot`): Inbox among core's General pages, Mailboxes under its own heading.
 */
export function settingsNavSectionsFor(entries: readonly ResolvedSetting[]): SettingsNavSection[] {
	const [general] = coreSections;
	const items = [...general.items];
	items.splice(items.findIndex((entry) => entry.href === "/settings/credentials/password") + 1, 0, ...entries.filter((entry) => entry.slot === "general").map(item));
	const apps = new Map<string, SettingsNavSection>();
	for (const entry of entries.filter((candidate) => !candidate.slot)) {
		const section = apps.get(entry.group) ?? { labelKey: entry.group as TranslationKey, items: [] };
		section.items.push(item(entry));
		apps.set(entry.group, section);
	}
	const mailbox = entries.filter((entry) => entry.slot === "mailbox").map(item);
	return [{ ...general, items }, ...apps.values(), ...(mailbox.length ? [{ labelKey: "settings.nav.mailbox" as TranslationKey, items: mailbox }] : [])];
}

/**
 * The Extensions section: one entry per app that has settings of its own or a plugin that has, then the plugins that
 * belong to no app. A release that registers nothing keeps its old places (`slot`), so it is not listed here.
 */
export function settingsExtensionsFor(
	entries: readonly ResolvedSetting[],
	plugins: readonly { id: string; title: string; app?: string }[],
	apps: readonly BuiltApp[],
	{ t, query, canManageMailboxes, sendAsEnabled }: { t: (key: TranslationKey) => string; query: string; canManageMailboxes: boolean; sendAsEnabled: boolean },
): SettingsNavExtension[] {
	const matches = (names: string[], prefixes: string[] = []) => matchesPageSearch(query, prefixes, names, t);
	const pluginNode = (plugin: { id: string; title: string }): SettingsNavNode => ({ value: `plugins/${plugin.id}`, label: plugin.title });
	/** A setting and its sub pages side by side: the menu under an app is one level deep. */
	const entryNodes = (entry: ResolvedSetting): SettingsNavNode[] => {
		const pages = (entry.children ?? []).filter((child) => child.when !== "send-as" || sendAsEnabled).map((child) => ({ value: `${entry.target}/${child.id}`, label: t(child.label as TranslationKey) }));
		// Without a main screen of its own, the setting would only repeat its first sub page.
		return entry.mainPage || !pages.length ? [{ value: entry.target, label: t(entry.label as TranslationKey) }, ...pages] : pages;
	};
	const withSettings = [...apps].sort((a, b) => a.order - b.order).flatMap((app) => {
		const name = t((app.labelKey ?? app.name) as TranslationKey);
		const own = entries.filter((entry) => entry.app === app.id && !entry.slot && (entry.permission !== "mailboxes" || canManageMailboxes));
		const children = [
			...own.filter((entry) => matches([t(entry.label as TranslationKey), name], entry.search)).flatMap(entryNodes),
			...plugins.filter((plugin) => plugin.app === app.id && matches([plugin.title, name])).map(pluginNode),
		];
		return children.length ? [{ value: children[0].value, label: name, icon: app.icon, children }] : [];
	});
	const rest = plugins.filter((plugin) => !apps.some((app) => app.id === plugin.app) && matches([plugin.title])).map((plugin) => ({ ...pluginNode(plugin), children: [] }));
	return [...withSettings, ...rest];
}
