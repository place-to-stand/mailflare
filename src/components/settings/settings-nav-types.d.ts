import type { TranslationKey } from "@/lib/i18n/types";

export type SettingsNavItem = {
	href: string;
	labelKey: TranslationKey;
	requiresMailboxAccess?: boolean;
	/** Name of an app setting's icon (app-setting-icons.ts). */
	icon?: string;
	/** Sub pages, shown under the item and opened as `<item>/<id>`. The first one opens with the item. */
	children?: { id: string; labelKey: TranslationKey; /** Listed only when the administrator has Send as on. */ requiresSendAs?: boolean }[];
	/** The item is a page of its own, so opening it does not open its first sub page. */
	mainPage?: boolean;
	/** Text keys the page uses, so a search can find a setting by its wording. */
	searchPrefixes: string[];
};

/** One link of the settings menu. `value` is its `?settings=` value. */
export type SettingsNavNode = {
	value: string;
	label: string;
};

/** An app under Extensions, with its own settings and those of its plugins as `children`. */
export type SettingsNavExtension = SettingsNavNode & {
	children: SettingsNavNode[];
	/** The app's icon image; a plugin that belongs to no app has none. */
	icon?: string;
};

export type SettingsNavSection = {
	labelKey: TranslationKey;
	items: SettingsNavItem[];
};
