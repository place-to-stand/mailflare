import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@mailflare/plugin-sdk/ui";

const URL = "/api/plugins/email-unified-inbox/choice";
const CHANGED = "mailflare:unified-choice-changed";

/** `null` in either field: never chosen. */
type Choice = { ids: string[] | null; sections: string[] | null };

/**
 * What the user switched on. `shown` is the inboxes among `mailboxes` (null while loading), `sections` the
 * combined views (null: all of them).
 */
export function useChoice<T extends { id: string; isPrimary?: boolean }>(mailboxes: T[]) {
	const [choice, setChoice] = useState<Choice | undefined>(undefined);
	const [failed, setFailed] = useState(false);

	const load = useCallback(async () => {
		try {
			const response = await apiFetch(URL);
			if (!response.ok) throw new Error("load failed");
			setChoice((await response.json()) as Choice);
		} catch {
			setChoice({ ids: null, sections: null });
		}
	}, []);

	useEffect(() => {
		const reload = () => void load();
		reload();
		window.addEventListener(CHANGED, reload);
		return () => window.removeEventListener(CHANGED, reload);
	}, [load]);

	const main = mailboxes.find((mailbox) => mailbox.isPrimary) ?? mailboxes[0];
	const picked = mailboxes.filter((mailbox) => choice?.ids?.includes(mailbox.id));
	const shown = choice === undefined ? null : picked.length ? picked : main ? [main] : [];

	/** Only one inbox is on; undefined while loading. */
	const single = shown === null ? undefined : shown.length === 1;

	const save = useCallback(async (patch: { ids?: string[]; sections?: string[] }) => {
		setFailed(false);
		// Shown at once, so a second switch builds on the first.
		setChoice((current) => (current ? { ...current, ...patch } : current));
		const response = await apiFetch(URL, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) }).catch(() => null);
		if (!response?.ok) {
			setFailed(true);
			void load();
			return;
		}
		window.dispatchEvent(new Event(CHANGED));
		// Lists and counts over all inboxes now load another set.
		if (patch.ids) window.dispatchEvent(new Event("mailflare:messages-changed"));
	}, [load]);

	return { shown, single, sections: choice?.sections ?? null, ready: choice !== undefined, save, failed };
}
