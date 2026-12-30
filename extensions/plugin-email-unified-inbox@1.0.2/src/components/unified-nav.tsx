"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { ChevronDown, ChevronRight, Inbox, Tag } from "@mailflare/plugin-sdk/host/components/icons";
import { useSelectedMailbox } from "@mailflare/plugin-sdk/host/components/mailbox-provider";
import { useSidebar } from "@mailflare/plugin-sdk/host/components/sidebar-state";
import { Button } from "@mailflare/plugin-sdk/host/components/ui/button";
import { useMessageCounts } from "@mailflare/plugin-sdk/host/hooks/use-message-counts";
import { getMailboxFolders } from "@mailflare/plugin-sdk/host/lib/folders/client";
import { hasActivePromotions } from "@mailflare/plugin-sdk/host/lib/promotions/ui-utils";
import { useChoice } from "./use-choice";
import { VIEWS } from "./views";

/** Set while "all inboxes" is the choice, so it survives a reload. */
const ALL_KEY = "mailflare:unified:all";
const CLOSED_KEY = "mailflare:unified:closed";

type Folder = { id: string; name: string; color?: string | null };

function readStored<T>(key: string, fallback: T): T {
	try {
		const value = localStorage.getItem(key);
		return value ? (JSON.parse(value) as T) : fallback;
	} catch {
		return fallback;
	}
}

function writeStored(key: string, value: unknown) {
	try {
		localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// Private windows may refuse; the choice then lasts until reload.
	}
}

function Row({ href, label, icon: Icon, iconColor, count, active, onSelect }: {
	href: string;
	label: string;
	icon: typeof Inbox;
	iconColor?: string | null;
	count?: number;
	active: boolean;
	onSelect: () => void;
}) {
	const { minimal, mobile } = useSidebar();
	return (
		<Link
			href={href}
			onClick={onSelect}
			title={label}
			aria-current={active ? "page" : undefined}
			className={`flex items-center gap-3 rounded-r-full pr-3 text-sm ${mobile ? "min-h-11" : "h-8"} ${minimal ? "justify-center pl-3" : "pl-6"} ${active ? "bg-accent-selected font-semibold text-fg" : "text-fg hover:bg-surface-strong"}`}
		>
			<Icon weight={active ? "fill" : undefined} className="h-4 w-4 shrink-0" style={iconColor ? { color: iconColor } : undefined} />
			{!minimal && <span className="min-w-0 flex-1 truncate">{label}</span>}
			{!minimal && !!count && <span className="text-xs text-fg-muted">{count > 99 ? "99+" : count}</span>}
		</Link>
	);
}

export function UnifiedNav({ normal }: { normal?: ReactNode }) {
	const { t } = useLanguage();
	const pathname = usePathname();
	const { minimal } = useSidebar();
	const { selectedMailbox, setSelectedMailbox, mailboxes, isLoading } = useSelectedMailbox();
	const { counts } = useMessageCounts(undefined, !isLoading);
	const [folders, setFolders] = useState<Record<string, Folder[]>>({});
	const [closed, setClosed] = useState<string[]>(() => readStored<string[]>(CLOSED_KEY, []));
	const restored = useRef(false);
	const { shown, sections, single } = useChoice(mailboxes);
	const only = single ? shown?.[0] : undefined;

	// After a reload the app picks one inbox; put "all inboxes" back. Later, picking an inbox anywhere ends it.
	useEffect(() => {
		if (isLoading || single === undefined) return;
		// The normal menu has no "all inboxes".
		if (only) {
			restored.current = true;
			writeStored(ALL_KEY, false);
			if (!selectedMailbox) setSelectedMailbox(only);
			return;
		}
		if (!restored.current) {
			restored.current = true;
			if (readStored(ALL_KEY, false)) setSelectedMailbox(null);
			return;
		}
		writeStored(ALL_KEY, !selectedMailbox);
	}, [isLoading, single, only, selectedMailbox, setSelectedMailbox]);

	const ids = (shown ?? []).map((mailbox) => mailbox.id).join();
	useEffect(() => {
		let cancelled = false;
		const load = () => {
			for (const id of ids ? ids.split(",") : []) {
				getMailboxFolders<{ folders?: Folder[] }>(id)
					.then((data) => {
						if (!cancelled) setFolders((current) => ({ ...current, [id]: data.folders ?? [] }));
					})
					.catch(() => {});
			}
		};
		load();
		window.addEventListener("mailflare:folders-changed", load);
		return () => {
			cancelled = true;
			window.removeEventListener("mailflare:folders-changed", load);
		};
	}, [ids]);

	const promotionsOn = hasActivePromotions(counts.promotionModes);
	const views = VIEWS.filter((view) => {
		if (sections && !sections.includes(view.href)) return false;
		if (view.href === "/scheduled") return counts.folders.scheduled.total > 0;
		if (view.href === "/promotions" || view.href === "/subscriptions") return promotionsOn;
		return true;
	});
	const viewCount: Record<string, number> = {
		"/inbox": counts.folders.inbox.unread,
		"/promotions": counts.folders.promotions.unread,
		"/drafts": counts.folders.drafts.total,
		"/scheduled": counts.folders.scheduled.total,
	};
	const isAt = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

	function toggle(id: string) {
		const next = closed.includes(id) ? closed.filter((item) => item !== id) : [...closed, id];
		writeStored(CLOSED_KEY, next);
		setClosed(next);
	}

	// Also while loading, since one inbox is the default.
	if (single !== false && normal) return normal;

	return (
		<nav className="flex flex-col gap-0.5">
			{views.map((view) => (
				<Row
					key={view.href}
					href={view.href}
					label={t(view.labelKey)}
					icon={view.icon}
					count={viewCount[view.href]}
					active={!selectedMailbox && isAt(view.href)}
					onSelect={() => setSelectedMailbox(null)}
				/>
			))}
			{views.length > 0 && <hr className="mx-6 my-2 border-line" />}
			{shown?.map((mailbox) => {
				const name = mailbox.displayName ?? mailbox.localPart;
				const address = `${mailbox.localPart}@${mailbox.hostname}`;
				const open = !closed.includes(mailbox.id);
				const current = selectedMailbox?.id === mailbox.id;
				const unread = counts.mailboxes.find((item) => item.mailboxId === mailbox.id)?.unread;
				const Chevron = open ? ChevronDown : ChevronRight;
				return (
					<div key={mailbox.id} className="flex flex-col gap-0.5">
						{!minimal && (
							<Button
								type="button"
								variant="ghost"
								aria-expanded={open}
								title={address}
								onClick={() => toggle(mailbox.id)}
								className="h-8 w-full justify-start gap-2 px-3 text-xs font-medium text-fg-muted"
							>
								<Chevron className="h-3 w-3 shrink-0" />
								<span className="min-w-0 flex-1 truncate text-left">{name}</span>
								{!open && !!unread && <span>{unread > 99 ? "99+" : unread}</span>}
							</Button>
						)}
						{(open || minimal) && (
							<>
								<Row
									href="/inbox"
									label={minimal ? name : t("navigation.inbox")}
									icon={Inbox}
									count={unread}
									active={current && isAt("/inbox")}
									onSelect={() => setSelectedMailbox(mailbox)}
								/>
								{!minimal && folders[mailbox.id]?.map((folder) => (
									<Row
										key={folder.id}
										href={`/labels/${folder.id}`}
										label={folder.name}
										icon={Tag}
										iconColor={folder.color}
										count={counts.customFolders[folder.id]?.unread}
										active={isAt(`/labels/${folder.id}`)}
										onSelect={() => setSelectedMailbox(mailbox)}
									/>
								))}
							</>
						)}
					</div>
				);
			})}
		</nav>
	);
}
