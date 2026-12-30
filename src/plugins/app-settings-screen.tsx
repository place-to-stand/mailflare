"use client";

import { notFound } from "next/navigation";
import type { ComponentType } from "react";
import { useCurrentUser } from "@/hooks/use-current-user";
import { resolveAlias } from "@/lib/plugins/alias";
import { AppUnavailable } from "./app-page-gate";
import { matchSettingPage, resolveSettings } from "./app-settings-utils";
import { appPages } from "./generated-app-pages";
import { maySee } from "./use-app-settings";
import { useAppsAnswer } from "./use-visible-apps";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Screen = ComponentType<any>;

const allSettings = resolveSettings();

/**
 * The general entry for a registered settings screen that has no file in core: `path` is the app id and the rest of the
 * address. The admin frame or the settings modal is around it; values of `[id]` come in as the `params` prop.
 */
export function AppSettingsScreen({ scope, path }: { scope: "admin" | "user"; path: string[] }) {
	const user = useCurrentUser();
	const answer = useAppsAnswer(user?.id);
	const [appId = "", ...rest] = path;
	const screens = appPages[resolveAlias(appId)] as Record<string, Screen> | undefined;
	const match = screens && matchSettingPage(allSettings, scope, appId, rest.join("/"), Object.keys(screens));
	// In the settings window "not found" would replace the page behind it, so it only says so there.
	if (!screens || !match) return scope === "admin" ? notFound() : <AppUnavailable />;
	const open = scope === "admin" ? answer?.on : answer?.apps.map((app) => app.id);
	if ((open && !open.includes(match.entry.app)) || (user && !maySee(match.entry, user))) return <AppUnavailable />;
	const Content = screens[match.key];
	return <Content params={match.params} />;
}
