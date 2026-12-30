/** Left menu pages that show their own `in:` in the search box. The Inbox shows none. */
const TABS = ["promotions", "starred", "snoozed", "sent", "scheduled", "drafts", "archived", "spam", "trash"];

export function slugify(name: string): string {
	return name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
}

export function labelIdFromPath(pathname: string): string | undefined {
	const [, first, second] = pathname.split("/");
	return first === "labels" || first === "folders" ? second : undefined;
}

export function searchScope(pathname: string, labelName?: string): string {
	const first = pathname.split("/")[1] ?? "";
	if (TABS.includes(first)) return `in:${first}`;
	const slug = labelName ? slugify(labelName) : "";
	return slug ? `in:label/${slug}` : "";
}

/** The typed words alone: the open page already limits the list, so `in:` is not sent. */
export function stripScope(input: string): string {
	return input.replace(/(^|\s)in:\S*/gi, " ").trim();
}

export function withScope(scope: string, words: string): string {
	return scope ? `${scope} ${words}` : words;
}
