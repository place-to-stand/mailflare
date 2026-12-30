/** What the activity page may read from a stored row's metadata. Everything else (subjects, recipients) stays on the server. */

const SHOWN_KEYS = ["ipAddress", "city", "country", "device", "platform", "name", "names", "address", "email", "hostname", "fileName", "count", "role", "provider", "kind", "tool", "pluginId"];
const DETAIL_KEYS = ["fileName", "address", "email", "hostname", "name", "names", "pluginId", "role", "provider", "tool"];

export function readMetadata(raw: string | null): Record<string, unknown> {
	if (!raw) return {};
	try {
		const value: unknown = JSON.parse(raw);
		return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
	} catch {
		return {};
	}
}

export function safeMetadata(metadata: Record<string, unknown>): Record<string, unknown> {
	return Object.fromEntries(Object.entries(metadata).filter(([key]) => SHOWN_KEYS.includes(key)));
}

const text = (value: unknown): string => {
	if (typeof value === "string") return value;
	if (Array.isArray(value)) return value.filter((item) => typeof item === "string").join(", ");
	return "";
};

/** A short plain description of a row, such as a file name or the account it was done to. */
export function activityDetail(metadata: Record<string, unknown>, targetEmail: string | null, actorEmail: string | null): string {
	const parts = DETAIL_KEYS.map((key) => text(metadata[key])).filter(Boolean);
	if (targetEmail && targetEmail !== actorEmail && !parts.includes(targetEmail)) parts.unshift(targetEmail);
	if (typeof metadata.count === "number") parts.push(`×${metadata.count}`);
	return parts.join(" · ").slice(0, 160);
}
