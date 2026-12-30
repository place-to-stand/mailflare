/*
 * The whole contract between Mailflare and a plugin. Plugins import types from here, never from core,
 * so a core refactor does not break them.
 */

import type { DatabaseOpenOptions, SqlExecutor } from "../../db/drivers/types";
import type { PluginRealtimeEvent } from "./realtime-types";

export type Capability =
	| "storage"
	| "tables"
	| "settings"
	| "env"
	| "http"
	| "messages:read"
	| "messages:content"
	| "domains:read"
	| "domains:hosts"
	| "email:transformHtml"
	| "suppressions"
	| "license:read"
	| "realtime"
	| "queue";

export type PluginDialect = "sqlite" | "postgres" | "mysql";

export type PluginMessage = {
	id: string;
	mailboxId: string | null;
	direction: "inbound" | "outbound";
	from: string;
	to: string;
	subject: string;
	status: string;
};

export type PluginDomain = { id: string; hostname: string };

export type PluginUser = { id: string; email: string; role: "admin" | "user" };

export type PluginRow = Record<string, unknown>;

export type PluginStatement = {
	bind(...values: unknown[]): PluginStatement;
	run(): Promise<{ changes: number }>;
	first<T = PluginRow>(): Promise<T | null>;
	all<T = PluginRow>(): Promise<T[]>;
};

export type PluginRecord<T = unknown> = { id: string; data: T; key: string | null; sort: number | null };

export type PluginStorage = {
	get<T = unknown>(collection: string, id: string): Promise<PluginRecord<T> | null>;
	put(collection: string, id: string, data: unknown, index?: { key?: string | null; sort?: number | null }): Promise<void>;
	delete(collection: string, id: string): Promise<void>;
	/** Newest `sort` first; at most 500 rows. */
	list<T = unknown>(collection: string, options?: { key?: string; limit?: number }): Promise<PluginRecord<T>[]>;
};

export type PluginSettingField = { type: "string" | "number" | "boolean" | "secret"; label: string; default?: string | number | boolean };

export type PluginSettings = {
	get(): Promise<Record<string, unknown>>;
	/** `null` removes a value. Secret fields are encrypted when the installation has an encryption key. */
	set(patch: Record<string, unknown>): Promise<void>;
};

export type PluginLicense = Readonly<{ licensed: boolean; plan: string | null; features: readonly string[] }>;

/** What a plugin can reach. A member exists only when its capability is declared. */
export type PluginContext = {
	pluginId: string;
	log: (message: string, detail?: unknown) => void;
	storage?: PluginStorage;
	/** SQL on the plugin's own declared tables only. Must run on SQLite, PostgreSQL and MySQL. */
	db?: { dialect: PluginDialect; prepare(sql: string): PluginStatement };
	settings?: PluginSettings;
	/** The declared environment variables, read only. */
	env?: Readonly<Record<string, string | undefined>>;
	http?: { fetch: (input: string, init?: RequestInit) => Promise<Response> };
	messages?: {
		get(messageId: string): Promise<PluginMessage | null>;
		/** The message when this user may read it (mailbox access and draft privacy applied by core). */
		getForUser(userId: string, messageId: string): Promise<PluginMessage | null>;
	};
	domains?: {
		get(id: string): Promise<PluginDomain | null>;
		getByHostname(hostname: string): Promise<PluginDomain | null>;
		getForUser(userId: string, id: string): Promise<PluginDomain | null>;
	};
	/** Absent on an older Mailflare. */
	domainHosts?: {
		/** False where this installation cannot add custom domains itself. */
		available: boolean;
		/** Attaches the domain or one of its subdomains to the Worker. */
		attach(domainId: string, hostname: string): Promise<void>;
	};
	suppressions?: { record(entry: { domainId: string; email: string; reason: "bounce" | "complaint"; detail?: string }): Promise<void> };
	license?: { read(): Promise<PluginLicense> };
	realtime?: { notify(userId: string, event: PluginRealtimeEvent): Promise<void> };
	queue?: { enqueue(job: string, payload: unknown, options?: { delaySeconds?: number }): Promise<void> };
};

export type BeforeDeliverEvent = {
	messageId: string;
	from: string;
	to: string;
	subject: string;
	html: string | undefined;
	/** This plugin's own options, chosen in the composer or passed to the send API. */
	options: Record<string, unknown>;
	/** Origin of the request that composed the message, when there was one. */
	publicOrigin: string | undefined;
};

export type DecorateListEvent = { userId: string; messages: { id: string; direction: "inbound" | "outbound" }[] };

/** What a plugin may read of an incoming message to judge it. */
export type SpamSignalsEvent = {
	subject: string | null;
	from: string;
	replyTo: string | null;
	text: string | null;
	html: string | null;
	/** The mailbox the message is for, so a plugin can keep what it learns apart. Missing on an older Mailflare. */
	mailboxId?: string;
	/** Names and types only, never the files. */
	attachments: { filename: string; type: string }[];
	/** What only Mailflare knows about the sender. Missing on an older Mailflare: treat the sender as not verified. */
	sender?: {
		/** The From address these facts are about. */
		address: string;
		/** DMARC passed and no sender check failed. */
		verified: boolean;
		/** A saved contact, someone written to, a "Not spam" sender of this mailbox or a domain of an admin's brand. */
		known: boolean;
		/** This mailbox's user reported the sender as spam. */
		reported: boolean;
	};
};

/** Someone marked a received message "Spam" or "Not spam". */
export type SpamFeedbackEvent = {
	messageId: string;
	mailboxId: string;
	classification: "spam" | "ham";
	subject: string | null;
	from: string;
	text: string | null;
	html: string | null;
	/** What was said about the message when it arrived. */
	signals: { id: string; score: number }[];
};

/** One reason for or against spam. Core prefixes `id` with the plugin id and limits the score. */
export type PluginSpamSignal = { id: string; score: number; reason: string; metadata?: Record<string, unknown> };

export type HookEvents = {
	/** May only replace the HTML handed to the provider; the stored copy is never changed. */
	"email:beforeDeliver": { event: BeforeDeliverEvent; result: { html?: string } | void };
	"email:afterDeliver": { event: { messageId: string; from: string; to: string }; result: void };
	"message:afterReceive": { event: { messageId: string; mailboxId: string }; result: void };
	/**
	 * Runs while incoming mail is scored; needs `messages:content`. A plugin's signals add at most +90 (enough to move a message to Spam alone) and take away
	 * at most -10 in total, and at most 5 seconds are waited for.
	 */
	"email:spamSignals": { event: SpamSignalsEvent; result: PluginSpamSignal[] | void };
	/** Runs after "Spam" or "Not spam" changes what a message is; needs `messages:content`. */
	"email:spamFeedback": { event: SpamFeedbackEvent; result: void };
	/**
	 * Takes over spam scoring and "report spam" training; needs `messages:content`. The handler returns the engine
	 * object (see `SpamEngine` in Mailflare's `lib/spam/types`). The first enabled plugin with one wins.
	 */
	"email:spamEngine": { event: undefined; result: unknown };
	/** Extra fields per message id; core files them under `message.plugins[pluginId]`. */
	"messages:decorateList": { event: DecorateListEvent; result: Record<string, Record<string, unknown>> | void };
	/** Which mailboxes a view over all inboxes loads. May only narrow `mailboxIds`. */
	"mail:unifiedScope": { event: { userId: string; mailboxIds: string[]; primaryMailboxId: string }; result: { mailboxIds: string[] } | void };
	cron: { event: { now: Date; schedule: "frequent" | "daily" }; result: void };
	"queue:job": { event: { job: string; payload: unknown }; result: void };
	"plugin:install": { event: Record<string, never>; result: void };
	"plugin:uninstall": { event: Record<string, never>; result: void };
	"plugin:enable": { event: Record<string, never>; result: void };
	"plugin:disable": { event: Record<string, never>; result: void };
};

export type HookName = keyof HookEvents;

export type HookDefinition<K extends HookName> = {
	handler: (event: HookEvents[K]["event"], ctx: PluginContext) => HookEvents[K]["result"] | Promise<HookEvents[K]["result"]>;
	/** Higher runs first. Default 100. */
	priority?: number;
	/** Milliseconds. Default 2000, at most 30000. */
	timeout?: number;
};

export type PluginHooks = { [K in HookName]?: HookDefinition<K> };

export type PluginRouteRequest = {
	request: Request;
	params: Record<string, string>;
	/** Null only on public routes. */
	user: PluginUser | null;
};

export type PluginRoute = {
	/** Relative to `/api/plugins/<id>/`; `:name` matches one segment. */
	path: string;
	method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
	/** Routes need a session or an API key with the `plugins` scope unless declared public. */
	public?: boolean;
	/** Public routes only: requests per minute per client address. Default 120. */
	rateLimit?: number;
	/** Extra permission core checks before the handler runs. */
	permission?: "domains" | "primary";
	handler: (input: PluginRouteRequest, ctx: PluginContext) => Response | Promise<Response>;
};

export type PluginMigration = { name: string; statements: string[] };

export type PluginDefinition = {
	id: string;
	version: string;
	/** Compatible core versions, for example ">=0.5.0 <1.0.0". */
	mailflare: string;
	name: string;
	description?: string;
	requires?: string[];
	capabilities: Capability[];
	/** Tables reachable through `ctx.db`. */
	tables?: string[];
	/** Environment variables reachable through `ctx.env`. */
	env?: string[];
	/** Hosts reachable through `ctx.http.fetch`; `*.example.com` matches subdomains. */
	allowedHosts?: string[];
	migrations?: Partial<Record<PluginDialect, PluginMigration[]>>;
	hooks?: PluginHooks;
	routes?: PluginRoute[];
	settingsSchema?: Record<string, PluginSettingField>;
	/**
	 * For an app or feature: why its settings are incomplete or unusable, or null when it can run. While it returns a
	 * reason the plugin stays off. Sync and variables only, as it runs on requests.
	 */
	configError?: (env: Readonly<Record<string, string | undefined>>) => string | null;
	/** Entries this plugin adds to registers owned by the system or an app. */
	registers?: PluginRegisters;
};

/**
 * Registers: lists a layer opens and the layers above add to. The owner defines the entry, checks permissions and
 * runs it; it never knows who added one. An entry disappears with its plugin when that is not in the build or is off.
 */
export type SetupCheckResult = {
	/** `missing`: a setting is not there. `invalid`: it is there but cannot work. */
	status: "ok" | "warning" | "missing" | "invalid";
	message: string;
	/** What to do: which variable, which DNS record, which setting. */
	fix?: string;
};

/** An entry in the system's "setup checks" register. Read only and quick: it runs when the check page opens, never per request. */
export type SetupCheck = {
	id: string;
	title: string;
	run: (ctx: PluginContext) => SetupCheckResult | Promise<SetupCheckResult>;
};

/**
 * A notice about an account. `user.deleted` fires once, just before the account's rows are removed, so an app can clean up
 * what only it owns (files, routes, stored objects). `user.transferred` fires when an admin hands an account's data to another
 * account. A failing entry never stops the others and never undoes the change: it is logged and listed on Admin -> System.
 */
export type AccountEvent = "user.deleted" | "user.transferred" | "user.created";

export type AccountEventInput = {
	userId: string;
	/** `user.transferred`: the display name of the account the data came from, and who receives it. */
	fromName?: string;
	toUserId?: string;
	/** The system environment. Only apps shipped with Mailflare receive it; the type is left open on purpose. */
	env: unknown;
};

export type AccountEventEntry = {
	/** Shown on the System page when the entry fails. */
	id: string;
	event: AccountEvent;
	handler: (input: AccountEventInput) => void | Promise<void>;
};

/**
 * A recurring task an app owns. The system calls it only while the app is built, on and has what it requires.
 * `frequent` runs every five minutes on Workers and every minute when self-hosted; `spaced` runs every five minutes
 * on every runtime (for tasks written around that cadence); `daily` runs at 02:00 UTC.
 */
export type AppJobEntry = {
	id: string;
	name: string;
	schedule: "frequent" | "spaced" | "daily";
	run: (input: { env: unknown; now: Date }) => unknown;
};

/**
 * Services one app offers another, by name and version (`calendar.v1`). A consumer asks the system for the name; when no
 * build item offers it, or the offering app is off, it gets nothing and skips the feature. Several items may one day offer the same name.
 */
export type DavAreaEntry = { area: "calendars" | "addressbooks"; load: () => Promise<unknown> };

/**
 * A tool a plugin offers to the chat Assistant and, when `mcp` is set, to MCP clients. One definition serves both:
 * the system lists the tools of plugins that are built and on, checks scopes and mailbox access for MCP, and calls `run`.
 * `inputSchema` is a zod object (without `mailboxId`; MCP adds it when `mcp.mailbox` is set).
 */
export type ToolEntry = {
	name: string;
	description: string;
	inputSchema: unknown;
	/** Offered to the Assistant. Default true. */
	assistant?: boolean;
	/** Offered over MCP under `name` (or `mcp.name`), for keys that hold `scope`. Absent: not offered over MCP. */
	mcp?: {
		name?: string;
		description?: string;
		scope: string;
		/** The tool checks scope and mailbox itself (and records refusals); the system skips its own check. */
		selfChecked?: boolean;
		/** The call names a mailbox (`mailboxId`), which the key must be allowed to use. */
		mailbox?: boolean;
		readOnly?: boolean;
		destructive?: boolean;
		idempotent?: boolean;
		openWorld?: boolean;
		/** The answer contains text written by third parties: it is labelled so. */
		untrusted?: boolean;
		/** No audit line (default: one line per call). */
		quiet?: boolean;
	};
	/** Whether this account may see the tool (for example Calendar switched off for the account). */
	available?: (user: { id: string; calendarEnabled?: boolean; driveEnabled?: boolean }) => boolean;
	/** `context` is core's tool context (env, user, mailbox, origin, MCP key); `input` is the parsed input. */
	run: (context: never, input: never) => Promise<unknown>;
};

/**
 * What an app removes outside the database before "Remove data" drops its tables (files in the bucket, say). It runs while the app is
 * off, may be called again after a failure, and a failure stops the clean-up before any table is dropped.
 */
export type DataCleanupEntry = { id: string; run: (input: { env: unknown }) => void | Promise<void> };

export type ServiceMap = Record<string, unknown>;

/** What Calendar offers as `calendar.v1`. `env` is the system environment (see AccountEventInput). */
export type CalendarServiceV1 = {
	/** `(start, end) => busy` for these people over [from, to). */
	busyChecker(env: unknown, hostIds: string[], from: Date, to: Date): Promise<(start: Date, end: Date) => boolean>;
	/** One event per host, only when none of them is busy, in one step. False when a host was busy. */
	bookEvents(
		env: unknown,
		event: { hostIds: string[]; name: string; location: string; color: string; timeZone: string },
		guest: { name: string; email: string; otherEmails?: string[]; notes?: string },
		startsAt: string,
		endsAt: string,
	): Promise<boolean>;
	/** Removes the events `bookEvents` made for a booking (same hosts, guest name and times) so the time is free again. */
	cancelBookedEvents?(
		env: unknown,
		event: { hostIds: string[]; name: string },
		guest: { name: string },
		startsAt: string,
		endsAt: string,
	): Promise<void>;
};

/** Quick and read only: every app's count runs when the launcher opens. Zero shows no badge. */
export type AppBadge = (ctx: {
	/** The system environment. Only apps shipped with Mailflare receive it; the type is left open on purpose. */
	env: unknown;
	user: { id: string; email: string; role: string };
}) => Promise<number>;

/**
 * Mailboxes whose mail lives in an outside account. The system asks before sending, when a message is opened and when
 * one is deleted for good; the app that offers this keeps the rest in step on its own.
 */
export type MailAccountsEntry = {
	/** A sender for this mailbox, or null when it is an ordinary one. `message` is the system's OutboundProviderMessage. */
	sender(env: unknown, mailboxId: string): Promise<((message: unknown) => Promise<{ messageId: string }>) | null>;
	/** Fetches what is still missing of a message and its conversation. True when something was stored. */
	open(env: unknown, messageId: string): Promise<boolean>;
	/** The message is being deleted for good. */
	deleted(env: unknown, messageId: string): Promise<void>;
};

export type PluginRegisters = {
	/** Outside mail accounts. */
	"mail.accounts"?: MailAccountsEntry;
	/** The system's setup checks, shown on Admin -> System. */
	"setup.checks"?: SetupCheck[];
	/** Reactions to account events. */
	"account.events"?: AccountEventEntry[];
	/** Recurring tasks of an app. */
	"app.jobs"?: AppJobEntry[];
	/** WebDAV areas: Calendar answers for `calendars`, Contacts for `addressbooks`. `load` returns the area adapter (src/lib/dav/area.ts). */
	"dav.areas"?: DavAreaEntry[];
	/** Stored things outside the tables that go with the app's data. */
	"data.cleanup"?: DataCleanupEntry[];
	/** Tools for the Assistant and MCP, loaded when first asked for. */
	tools?: () => Promise<ToolEntry[]>;
	/** Services offered to other apps. */
	services?: ServiceMap;
	/** The number on the app's icon on the launcher: what is waiting for this account. */
	"app.badge"?: AppBadge;
	/** Kinds of activity an administrator can switch on. Recorded with `recordActivity`, shown on Admin -> Activity. */
	activities?: ActivityTypeEntry[];
};

/** One kind of activity. `type` is dotted and lower case (`drive.link_created`); each one is off until switched on. */
export type ActivityTypeEntry = {
	type: string;
	/** A plain string or a core translation key. */
	label: string;
	description?: string;
};

export type RegisterName = keyof PluginRegisters;

/**
 * A database library. The five libraries and their executors that ship with Mailflare need only `load`. A connector
 * plugin for another library also gives `open`, which turns what `load` returned into a `SqlExecutor`: the one thing a
 * driver provides (run a statement with parameters, return rows). The executor's `dialect` must be the dialect the
 * address says (`postgres://` PostgreSQL, `mysql://` MySQL, `libsql://` or `file:` SQLite) or `MAILFLARE_DB_DIALECT`.
 */
export type DatabaseDriverConnector = {
	driver: string;
	load: () => Promise<unknown>;
	open?: (options: DatabaseOpenOptions, library: unknown) => SqlExecutor | Promise<SqlExecutor>;
};

export type { DatabaseOpenOptions, SqlExecutor, SqlQueryResult, SqlRowMode } from "../../db/drivers/types";
