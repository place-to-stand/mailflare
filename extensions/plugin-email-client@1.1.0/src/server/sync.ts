/** One account's round trip with its server, and who is due for one. */
import { and, asc, desc, eq, inArray, isNull, lt, or } from "drizzle-orm";
import { getDb } from "@mailflare/plugin-sdk/host/db";
import { emailClientAccounts as accounts, emailClientFolders, emailClientMessages as map, messages } from "@mailflare/plugin-sdk/host/db/schema";
import { isMissingTableError } from "@mailflare/plugin-sdk/host/lib/database-errors";
import { loadBodies, PREFETCH } from "./bodies";
import { openAccount, type Account } from "./connect";
import { listFolders } from "./folders";
import { quote, type Imap } from "./imap";
import { PAGE, pullChanges, pullNew, type PullState } from "./pull";
import { pushChanges } from "./push";
import { fetchHeaders, saveFolders, storeMessage, type FolderRow } from "./store";

const LOCK_MS = 3 * 60_000;
/** While someone has the inbox open. */
const OPEN_GAP_MS = 30_000;
const AWAY_MS = 3 * 86_400_000;
const AWAY_MINUTES = 60;
const PER_RUN = 10;
/** Older mail is copied quietly until a folder holds this many; anything before that is found by searching. */
const COPY_LIMIT = 1000;
const UNREAD_LIMIT = 500;
const UNREAD_PAGE = 100;
/** Full text fetched per search, so matches on the text show up too. */
const SEARCH_BODIES = 20;

/** Runs `work` with a session while no one else works on this account. Null when it is busy. */
async function withAccount<T>(env: CloudflareEnv, account: Account, work: (session: Imap) => Promise<T>): Promise<T | null> {
	const db = getDb(env);
	const now = new Date();
	const claimed = await db.update(accounts).set({ lockedUntil: new Date(now.getTime() + LOCK_MS) })
		.where(and(eq(accounts.id, account.id), or(isNull(accounts.lockedUntil), lt(accounts.lockedUntil, now))))
		.returning({ id: accounts.id });
	if (!claimed.length) return null;
	try {
		const session = await openAccount(env, account);
		try {
			const result = await work(session);
			await db.update(accounts).set({ lastError: null }).where(eq(accounts.id, account.id));
			return result;
		} finally {
			await session.close();
		}
	} catch (error) {
		await db.update(accounts).set({ lastError: (error instanceof Error ? error.message : "Sync failed").slice(0, 300) }).where(eq(accounts.id, account.id));
		throw error;
	} finally {
		await db.update(accounts).set({ lockedUntil: null }).where(eq(accounts.id, account.id));
	}
}

async function prefetch(env: CloudflareEnv, account: Account, session: Imap): Promise<void> {
	const newest = await getDb(env)
		.select({ messageId: map.messageId, folderPath: map.folderPath, uid: map.uid, bodyLoaded: map.bodyLoaded })
		.from(messages)
		.innerJoin(map, eq(map.messageId, messages.id))
		.where(and(eq(messages.mailboxId, account.mailboxId), eq(messages.status, "received"), isNull(messages.folderId)))
		.orderBy(desc(messages.createdAt))
		.limit(PREFETCH);
	// A few per run keeps each run short.
	await loadBodies(env, session, newest.filter((row) => !row.bodyLoaded).slice(0, 5));
}

const mappedUids = async (env: CloudflareEnv, account: Account, path: string) =>
	new Set((await getDb(env).select({ uid: map.uid }).from(map).where(and(eq(map.accountId, account.id), eq(map.folderPath, path)))).map((row) => row.uid));

/** One step of the background copy: missing unread inbox mail, and a page of older mail in each folder. */
async function catchUp(env: CloudflareEnv, account: Account, session: Imap, rows: FolderRow[]): Promise<number> {
	let added = 0;
	for (const folder of rows) {
		if (!folder.started) continue;
		const have = await mappedUids(env, account, folder.path);
		const older = folder.oldestUid > 1 && have.size < COPY_LIMIT;
		if (!older && folder.role !== "inbox") continue;
		const { uidValidity } = await session.select(folder.path);
		if (folder.role === "inbox") {
			const unread = (await session.search("UNSEEN")).slice(-UNREAD_LIMIT).filter((uid) => !have.has(uid)).slice(-UNREAD_PAGE);
			added += await fetchInto(env, account, session, folder, uidValidity, unread);
		}
		if (older) {
			const uids = (await session.search(`UID 1:${folder.oldestUid - 1}`)).filter((uid) => uid < folder.oldestUid).slice(-PAGE);
			added += await fetchInto(env, account, session, folder, uidValidity, uids);
			folder.oldestUid = uids[0] ?? 1;
			await getDb(env).update(emailClientFolders).set({ oldestUid: folder.oldestUid }).where(eq(emailClientFolders.id, folder.id));
		}
	}
	return added;
}

/** Whether some folder still has older mail to copy. */
async function isBehind(env: CloudflareEnv, account: Account): Promise<boolean> {
	const rows = await getDb(env).select().from(emailClientFolders).where(eq(emailClientFolders.accountId, account.id));
	for (const folder of rows) {
		if (folder.started && folder.oldestUid > 1 && (await mappedUids(env, account, folder.path)).size < COPY_LIMIT) return true;
	}
	return false;
}

/** Sends local changes, then fetches. True when something here changed. */
export async function syncAccount(env: CloudflareEnv, account: Account, options: { catchUp?: boolean } = {}): Promise<boolean> {
	const changed = await withAccount(env, account, async (session) => {
		const remote = await listFolders(session);
		const rows = await saveFolders(env, account, remote);
		await pushChanges(env, account, session, rows, remote);
		// The standard folders from the start; the user's own ones one more per run.
		let firstVisits = 1;
		const due = rows.filter((row) => row.started || row.role !== "custom" || firstVisits-- > 0);
		const state: PullState = { elsewhere: new Map(), changed: false };
		for (const folder of due) await pullNew(env, account, session, folder, state);
		for (const folder of due) await pullChanges(env, account, session, folder, remote, state);
		if (options.catchUp && (await catchUp(env, account, session, rows)) > 0) state.changed = true;
		await prefetch(env, account, session);
		await getDb(env).update(accounts).set({ lastSyncedAt: new Date() }).where(eq(accounts.id, account.id));
		return state.changed;
	});
	return changed ?? false;
}

/** An open inbox: sync what was not synced a moment ago; `push` also sends changes just made. */
export async function refreshUser(env: CloudflareEnv, userId: string, push: boolean): Promise<{ changed: boolean; mailboxIds: string[] }> {
	const db = getDb(env);
	const own = await db.select().from(accounts).where(eq(accounts.userId, userId));
	if (!own.length) return { changed: false, mailboxIds: [] };
	await db.update(accounts).set({ lastViewedAt: new Date() }).where(eq(accounts.userId, userId));
	let changed = false;
	for (const account of own) {
		if (!push && account.lastSyncedAt && Date.now() - account.lastSyncedAt.getTime() < OPEN_GAP_MS) continue;
		try {
			changed = (await syncAccount(env, account)) || changed;
		} catch (error) {
			// Saved mail still shows; the accounts page shows why the refresh failed.
			console.error(`Mail account ${account.id} could not sync`, error);
		}
	}
	return { changed, mailboxIds: own.map((account) => account.mailboxId) };
}

export function isDue(account: Pick<Account, "lastSyncedAt" | "lastViewedAt" | "intervalMinutes">, now: Date): boolean {
	if (!account.lastSyncedAt) return true;
	const away = !account.lastViewedAt || now.getTime() - account.lastViewedAt.getTime() > AWAY_MS;
	const minutes = away ? Math.max(account.intervalMinutes, AWAY_MINUTES) : account.intervalMinutes;
	// A little early, so a five-minute account is not skipped by a timer that fires a second before.
	return now.getTime() - account.lastSyncedAt.getTime() >= minutes * 60_000 - 30_000;
}

export async function syncDueAccounts(env: CloudflareEnv, now: Date): Promise<void> {
	let all: Account[];
	try {
		all = await getDb(env).select().from(accounts).orderBy(asc(accounts.lastSyncedAt));
	} catch (error) {
		if (isMissingTableError(error)) return;
		throw error;
	}
	// Accounts still copying older mail are visited every run, whatever their interval.
	const work: Account[] = [];
	for (const account of all) {
		if (work.length >= PER_RUN) break;
		if (isDue(account, now) || (await isBehind(env, account))) work.push(account);
	}
	for (const account of work) {
		await syncAccount(env, account, { catchUp: true }).catch((error) => console.error(`Mail account ${account.id} could not sync`, error));
	}
}

async function fetchInto(env: CloudflareEnv, account: Account, session: Imap, folder: FolderRow, uidValidity: number, uids: number[]): Promise<number> {
	let added = 0;
	for (const item of await fetchHeaders(session, uids)) {
		if ((await storeMessage(env, account, folder, uidValidity, item)).kind === "new") added += 1;
	}
	return added;
}

/** Asks the server itself, so mail that was never copied here can be found. Matches are saved like any other mail. */
export async function searchServer(env: CloudflareEnv, account: Account, query: string): Promise<number> {
	const ascii = /^[\x20-\x7e]*$/.test(query);
	const added = await withAccount(env, account, async (session) => {
		const rows = await getDb(env).select().from(emailClientFolders).where(eq(emailClientFolders.accountId, account.id));
		let total = 0;
		let bodies = SEARCH_BODIES;
		for (const folder of rows) {
			if (!folder.started) continue;
			const { uidValidity } = await session.select(folder.path);
			const uids = ascii ? await session.search(`TEXT ${quote(query)}`) : await session.search("CHARSET UTF-8 TEXT", new TextEncoder().encode(query));
			const found = uids.slice(-SEARCH_BODIES);
			total += await fetchInto(env, account, session, folder, uidValidity, found);
			if (found.length && bodies > 0) {
				const pending = (await getDb(env).select({ messageId: map.messageId, folderPath: map.folderPath, uid: map.uid }).from(map)
					.where(and(eq(map.accountId, account.id), eq(map.folderPath, folder.path), inArray(map.uid, found), eq(map.bodyLoaded, false)))).slice(0, bodies);
				bodies -= pending.length;
				total += pending.length;
				await loadBodies(env, session, pending);
			}
		}
		return total;
	});
	return added ?? 0;
}
