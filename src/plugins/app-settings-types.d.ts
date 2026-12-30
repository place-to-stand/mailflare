import type { AppSettingDeclaration } from "@/lib/plugins/list-types";

export type LegacyAppSettings = {
	/** The app's admin switches are still on core's General screen. */
	general: boolean;
	settings: (AppSettingDeclaration & { group?: string; slot?: "general" | "mailbox" })[];
};

export type ResolvedSetting = Omit<AppSettingDeclaration, "permission"> & {
	/** Id of the app that registered it. */
	app: string;
	/** The heading it is listed under: a translation key or a plain name. */
	group: string;
	/** Admin: its address. User: its `?settings=` value. */
	target: string;
	permission: NonNullable<AppSettingDeclaration["permission"]>;
	/** Set for a release that registers nothing: where core has always listed the entry. */
	slot?: "general" | "mailbox";
};
