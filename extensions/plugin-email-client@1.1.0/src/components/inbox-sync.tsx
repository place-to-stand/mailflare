"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMailSearch } from "@mailflare/plugin-sdk/host/components/mail-search/mail-search-context";
import { announceChange, call } from "./api";

const EVERY_MS = 60_000;
const SEARCH_WAIT_MS = 1500;
type Refresh = { changed: boolean; mailboxIds: string[] };
type Account = { id: string; mailboxId: string };

/** One refresh at a time, however many mailbox menus are on the page. */
let running = false;
let again = false;
let searched = "";

async function refresh(push: boolean): Promise<Refresh | null> {
	if (running) {
		again ||= push;
		return null;
	}
	running = true;
	try {
		const result = await call<Refresh>("/refresh", "POST", { push });
		if (result.changed) announceChange();
		return result;
	} catch {
		return null;
	} finally {
		running = false;
		if (again) {
			again = false;
			setTimeout(() => void refresh(true), 1000);
		}
	}
}

/** The provider is asked for plain words; filters like `from:` stay with the local search. */
const plainWords = (query: string) => query.split(/\s+/).filter((word) => word && !word.includes(":")).join(" ");

/**
 * Nothing to see. Keeps outside accounts fresh while the inbox is open, sends changes made here within seconds, and
 * lets the search box also find mail that was never copied.
 */
export default function InboxSync({ mailboxId }: { mailboxId: string | null }) {
	const { query } = useMailSearch();
	const [mailboxIds, setMailboxIds] = useState<string[]>([]);
	const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const external = !!mailboxId && mailboxIds.includes(mailboxId);

	const run = useCallback(async (push: boolean) => {
		if (document.visibilityState !== "visible") return;
		const result = await refresh(push);
		if (result) setMailboxIds((current) => (current.join() === result.mailboxIds.join() ? current : result.mailboxIds));
	}, []);

	useEffect(() => {
		void run(false);
		const timer = setInterval(() => void run(false), EVERY_MS);
		// Something changed here (read, star, move, delete): send it on, once the clicks settle.
		const onChange = (event: Event) => {
			if ((event as CustomEvent<{ realtime?: boolean }>).detail?.realtime) return;
			if (pushTimer.current) clearTimeout(pushTimer.current);
			pushTimer.current = setTimeout(() => void run(true), 3000);
		};
		window.addEventListener("mailflare:messages-changed", onChange);
		return () => {
			clearInterval(timer);
			window.removeEventListener("mailflare:messages-changed", onChange);
		};
	}, [run]);

	useEffect(() => {
		const words = plainWords(query);
		if (!external || words.length < 3) return;
		const timer = setTimeout(async () => {
			const key = `${mailboxId} ${words}`;
			if (searched === key) return;
			searched = key;
			try {
				const account = (await call<{ accounts: Account[] }>("")).accounts.find((item) => item.mailboxId === mailboxId);
				if (!account) return;
				const { added } = await call<{ added: number }>(`/${account.id}/search`, "POST", { query: words });
				if (added) announceChange();
			} catch {
				// What is saved here has already been searched.
				searched = "";
			}
		}, SEARCH_WAIT_MS);
		return () => clearTimeout(timer);
	}, [external, mailboxId, query]);

	return null;
}
