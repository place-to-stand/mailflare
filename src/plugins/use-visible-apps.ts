"use client";

import { useEffect, useState } from "react";
import { AUTH_SESSION_CHANGED_EVENT } from "@/lib/auth/client";
import type { MenuApp } from "@/lib/apps/availability-utils";
import { resolveAlias } from "@/lib/plugins/alias";
import { builtApps } from "./generated-apps";

const CACHE_MS = 30_000;
const APPS_RESET_EVENT = "mailflare:visible-apps-reset";
type Answer = { apps: MenuApp[]; on?: string[] };
let cached: { at: number; answer: Promise<Answer> } | null = null;

function loadApps(): Promise<Answer> {
	if (cached && Date.now() - cached.at < CACHE_MS) return cached.answer;
	const answer = fetch("/api/apps").then(async (response) => {
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		return (await response.json()) as Answer;
	});
	const entry = { at: Date.now(), answer };
	cached = entry;
	answer.catch(() => {
		if (cached === entry) cached = null;
	});
	return answer;
}

/** Forget the answer, for example after the account changes or an app is switched, and have mounted screens ask again. */
export function resetVisibleApps(): void {
	cached = null;
	if (typeof window !== "undefined") window.dispatchEvent(new Event(APPS_RESET_EVENT));
}

let lastAccount: string | null = null;

// Signing in or out changes the answer.
if (typeof window !== "undefined") window.addEventListener(AUTH_SESSION_CHANGED_EVENT, resetVisibleApps);

/** What /api/apps says, or null until known (and when it cannot be read). */
export function useAppsAnswer(accountKey?: string | null): Answer | null {
	const [answer, setAnswer] = useState<Answer | null>(null);
	const [reloadKey, setReloadKey] = useState(0);
	useEffect(() => {
		const reload = () => setReloadKey((key) => key + 1);
		window.addEventListener(APPS_RESET_EVENT, reload);
		return () => window.removeEventListener(APPS_RESET_EVENT, reload);
	}, []);
	useEffect(() => {
		let active = true;
		// A different account may see different apps. Only a change of account forgets the answer, so the screens
		// that ask at the same time share one request.
		if (accountKey) {
			if (lastAccount && lastAccount !== accountKey) cached = null;
			lastAccount = accountKey;
		}
		loadApps()
			.then((next) => {
				if (active) setAnswer(next);
			})
			.catch(() => undefined);
		return () => {
			active = false;
		};
	}, [accountKey, reloadKey]);
	return answer;
}

/**
 * The apps this account can open, or null until known (and when the answer cannot be read), so a screen shows
 * what it showed before rather than hiding things on a failed request.
 */
export function useVisibleApps(accountKey?: string | null): MenuApp[] | null {
	return useAppsAnswer(accountKey)?.apps ?? null;
}

/** Whether an app is in this build and the installation has it on. True while unknown, so nothing flickers away on a failed request. */
export function useAppOn(appId: string, accountKey?: string | null): boolean {
	const on = useAppsAnswer(accountKey)?.on;
	const id = resolveAlias(appId);
	if (!builtApps.some((app) => app.id === id)) return false;
	return !on || on.includes(id);
}
