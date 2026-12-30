import { apiFetch, translate, useLanguage } from "@mailflare/plugin-sdk/ui";
import strings from "../strings.json";

export function useText() {
	const { locale } = useLanguage();
	return (key: keyof typeof strings.en, values?: Record<string, string | number>) => translate(strings, locale, key, values);
}

export async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
	const response = await apiFetch(`/api/email-client${path}`, {
		method,
		...(method === "GET" ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) }),
	});
	const data = (await response.json().catch(() => ({}))) as T & { error?: string };
	if (!response.ok) throw Object.assign(new Error(data.error ?? "Something went wrong"), { status: response.status });
	return data;
}

/** Lists and the mailbox menu reload on these, as they do for mail that arrives here. */
export function announceChange(mailboxes = false) {
	window.dispatchEvent(new CustomEvent("mailflare:messages-changed", { detail: { realtime: true } }));
	// The provider may have new folders or labels for the left menu.
	window.dispatchEvent(new Event("mailflare:folders-changed"));
	if (mailboxes) window.dispatchEvent(new CustomEvent("mailflare:mailbox-options-changed"));
}
