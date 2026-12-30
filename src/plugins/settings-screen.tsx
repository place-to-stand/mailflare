"use client";

import { Suspense, type ComponentType, type LazyExoticComponent } from "react";
import { SectionRowSkeleton } from "@/components/page-skeletons";
import { useCurrentUser } from "@/hooks/use-current-user";
import { resolveAlias } from "@/lib/plugins/alias";
import { AppUnavailable } from "./app-page-gate";
import { AppPage, hasAppScreen } from "./app-pages";
import { useAppOn } from "./use-visible-apps";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Screen = ComponentType<any>;

/**
 * A settings screen an app owns, at an address core keeps serving. Shown only while the app is on. The app provides the
 * screen; core keeps its own copy as `fallback` for the releases that do not have it (see legacy-app-settings.ts).
 */
export function SettingsScreen({ app, page, fallback: Fallback, ...props }: { app: string; page: string; fallback: LazyExoticComponent<Screen> } & Record<string, unknown>) {
	const user = useCurrentUser();
	const on = useAppOn(app, user?.id);
	if (!on) return <AppUnavailable />;
	if (hasAppScreen(resolveAlias(app), page)) return <AppPage app={resolveAlias(app)} page={page} {...props} />;
	return (
		<Suspense fallback={<SectionRowSkeleton />}>
			<Fallback {...props} />
		</Suspense>
	);
}
