/** One kind of activity an administrator can switch on. */
export type ActivityType = {
	type: string;
	/** A core translation key or a plain string. */
	label: string;
	description?: string;
	/** A core group key, or the name of the plugin that registered it. */
	group: string;
	/** The app whose settings screen also shows the switch. */
	app?: string;
	/** `audit_logs.action` values the switch covers; one ending in `*` is a prefix. */
	actions: string[];
	/** For an action that records more than this type: text one of which the row's metadata must hold. */
	match?: Record<string, string[]>;
	/** Text that rules a matched row out. */
	exclude?: string[];
};

export type ActivityPlugin = {
	id: string;
	name: string;
	activities?: readonly { type: string; label: string; description?: string }[];
};

export type ActivityInput = {
	type: string;
	actorUserId?: string | null;
	targetUserId?: string | null;
	mailboxId?: string | null;
	/** Never subjects, bodies, file contents, event titles, contact details, secrets, tokens or link addresses. */
	metadata?: Record<string, unknown>;
	/** Adds where the request came from (address, place, device). */
	request?: Request;
};

export type ActivityFilter = {
	actions: string[];
	prefixes: string[];
	matched: { action: string; match: string[]; exclude: string[] }[];
};
