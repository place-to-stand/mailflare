/*
 * The contract between Mailflare and a platform connector: the part of the Cloudflare platform that used to be
 * built into core (object storage in R2, the D1 database). Connectors see only what core hands them and never
 * import core code.
 */

/** Object storage behind `env.BUCKET`, the R2 API. */
export type StorageConnector = {
	type: "storage";
	/** `r2` for the Workers binding. */
	id: string;
	name: string;
	/** The bucket this connector serves, from the Worker's own bindings or variables; null when it is not set up. */
	open(env: Readonly<Record<string, unknown>>): R2Bucket | null;
	/**
	 * For a storage connector plugin: whether its variables are set, so Mailflare uses it without being told. Without
	 * it, the connector is used only when `COWORKINC_STORAGE` names its id. When `COWORKINC_STORAGE` is unset, the S3-compatible plugin (`B2_*`, `S3_*`) wins over other plugins; when it names a storage, that one is used and nothing else.
	 */
	configured?(env: Readonly<Record<string, unknown>>): boolean;
	/** What is half set up, in plain words, for the storage status of Admin → System; null when nothing is wrong. */
	problem?(env: Readonly<Record<string, unknown>>): string | null;
	/** The bucket in use, for the storage status. Never credentials. */
	status?(env: Readonly<Record<string, unknown>>): { provider: string; bucket: string; endpoint: string } | null;
	/** A URL that lets a browser PUT exactly `size` bytes to `key`; without it, uploads go through Mailflare. */
	presignPut?(env: Readonly<Record<string, unknown>>, key: string, size: number, expiresSeconds: number): Promise<string>;
};

/** The D1 database behind `env.DB`, also the shape the self-hosted SQLite file imitates. */
export type D1Connector = {
	type: "d1";
	name: string;
	/** The drizzle instance for a D1 (or D1-shaped) database, typed as SQLite whichever dialect is in use. */
	createDrizzle(database: D1Database, schema: Record<string, unknown>): unknown;
	/**
	 * A read session for this request, anchored at the client's bookmark, or null when the request must read the
	 * primary (single-use secrets, sign-in, setup) or the database cannot open sessions.
	 */
	openReadSession(database: D1Database, request: Request): D1DatabaseSession | null;
	/** Stores the session's newest bookmark on the response so the client reads its own writes next time. */
	withBookmarkCookie(request: Request, response: Response, session: D1DatabaseSession | null | undefined): Response;
};

export type PlatformConnector = StorageConnector | D1Connector;
