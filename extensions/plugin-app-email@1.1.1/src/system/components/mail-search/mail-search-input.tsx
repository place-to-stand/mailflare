"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { X } from "@mailflare/plugin-sdk/host/components/icons";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { HeaderSearch } from "@mailflare/plugin-sdk/host/components/header-search";
import { useMailSearch } from "@mailflare/plugin-sdk/host/components/mail-search/mail-search-context";
import { useShortcuts } from "@mailflare/plugin-sdk/host/components/shortcuts";
import { useSelectedMailbox } from "@mailflare/plugin-sdk/host/components/mailbox-provider";
import { getMailboxFolders } from "@mailflare/plugin-sdk/host/lib/folders/client";
import { labelIdFromPath, searchScope, stripScope, withScope } from "./mail-search-utils";

const SEARCH_DEBOUNCE_MS = 250;

export function MailSearchInput({ mobileEnd }: { mobileEnd?: boolean }) {
	const { t } = useLanguage();
	const { query, setQuery } = useMailSearch();
	const pathname = usePathname();
	const labelId = labelIdFromPath(pathname);
	const { selectedMailbox, mailboxes } = useSelectedMailbox();
	const [label, setLabel] = useState<{ id: string; name: string }>();
	const scope = searchScope(pathname, label && label.id === labelId ? label.name : undefined);
	const [input, setInput] = useState(() => withScope(scope, query));
	const words = stripScope(input);
	const mailboxIds = (selectedMailbox ? [selectedMailbox] : mailboxes).map((mailbox) => mailbox.id).join();
	const { openCommandPalette, shortcutsEnabled, shortcutsPreferenceLoading } = useShortcuts();
	const showShortcutHints = shortcutsEnabled && !shortcutsPreferenceLoading;

	useEffect(() => {
		const delay = words ? SEARCH_DEBOUNCE_MS : 0;
		const timer = window.setTimeout(() => setQuery(words), delay);
		return () => window.clearTimeout(timer);
	}, [words, setQuery]);

	// Another page: swap the `in:` and keep the typed words.
	useEffect(() => {
		// eslint-disable-next-line react-hooks/set-state-in-effect -- follows the address.
		setInput((current) => withScope(scope, stripScope(current)));
	}, [scope]);

	useEffect(() => {
		if (!labelId) return;
		let cancelled = false;
		const load = () => {
			for (const id of mailboxIds ? mailboxIds.split(",") : []) {
				getMailboxFolders<{ folders?: { id: string; name: string }[] }>(id)
					.then((data) => {
						const found = data.folders?.find((folder) => folder.id === labelId);
						if (found && !cancelled) setLabel({ id: found.id, name: found.name });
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
	}, [labelId, mailboxIds]);

	return (
		<HeaderSearch
			value={input}
			onChange={setInput}
			label={t("search.mail")}
			mobileEnd={mobileEnd}
			placeholder={showShortcutHints ? t("search.mailHint") : t("search.mail")}
			inputProps={{ "data-mail-search-input": "" }}
			trailing={words ? (
				<button
					type="button"
					onMouseDown={(event) => event.preventDefault()}
					onClick={() => {
						setInput(withScope(scope, ""));
						setQuery("");
					}}
					className="rounded-full p-1 text-neutral-500 hover:bg-blue-100 hover:text-neutral-800"
					aria-label={t("search.clear")}
				>
					<X className="h-4 w-4" />
				</button>
			) : showShortcutHints ? (
				<button
					type="button"
					onClick={openCommandPalette}
					className="hidden sm:flex items-center gap-1 px-2 py-0.5 text-xs font-medium text-neutral-500 bg-white/70 hover:bg-white border border-neutral-200/80 rounded-md shadow-2xs transition-colors"
					title={t("search.openPalette")}
				>
					<span className="text-[11px] font-mono">⌘K</span>
				</button>
			) : null}
		/>
	);
}
