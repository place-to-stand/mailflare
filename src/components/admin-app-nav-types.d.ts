import type { ResolvedSetting } from "@/plugins/app-settings-types";

/** An app in the admin menu and the settings screens of it that this account may open. */
export type AdminNavApp = {
	id: string;
	/** A translation key or a plain name. */
	labelKey: string;
	/** Address of its logo. */
	image: string;
	entries: ResolvedSetting[];
};

/** A plugin with an admin settings page of its own. */
export type AdminNavPlugin = { id: string; title: string; app?: string };

export type AdminNavItemSource = AdminNavApp & {
	plugins: AdminNavPlugin[];
	/** The row opens its only screen. An app with a plugin page always lists them. */
	single: boolean;
};

export type AdminAppLink = { href: string; label: string };

export type AdminAppNavItemProps = {
	id: string;
	label: string;
	image: string;
	/** The screens to list: all of them, or those a search found. */
	links: AdminAppLink[];
	/** The app has one screen: its row opens that screen. */
	single: boolean;
	searching: boolean;
};
