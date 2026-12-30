"use client";

import Link from "next/link";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { matchesPageSearch } from "@/components/admin-search-utils";
import { Bell, ChevronDown, Download, Puzzle, KeyRound, Palette, Search, ShieldCheck, UserRound } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { AppIcon, IconButton, Input } from "@/design-system";
import { useCurrentUser } from "@/hooks/use-current-user";
import { cn } from "@/lib/utils";
import type { SettingsNavExtension, SettingsNavNode } from "./settings-nav-types";
import { isActiveSettingsPath, settingsExtensionsFor, settingsNavSectionsFor } from "./settings-nav-utils";
import { appSettingIcon } from "@/components/app-setting-icons";
import { useAppSettings } from "@/plugins/use-app-settings";
import { builtApps } from "@/plugins/generated-apps";
import { usePluginSettingsPages } from "@/plugins/plugin-slot";
import { useSendAsEnabled } from "./send-as-settings";

const ICONS: Record<string, typeof Search> = {
	"/settings/appearance": Palette,
	"/settings/account": UserRound,
	"/settings/notifications": Bell,
	"/settings/import-export": Download,
	"/settings/credentials/password": KeyRound,
	"/settings/credentials": ShieldCheck,
};

export function SettingsNav({ section: activeSection, getHref, query, onQueryChange, account }: { section: string; getHref: (section: string) => string; query: string; onQueryChange: (query: string) => void; account?: ReactNode }) {
	const { t } = useLanguage();
	const user = useCurrentUser();
	// Which menu items with sub pages the user opened or closed by hand; the others follow the active page.
	const [toggled, setToggled] = useState<Record<string, boolean>>({});
	const sendAsEnabled = useSendAsEnabled();
	const appSettings = useAppSettings("user");
	// Core's pages, and what a release that registers nothing has; the rest is listed under Extensions.
	const navSections = settingsNavSectionsFor(appSettings.filter((entry) => entry.slot));
	const canManageMailboxes = user?.canManageMailboxes === true;
	const extensions = settingsExtensionsFor(appSettings, usePluginSettingsPages(), builtApps, { t, query, canManageMailboxes, sendAsEnabled });
	const isAt = (value: string) => isActiveSettingsPath(`/settings/${activeSection}`, `/settings/${value}`);
	const holds = (node: SettingsNavExtension) => node.children.some((child) => isAt(child.value));
	// Opens the menu of the page being shown, which may only be listed once the apps are known.
	const activeParent =
		navSections.flatMap((section) => section.items).find((entry) => entry.children?.length && activeSection !== "credentials/password" && isActiveSettingsPath(`/settings/${activeSection}`, entry.href))?.href ??
		extensions.find((entry) => entry.children.length && holds(entry))?.value;
	// Opening a page with sub pages opens its menu, and it stays open until its chevron is clicked.
	useEffect(() => {
		// eslint-disable-next-line react-hooks/set-state-in-effect -- opens the menu of the page being shown.
		if (activeParent) setToggled((current) => (current[activeParent] === undefined ? { ...current, [activeParent]: true } : current));
	}, [activeParent]);
	const sections = navSections.map((section) => ({
		...section,
		items: section.items.filter((item) => (!item.requiresMailboxAccess || canManageMailboxes) && matchesPageSearch(query, item.searchPrefixes, [t(item.labelKey), t(section.labelKey)], t)),
	})).filter((section) => section.items.length > 0);

	/** A sub item: its link with the tree line and dot in front. */
	const subLink = (node: SettingsNavNode, active: boolean, last: boolean) => (
		<Link
			href={getHref(node.value)}
			replace
			scroll={false}
			aria-current={active ? "page" : undefined}
			className={cn(
				"flex flex-1 items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
				active ? "bg-accent-selected font-semibold dark:text-on-fill" : "hover:bg-surface-muted",
			)}
		>
			<span aria-hidden="true" className="relative -my-1.5 flex w-4 shrink-0 items-center justify-center self-stretch max-md:hidden">
				<span className="absolute left-1/2 top-0 h-1/2 w-px -translate-x-1/2 bg-line" />
				{!last && <span className="absolute bottom-0 left-1/2 h-1/2 w-px -translate-x-1/2 bg-line" />}
				<span className={cn("relative size-[5px] rounded-full", active ? "bg-current" : "bg-line")} />
			</span>
			{node.label}
		</Link>
	);

	return (
		<div className="flex min-h-0 shrink-0 flex-col md:w-62 md:pt-4">
			<div className="relative pl-4 pr-14 pt-3 md:px-4 md:pt-0">
				<Search aria-hidden="true" className="pointer-events-none absolute left-7 md:left-7 top-1/2 mt-1.5 h-4 w-4 -translate-y-1/2 text-fg-muted md:mt-0" />
				<Input type="search" value={query} onChange={(event) => onQueryChange(event.target.value)} aria-label={t("admin.search")} placeholder={t("common.search")} className="bg-surface pl-9" />
			</div>
			<div className="flex min-h-0 items-center md:flex-1 md:flex-col md:items-stretch">
			<div className="flex min-h-0 min-w-0 flex-1 gap-4 overflow-x-auto py-3 pl-4 pr-2 md:flex-col md:gap-7 md:overflow-y-auto md:px-4 md:pb-6 md:pt-6">
				{sections.map((section) => (
					<div key={section.labelKey} className="shrink-0 md:space-y-3">
						<h2 className="hidden px-3 text-sm font-semibold text-fg-muted md:block">
							{t(section.labelKey)}
						</h2>
						<nav aria-label={t(section.labelKey)} className="flex gap-px md:flex-col">
							{section.items.map((item) => {
								// Password has its own item, so Access does not light up with it.
								const active = isActiveSettingsPath(`/settings/${activeSection}`, item.href) && !section.items.some((other) => other.href.startsWith(`${item.href}/`) && isActiveSettingsPath(`/settings/${activeSection}`, other.href));
								const Icon = ICONS[item.href] ?? appSettingIcon(item.icon);
								const base = item.href.replace("/settings/", "");
								// A page with its own main screen lists it first, as General.
								const children = [...(item.mainPage && item.children?.length ? [{ id: "", labelKey: "settings.nav.general" as const }] : []), ...(item.children ?? [])].filter((child) => !("requiresSendAs" in child && child.requiresSendAs) || sendAsEnabled);
								const childPath = (id: string) => (id ? `${base}/${id}` : base);
								const expanded = toggled[item.href] ?? active;
								const activeChild = children.find((child) => activeSection === childPath(child.id)) ?? (active ? children[0] : undefined);
								return (
									<div key={item.href} className="flex gap-px md:flex-col md:gap-0">
										<div className="relative flex items-center">
											<Link
												// A menu without a main page opens its first sub page.
												href={getHref(children.length && !item.mainPage ? childPath(children[0].id) : base)}
												replace
												scroll={false}
												// Clicking a menu that was closed by hand opens it again.
												onClick={() => children.length > 0 && setToggled((current) => ({ ...current, [item.href]: true }))}
												aria-current={active && !activeChild ? "page" : undefined}
												className={cn(
													"flex flex-1 items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
													active && !activeChild ? "bg-accent-selected font-semibold dark:text-on-fill" : "hover:bg-surface-muted",
													children.length > 0 && "md:pr-9",
												)}
											>
												<Icon aria-hidden="true" weight={active ? "fill" : undefined} className="h-4 w-4 shrink-0" />
												{t(item.labelKey)}
											</Link>
											{children.length > 0 && (
												<IconButton
													aria-label={t(item.labelKey)}
													aria-expanded={expanded}
													className={cn("absolute right-2 hidden rounded-full p-1 hover:bg-fg/10 hover:text-fg md:inline-flex", active ? "text-fg" : "text-fg-muted opacity-60")}
													onClick={() => setToggled((current) => ({ ...current, [item.href]: !expanded }))}
												>
													<ChevronDown aria-hidden="true" className={cn("h-3 w-3 transition-transform", !expanded && "-rotate-90")} />
												</IconButton>
											)}
										</div>
										{expanded && children.map((child, index) => {
											return <Fragment key={child.id || "general"}>{subLink({ value: childPath(child.id), label: t(child.labelKey) }, activeChild?.id === child.id, index === children.length - 1)}</Fragment>;
										})}
									</div>
								);
							})}
						</nav>
					</div>
				))}
				{extensions.length > 0 && (
					<div className="shrink-0 md:space-y-3">
						<h2 className="hidden px-3 text-sm font-semibold text-fg-muted md:block">{t("settings.nav.extensions")}</h2>
						<nav aria-label={t("settings.nav.extensions")} className="flex gap-px md:flex-col">
							{extensions.map((extension) => {
								const children = extension.children;
								// An extension with no app is a link of its own.
								const active = children.length ? holds(extension) : isAt(extension.value);
								// The longest address that fits wins: a sub page also sits under its setting's address.
								const activeChild = children.filter((child) => isAt(child.value)).sort((a, b) => b.value.length - a.value.length)[0];
								const expanded = toggled[extension.value] ?? active;
								return (
									<div key={extension.value} className="flex gap-px md:flex-col md:gap-0">
										<div className="relative flex items-center">
											<Link
												href={getHref(extension.value)}
												replace
												scroll={false}
												// Clicking a menu that was closed by hand opens it again.
												onClick={() => children.length > 0 && setToggled((current) => ({ ...current, [extension.value]: true }))}
												aria-current={active && !children.length ? "page" : undefined}
												className={cn(
													"flex flex-1 items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
													active && !children.length ? "bg-accent-selected font-semibold dark:text-on-fill" : "hover:bg-surface-muted",
													children.length > 0 && "md:pr-9",
												)}
											>
												{extension.icon ? <AppIcon src={extension.icon} className="size-4 shrink-0 md:size-4" /> : <Puzzle aria-hidden="true" weight={active ? "fill" : undefined} className="h-4 w-4 shrink-0" />}
												{extension.label}
											</Link>
											{children.length > 0 && (
												<IconButton
													aria-label={extension.label}
													aria-expanded={expanded}
													className={cn("absolute right-2 hidden rounded-full p-1 hover:bg-fg/10 hover:text-fg md:inline-flex", active ? "text-fg" : "text-fg-muted opacity-60")}
													onClick={() => setToggled((current) => ({ ...current, [extension.value]: !expanded }))}
												>
													<ChevronDown aria-hidden="true" className={cn("h-3 w-3 transition-transform", !expanded && "-rotate-90")} />
												</IconButton>
											)}
										</div>
										{expanded && children.map((child, index) => <Fragment key={child.value}>{subLink(child, activeChild === child, index === children.length - 1)}</Fragment>)}
									</div>
								);
							})}
						</nav>
					</div>
				)}
			</div>
			</div>
			<div className="shrink-0 px-4 pb-3 md:pb-4 md:pt-2">{account}</div>
		</div>
	);
}
