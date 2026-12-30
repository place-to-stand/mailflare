/** Pure rules for choosing which plugins a build includes (implementations/PLUGINS.md §4 and §10). */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { createdMigrationTables, MIGRATION_FOLDERS } from "./plugin-migration-files.mjs";

export const PRESETS = ["minimal", "full", "legacy"];

function parseVersion(version) {
	const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version);
	if (!match) throw new Error(`Invalid version "${version}"`);
	return match.slice(1).map(Number);
}

function compare(a, b) {
	const left = parseVersion(a);
	const right = parseVersion(b);
	for (let i = 0; i < 3; i += 1) if (left[i] !== right[i]) return left[i] - right[i];
	return 0;
}

/** `^1.2.3` is ">=1.2.3 <2.0.0", `^0.6.0` is ">=0.6.0 <0.7.0", `~1.2.3` is ">=1.2.3 <1.3.0". */
function expandRange(part) {
	const match = /^([\^~])(\d+)\.(\d+)\.(\d+)$/.exec(part);
	if (!match) return [part];
	const [, sign, major, minor, patch] = match;
	const floor = `>=${major}.${minor}.${patch}`;
	const [x, y, z] = [Number(major), Number(minor), Number(patch)];
	if (sign === "~") return [floor, `<${x}.${y + 1}.0`];
	if (x > 0) return [floor, `<${x + 1}.0.0`];
	return [floor, y > 0 ? `<0.${y + 1}.0` : `<0.0.${z + 1}`];
}

/** Space-separated comparators, all of which must hold: ">=0.5.0 <1.0.0", "^1.2.0", "~1.2.0". A missing range is compatible. */
export function satisfies(version, range) {
	if (!range || range === "*") return true;
	return range.trim().split(/\s+/).flatMap(expandRange).every((part) => {
		const match = /^(>=|<=|>|<|=)?(\d+\.\d+\.\d+)$/.exec(part);
		if (!match) throw new Error(`Unsupported version range "${range}"`);
		const [, operator = "=", wanted] = match;
		const result = compare(version, wanted);
		return { ">=": result >= 0, "<=": result <= 0, ">": result > 0, "<": result < 0, "=": result === 0 }[operator];
	});
}

const stringList = (value, what) => {
	if (value === undefined) return [];
	if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) throw new Error(`${what} must be a list of plugin ids`);
	return value;
};

/** The GitHub account that holds the plugins `mailflare.config.json` names without an owner. */
export const PLUGIN_ORGANIZATION = "coworkinc";

/** Official plugins live in `plugin-<id>` of the main organization; others name theirs `coworkinc-<id>` by convention. */
export const OFFICIAL_REPOSITORY_PREFIX = "plugin-";
export const COMMUNITY_REPOSITORY_PREFIX = "coworkinc-";

/**
 * The starter set: what an installation with no plugin list builds, and the version used for a name listed without
 * one (the first shape of the file). An installation with a list downloads only the plugins that list names (plus what
 * `requiredDownloads` says its environment cannot do without). Change a version here with each plugin release this
 * Mailflare should ship.
 */
export const DEFAULT_PLUGINS = Object.fromEntries([
	"db-d1", "db-libsql", "db-mysql", "db-neon", "db-pglite", "db-planetscale", "db-postgres", "db-postgres-js",
	"email-cloudflare", "email-imap", "email-resend", "email-ses", "email-smtp", "email-unified-inbox", "storage-r2",
	"calls-cloudflare", "calls-jitsi",
].map((id) => [id, "1.0.2"]).concat([["email-notes", "1.0.0"], ["app-calls", "1.0.2"], ["app-launcher", "1.0.2"], ["app-booking", "1.1.0"], ["app-calendar", "1.1.1"], ["app-contacts", "1.1.0"], ["app-drive", "1.1.0"], ["app-email", "1.1.1"], ["email-client", "1.1.0"], ["email-tracking", "1.1.0"], ["storage-s3", "0.1.0"], ["email-spamml", "0.2.1"], ["email-spamlite", "0.1.0"]]));

/**
 * The config of an installation that has no `mailflare.config.json` of its own. A file, when there is one, replaces it
 * whole. Writers that create the file start from this, so `entry` and the listed plugins are kept.
 */
export const DEFAULT_CONFIG = {
	entry: "app-launcher",
	plugins: {
		"email-client": "1.1.0",
		"app-launcher": "1.0.2",
		"app-booking": "1.1.0",
		"app-calendar": "1.1.1",
		"app-calls": "1.0.2",
		"app-contacts": "1.1.0",
		"app-drive": "1.1.0",
		"app-email": "1.1.1",
		"calls-cloudflare": "1.0.2",
		"db-d1": "1.0.2",
		"db-libsql": "1.0.2",
		"db-mysql": "1.0.2",
		"db-neon": "1.0.2",
		"db-pglite": "1.0.2",
		"db-planetscale": "1.0.2",
		"db-postgres": "1.0.2",
		"db-postgres-js": "1.0.2",
		"email-cloudflare": "1.0.2",
		"email-notes": "1.0.0",
		"email-spamml": "0.2.1",
		"email-unified-inbox": "1.0.2",
		"email-resend": "1.0.2",
		"email-ses": "1.0.2",
		"storage-r2": "1.0.2",
		"email-tracking": "1.1.0",
	},
};
export const DEFAULT_CONFIG_TEXT = `${JSON.stringify(DEFAULT_CONFIG, null, "\t")}\n`;

/**
 * Plugins that changed their id before plugins carried `mailflare.oldNames`: a list written then still names the old
 * one. New renames are declared by the plugin itself (`oldNames`), never added here. Same as `RENAMED_PLUGINS` in src/lib/plugins/list-utils.ts.
 */
export const RENAMED_PLUGINS = { tracking: "email-tracking" };

const PLUGIN_KEY = /^(?:([\w.-]+)\/)?([a-z0-9][a-z0-9-]*)$/;
const EXACT_VERSION = /^\d+\.\d+\.\d+(?:-[\w.]+)?$/;

/**
 * One entry of `plugins`: `"<id>": "<version>"` is the repository `plugin-<id>` of the main organization,
 * `"<owner>/<name>": "<version>"` is the repository `<name>` of that GitHub account, whose plugin id is `<name>`
 * without the conventional `coworkinc-`.
 */
export function listEntry(key, version, organization = PLUGIN_ORGANIZATION) {
	const match = PLUGIN_KEY.exec(key);
	if (!match) throw new Error(`plugins: "${key}" is not a plugin name (use name or owner/name)`);
	if (typeof version !== "string" || !EXACT_VERSION.test(version)) throw new Error(`plugins.${key} must be one exact version such as 1.2.3`);
	const [, owner = null, name] = match;
	const prefix = !owner || owner === organization ? OFFICIAL_REPOSITORY_PREFIX : COMMUNITY_REPOSITORY_PREFIX;
	const id = owner && name.startsWith(prefix) ? name.slice(prefix.length) : name;
	return { key, id, owner, repo: owner ? key : officialRepository(name, organization), version };
}

export const officialRepository = (id, organization = PLUGIN_ORGANIZATION) => `${organization}/${OFFICIAL_REPOSITORY_PREFIX}${id}`;

/**
 * `mailflare.config.json`: `{ "plugins": { "<name>": "1.2.3" } }`, each plugin at one exact version (empty or
 * missing: the plugins of `DEFAULT_PLUGINS`). Returns the plugin ids (`plugins`) and the entries.
 * The first shape, a list of ids without versions, is still read: each plugin at its default version.
 */
export function parseListFile(text, organization = PLUGIN_ORGANIZATION) {
	const data = JSON.parse(text);
	if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("The config file must be a JSON object");
	const value = data.plugins;
	let entries;
	if (value === undefined) entries = [];
	else if (Array.isArray(value)) entries = stringList(value, "plugins").map((old) => RENAMED_PLUGINS[old] ?? old).map((id) => ({ key: id, id, owner: null, repo: null, version: null }));
	else if (value && typeof value === "object") entries = Object.entries(value).map(([key, version]) => {
		const renamed = RENAMED_PLUGINS[key];
		// The old version was released under the old id only, so a renamed plugin takes its default version.
		return renamed ? listEntry(renamed, DEFAULT_PLUGINS[renamed], organization) : listEntry(key, version, organization);
	});
	else throw new Error("plugins must map each plugin to its version, for example { \"app-email\": \"1.0.0\" }");
	const seen = new Set();
	for (const entry of entries) {
		if (seen.has(entry.id)) throw new Error(`plugins names ${entry.id} twice`);
		seen.add(entry.id);
	}
	// `entry`: the app an account opens first. A wrong type is ignored here and reported by the resolver.
	const entry = typeof data.entry === "string" ? { entry: data.entry } : {};
	// Features switched off: no default is added for them.
	const off = Object.entries(data.features ?? {}).filter(([, on]) => on === false).map(([feature]) => feature);
	if (off.length) entry.disabled = off;
	return { plugins: entries.map((entry) => entry.id), entries, ...entry };
}

/** Development folders (`checkouts`: id to version and folder name) that differ from what the list names, as readable problems. */
export function checkoutMismatches(entries, checkouts) {
	return entries.flatMap((entry) => {
		const checkout = checkouts.get(entry.id);
		if (!checkout) return [];
		if (entry.owner) return [`mailflare.config.json takes ${entry.id} from ${entry.repo}, but extensions/${checkout.name} is your own checkout; list it as "${entry.id}"`];
		if (entry.version && checkout.version !== entry.version) return [`mailflare.config.json asks for ${entry.id} ${entry.version}, but your checkout in extensions/${checkout.name} is ${checkout.version}`];
		return [];
	});
}

/** One line for each development folder older than the newest version any of `lists` names. */
export function outdatedCheckouts(checkouts, lists) {
	return [...checkouts].flatMap(([id, { version, name }]) => {
		const newest = lists.flat().filter((entry) => entry.id === id && entry.version).map((entry) => entry.version).sort(compare).at(-1);
		return newest && compare(version, newest) < 0 ? [`extensions/${name} is ${version}, but ${newest} is out; run "npm run plugins:update"`] : [];
	});
}

/**
 * Which plugins the build downloads: the ones the list names (each at its listed version), the whole starter set, and
 * `required` ids the environment cannot do without. The list decides what is BUILT, not what is downloaded: the
 * catalog must keep knowing the starter plugins so that their tables stay known to backups and "Remove data" after
 * they are taken out of the list. A plugin that is your own checkout in `extensions/` (`local`, a map by id) is
 * not downloaded: the checkout is used, whatever version the list names.
 */
export function pluginDownloads(entries, local, defaults = DEFAULT_PLUGINS, organization = PLUGIN_ORGANIZATION, required = []) {
	const downloads = {};
	const named = new Set(entries.map((entry) => entry.id));
	const starter = Object.entries(defaults).filter(([id]) => !named.has(id)).map(([id, version]) => listEntry(id, version, organization));
	const extra = required.filter((id) => !named.has(id) && !(id in defaults) && defaults[id]).map((id) => listEntry(id, defaults[id], organization));
	const listed = [...entries, ...starter, ...extra];
	for (const entry of listed) {
		if (local.has(entry.id)) continue;
		const version = entry.version ?? defaults[entry.id];
		if (version) downloads[entry.id] = { repo: entry.repo ?? officialRepository(entry.id, organization), version };
	}
	return downloads;
}

/**
 * Built into every installation whatever its list says: S3 and Backblaze storage used to be part of Mailflare, their
 * variables are usually set only at run time, and a build without them would silently store mail in R2.
 */
export const ALWAYS_BUILT = ["storage-s3"];

/**
 * Plugin ids the build environment needs besides the list, found without loading any code: `db-d1` unless a database
 * is named by `DATABASE_URL` / `DATABASE_DRIVER`, and the storage `storageRequired` names. A connector for a named
 * database is not guessed: `requiredPluginProblems` stops the build with its name when it is missing.
 */
export function requiredDownloads(env) {
	const external = !!(env.DATABASE_URL?.trim() || env.DATABASE_DRIVER?.trim());
	return [...(external ? [] : ["db-d1"]), ...ALWAYS_BUILT, ...[storageRequired(env)].filter(Boolean)];
}

/** What a build needs that its catalog lacks, as readable problems (empty when nothing is missing). `needed` are plugin ids. */
export function requiredPluginProblems(catalog, needed, drivers = []) {
	const have = new Set(catalog.map((plugin) => plugin.id));
	return [
		...needed.filter((id) => !have.has(id)).map((id) => `This build needs the plugin "${id}"; add it to "plugins" in mailflare.config.json`),
		...drivers.filter((driver) => !catalog.some((plugin) => plugin.driver === driver)).map((driver) => `DATABASE_DRIVER "${driver}" needs a database connector plugin that provides it (for example db-postgres); add it to "plugins" in mailflare.config.json`),
	];
}

/** Old name to current id, over a catalog (`oldNames` in each plugin's manifest). */
export function oldNameMap(catalog) {
	const map = new Map();
	for (const plugin of catalog) for (const name of plugin.oldNames ?? []) {
		if (catalog.some((other) => other.id === name)) throw new Error(`Plugin ${plugin.id} lists "${name}" as an old name, but "${name}" is a plugin of its own`);
		if (map.has(name) && map.get(name) !== plugin.id) throw new Error(`Plugins ${map.get(name)} and ${plugin.id} both claim the old name "${name}"`);
		map.set(name, plugin.id);
	}
	return map;
}

/** The catalog with every `requires` / `uses` that names an old id naming the current one, so a dependent plugin need not release at once. */
export function renameDependencies(catalog) {
	const renamed = oldNameMap(catalog);
	if (!renamed.size) return catalog;
	const rewrite = (value, what) => Object.fromEntries(Object.entries(dependencyMap(value, what)).map(([id, range]) => [renamed.get(id) ?? id, range]));
	return catalog.map((plugin) => ({ ...plugin, requires: rewrite(plugin.requires, `${plugin.id} requires`), uses: rewrite(plugin.uses, `${plugin.id} uses`) }));
}

/** Downloads as `{ "<id>": { "repo": "owner/name", "version": "1.2.3" } }`, checked before anything is cloned. */
export function parsePinnedPlugins(value) {
	if (value === undefined) return {};
	if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("downloads must map a plugin id to its repository and version");
	const result = {};
	for (const [id, pin] of Object.entries(value)) {
		if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error(`"${id}" is not a plugin id`);
		if (!pin || typeof pin !== "object" || typeof pin.repo !== "string" || typeof pin.version !== "string") throw new Error(`${id} needs a repository and a version`);
		if (!/^[\w.-]+\/[\w.-]+$/.test(pin.repo)) throw new Error(`${id}: the repository must be owner/repository`);
		if (!EXACT_VERSION.test(pin.version)) throw new Error(`${id} must be one exact version such as 1.2.3`);
		result[id] = { repo: pin.repo, version: pin.version };
	}
	return result;
}

/**
 * `requires` and `uses` in a manifest: a list of ids (the first shape) or a map from id to version range.
 * Returns a map; a plain id has no range, which counts as compatible.
 */
export function dependencyMap(value, what = "dependencies") {
	if (value === undefined || value === null) return {};
	if (Array.isArray(value)) {
		if (value.some((item) => typeof item !== "string")) throw new Error(`${what} must be a list of plugin ids`);
		return Object.fromEntries(value.map((id) => [id, "*"]));
	}
	if (typeof value !== "object" || Object.values(value).some((range) => typeof range !== "string")) throw new Error(`${what} must be a list of ids or a map from id to version range`);
	return { ...value };
}

/** Paths and routes that belong to the system; no app may claim them. */
export const RESERVED_ROUTES = ["auth", "admin", "plugins", "setup", "devices", "api-keys", "mobile", "internal", "queues", "domains", "accounts", "settings"];

const pathSegments = (path) => path.split("/").filter(Boolean);
const isDynamic = (segment) => segment.startsWith("[");
const sameSegment = (a, b) => a === b || isDynamic(a) || isDynamic(b);
/** Whether `inner` is `outer` or inside it, segment by segment. */
const isInside = (outer, inner) => outer.length <= inner.length && outer.every((segment, index) => sameSegment(segment, inner[index]));

const pagesOf = (plugin) => [plugin.app.href, ...(plugin.app.pages ?? [])];

/**
 * What stops two apps living side by side: the same page or route, a page inside another app's page, or a page whose
 * first word is the first word of the other app's API routes (so /jmap cannot be a page while Email serves /jmap).
 * An empty list means they fit.
 */
export function appPairProblems(a, b) {
	const problems = [];
	for (const pa of pagesOf(a)) {
		for (const pb of pagesOf(b)) {
			if (pa === pb) problems.push(`Apps ${a.id} and ${b.id} both claim the page "${pa}"`);
			else if (isInside(pathSegments(pa), pathSegments(pb))) problems.push(`App ${b.id} claims the page "${pb}", which lies inside the page "${pa}" of app ${a.id}`);
			else if (isInside(pathSegments(pb), pathSegments(pa))) problems.push(`App ${a.id} claims the page "${pa}", which lies inside the page "${pb}" of app ${b.id}`);
		}
	}
	for (const ra of a.app.routes ?? []) {
		for (const rb of b.app.routes ?? []) if (ra === rb) problems.push(`Apps ${a.id} and ${b.id} both claim the route "${ra}"`);
	}
	const crossed = (pageApp, routeApp) => {
		for (const page of pagesOf(pageApp)) {
			const word = pathSegments(page)[0];
			for (const route of routeApp.app.routes ?? []) if (word && pathSegments(route)[0] === word) problems.push(`App ${pageApp.id} claims the page "${page}", but app ${routeApp.id} already uses "${word}" for its API routes`);
		}
	};
	crossed(a, b);
	crossed(b, a);
	return [...new Set(problems)];
}

/**
 * Every app names its entry address, a name (or a translation key) and the pages and routes it owns. Two apps never
 * claim the same route or page, no page lies inside a page of another app (`app.pages` are address prefixes and the
 * app owns everything below them), and no app's page has the name of another app's API routes.
 */
export function validateApps(catalog) {
	const apps = catalog.filter((plugin) => plugin.kind === "app" && plugin.app);
	for (const plugin of apps) {
		const { app, id } = plugin;
		if (typeof app.href !== "string" || !app.href.startsWith("/")) throw new Error(`App ${id}: href must be an address starting with "/"`);
		if (app.labelKey !== undefined && typeof app.labelKey !== "string") throw new Error(`App ${id}: labelKey must be a translation key`);
		if (app.labelKey === undefined && (typeof plugin.name !== "string" || !plugin.name.trim())) throw new Error(`App ${id}: it needs a name (the "name" of its mailflare block) or a labelKey`);
		if (app.order !== undefined && typeof app.order !== "number") throw new Error(`App ${id}: order must be a number`);
		if (app.icon !== undefined && typeof app.icon !== "string") throw new Error(`App ${id}: icon must be a file in its package or an https address`);
		for (const page of app.pages ?? []) if (!page.startsWith("/")) throw new Error(`App ${id}: page "${page}" must start with "/"`);
		for (const route of app.routes ?? []) if (RESERVED_ROUTES.includes(route.split("/")[0])) throw new Error(`App ${id} claims the system route "${route}"`);
		checkAppSettings(plugin);
	}
	for (const [index, a] of apps.entries()) {
		for (const b of apps.slice(index + 1)) {
			const [problem] = appPairProblems(a, b);
			if (problem) throw new Error(problem);
		}
	}
}

const SETTING_PERMISSIONS = ["primary", "domains", "users", "mailboxes", "none"];

/** `mailflare.app.settings`: the admin and user screens an app registers. */
function checkAppSettings({ app, id }) {
	if (app.settings === undefined) return;
	if (!Array.isArray(app.settings)) throw new Error(`App ${id}: settings must be a list`);
	const seen = new Set();
	for (const entry of app.settings) {
		const { scope, page, label, permission, address } = entry ?? {};
		if (scope !== "admin" && scope !== "user") throw new Error(`App ${id}: a setting needs the scope "admin" or "user"`);
		if (typeof page !== "string" || !page || typeof label !== "string" || !label) throw new Error(`App ${id}: a setting needs a page and a label`);
		if (permission !== undefined && !SETTING_PERMISSIONS.includes(permission)) throw new Error(`App ${id}: setting "${page}" has an unknown permission "${permission}"`);
		const prefix = scope === "admin" ? "admin/" : "settings/";
		if (address === undefined && !page.startsWith(prefix)) throw new Error(`App ${id}: setting page "${page}" must start with "${prefix}"`);
		if (address !== undefined && !(typeof address === "string" && (scope === "admin" ? /^\/[a-z0-9/-]+$/ : /^[a-z0-9-]+$/).test(address))) throw new Error(`App ${id}: setting "${page}" has a malformed address`);
		const key = `${scope} ${address ?? page}`;
		if (seen.has(key)) throw new Error(`App ${id} registers "${key}" twice`);
		seen.add(key);
	}
}

/**
 * A setting may name an address only when core serves that screen for this very app (the page file names it), so an app
 * cannot put itself on an address of core's or of another app.
 */
export function validateSettingAddresses(catalog, root) {
	for (const { id, app, oldNames = [] } of catalog.filter((candidate) => candidate.kind === "app" && candidate.app)) {
		for (const { scope, address } of app.settings ?? []) {
			if (address === undefined) continue;
			const segments = address.split("/").filter(Boolean);
			const files = [join(root, "src", "app", "(admin)", ...segments, "page.tsx"), ...(scope === "user" ? [join(root, "src", "app", "(settings)", "settings", ...segments, "page.tsx")] : [])];
			const names = [id, ...oldNames].map((name) => `app="${name}"`);
			if (!files.some((file) => existsSync(file) && names.some((name) => readFileSync(file, "utf8").includes(name)))) throw new Error(`App ${id}: Mailflare has no screen at "${address}" for it; leave "address" out to get a general one`);
		}
	}
}

/** Files of `src/app` that hand an address over to an app: the thin entries of the official apps and the general entries every app can use. */
const APP_ENTRY = /<AppPage\s+app="|appRoute\("|<AppCatchAll|dispatchAppRoute\(/;
const METADATA_FILES = new Map([["manifest", "manifest.webmanifest"], ["robots", "robots.txt"], ["sitemap", "sitemap.xml"]]);

/**
 * What Mailflare itself serves: the pages and API routes in `src/app` that are not a thin entry of an app, and the
 * files in `public`. Each is `{ segments, catchAll, file }`; `catchAll` means it answers everything below its address.
 * `pages` is by browser address (API routes included, under "api"), `api` is by address below /api.
 */
export function scanCorePaths(root) {
	const pages = [];
	const api = [];
	const base = join(root, "src", "app");
	const walk = (directory, segments) => {
		for (const name of readdirSync(directory).sort()) {
			const path = join(directory, name);
			if (statSync(path).isDirectory()) {
				if (name.startsWith("_") || name.startsWith("@")) continue;
				walk(path, /^\(.*\)$/.test(name) ? segments : [...segments, name]);
				continue;
			}
			const stem = name.replace(/\.[a-z]+$/, "");
			const metadata = segments.length === 0 && METADATA_FILES.get(stem);
			if (!(stem === "page" || stem === "route" || metadata) || !/\.[cm]?[jt]sx?$/.test(name)) continue;
			const source = readFileSync(path, "utf8");
			if (APP_ENTRY.test(source)) continue;
			// Code of Mailflare that belongs to one app (its handler names it when it checks the app) may lie inside that app's own folders.
			const owner = /(?:appGate|isAppBuilt|isAppAvailable)\((?:[a-z]\w*, )?"([a-z0-9-]+)"/.exec(source)?.[1];
			const own = metadata ? [metadata] : segments;
			const cut = own.findIndex((segment) => /^\[\[?\.\.\./.test(segment));
			const entry = { segments: cut === -1 ? own : own.slice(0, cut), catchAll: cut !== -1, file: relative(root, path), ...(owner ? { owner } : {}) };
			pages.push(entry);
			if (own[0] === "api" && stem === "route") api.push({ ...entry, segments: entry.segments.slice(1) });
		}
	};
	if (existsSync(base)) walk(base, []);
	const publicDirectory = join(root, "public");
	if (existsSync(publicDirectory)) for (const name of readdirSync(publicDirectory)) pages.push({ segments: [name], catchAll: true, file: `public/${name}` });
	return { pages, api };
}

/**
 * A claimed address clashes with a core entry that lies inside it, or with a core catch-all that already answers it.
 * For pages (`topLevel`) the first part of the address is Mailflare's too once it serves anything there (/settings/x, /admin/x).
 */
function clashesWith(claim, entries, id, topLevel = false, oldNames = []) {
	return entries.filter((entry) => entry.owner !== id && !oldNames.includes(entry.owner)).find((entry) => isInside(claim, entry.segments) || (entry.catchAll && isInside(entry.segments, claim)) || (topLevel && entry.segments.length > 0 && claim.length > 0 && sameSegment(entry.segments[0], claim[0])));
}

/** What an app's addresses run into in what Mailflare serves itself (`core` comes from `scanCorePaths`). Empty when nothing. */
export function coreAddressProblems(plugin, core) {
	const { app, id } = plugin;
	const problems = [];
	for (const page of pagesOf(plugin)) {
		const clash = clashesWith(pathSegments(page), core.pages, id, true, plugin.oldNames);
		if (clash) problems.push(`App ${id} claims the page "${page}", which Mailflare already serves (${clash.file}); pick another address`);
	}
	for (const route of app.routes ?? []) {
		const clash = clashesWith(pathSegments(route), core.api, id, false, plugin.oldNames);
		if (clash) problems.push(`App ${id} claims the route "${route}", which Mailflare already serves (${clash.file}); pick another path`);
	}
	return problems;
}

/**
 * Whether an app's addresses are free next to the apps already there and what Mailflare serves itself. First in, first
 * served: `others` are the apps in the build, and the one being added is told what is taken. Empty when it fits.
 */
export function appAddressProblems(candidate, others, core) {
	if (!candidate.app) return [];
	return [...coreAddressProblems(candidate, core), ...others.filter((other) => other.app && other.id !== candidate.id).flatMap((other) => appPairProblems(other, candidate))];
}

/**
 * The pages and routes of the apps in a build against what Mailflare serves itself, so an app cannot take over
 * the login, the settings or an API of the system. `core` comes from `scanCorePaths`.
 */
export function validateAppPaths(catalog, core) {
	for (const plugin of catalog.filter((candidate) => candidate.kind === "app" && candidate.app)) {
		const [problem] = coreAddressProblems(plugin, core);
		if (problem) throw new Error(problem);
	}
}

/** Names of the tables the schema file defines. */
export function schemaTableNames(source) {
	return [...source.matchAll(/(?:sqliteTable|table)\(\s*"([a-z0-9_]+)"/g)].map((match) => match[1]);
}

/**
 * Tables a plugin owns (`mailflare.tables`). Existing apps may claim tables from the core schema.
 * Otherwise the owning plugin supplies the creation migration for each dialect.
 */
export function validateOwnedTables(catalog, schemaTables, migrationFiles = new Map()) {
	const known = new Set(schemaTables);
	const owners = new Map();
	for (const plugin of catalog) {
		if (plugin.tables === undefined) continue;
		if (!Array.isArray(plugin.tables) || plugin.tables.some((table) => typeof table !== "string" || !/^[a-z_][a-z0-9_]*$/.test(table))) throw new Error(`Plugin ${plugin.id}: tables must be a list of lowercase SQL table names`);
		for (const file of plugin.files ?? []) if (!plugin.tables.includes(file.table) || typeof file.column !== "string") throw new Error(`Plugin ${plugin.id}: files must name a column of one of its own tables`);
		for (const table of plugin.tables) {
			if (known.has(table) && plugin.kind !== "app") throw new Error(`Plugin ${plugin.id} cannot claim core table "${table}"`);
			const clash = owners.get(table);
			if (clash && clash !== plugin.id) throw new Error(`Plugins ${clash} and ${plugin.id} both own the table "${table}"`);
			owners.set(table, plugin.id);
		}
	}
	for (const plugin of catalog) {
		const files = migrationFiles.get(plugin.id);
		for (const [dialect, folder] of Object.entries(MIGRATION_FOLDERS)) {
			const creates = createdMigrationTables(files?.[dialect] ?? []);
			for (const table of plugin.tables ?? []) {
				if (!known.has(table) && !creates.has(table)) throw new Error(`Plugin ${plugin.id} owns "${table}" but no migration in migrations/${folder} creates it`);
			}
			for (const table of creates) {
				if (owners.get(table) !== plugin.id && (!known.has(table) || plugin.kind !== "app")) throw new Error(`Plugin ${plugin.id} creates "${table}" in migrations/${folder} but does not own it`);
			}
		}
	}
	return owners;
}

/** Plugins ordered so each comes after the ones it requires or uses (those that are in the list). */
export function orderByDependencies(plugins) {
	const byId = new Map(plugins.map((plugin) => [plugin.id, plugin]));
	const done = new Set();
	const ordered = [];
	const visit = (plugin, path) => {
		if (done.has(plugin.id) || path.includes(plugin.id)) return;
		for (const needed of [...Object.keys(dependencyMap(plugin.requires)), ...Object.keys(dependencyMap(plugin.uses))]) if (byId.has(needed)) visit(byId.get(needed), [...path, plugin.id]);
		done.add(plugin.id);
		ordered.push(plugin);
	};
	for (const plugin of plugins) visit(plugin, []);
	return ordered;
}

/**
 * Structural rules of the catalog, independent of what a build selects (implementations/APP-PLUGINS.md):
 * an app never requires a plugin, hard dependencies have no cycle, and a dependency must exist.
 */
export function validateCatalog(catalog) {
	const byId = new Map(catalog.map((plugin) => [plugin.id, plugin]));
	for (const plugin of catalog) {
		for (const needed of Object.keys(dependencyMap(plugin.requires, `${plugin.id} requires`))) {
			const target = byId.get(needed);
			if (!target) throw new Error(`Plugin ${plugin.id} requires ${needed}, which is not a known plugin; add it to "plugins" in mailflare.config.json`);
			if (plugin.kind === "app" && target.kind !== "app") throw new Error(`App ${plugin.id} requires the plugin ${needed}; an app may only require other apps`);
		}
	}
	validateApps(catalog);
	const state = new Map();
	const visit = (id, path) => {
		if (state.get(id) === "done") return;
		if (state.get(id) === "open") throw new Error(`Plugins require each other in a cycle: ${[...path.slice(path.indexOf(id)), id].join(" -> ")}`);
		state.set(id, "open");
		for (const needed of Object.keys(dependencyMap(byId.get(id).requires))) visit(needed, [...path, id]);
		state.set(id, "done");
	};
	for (const plugin of catalog) visit(plugin.id, []);
}

function hasSendingProvider(catalog, selected) {
	return catalog.some((plugin) => plugin.sends && selected.has(plugin.id));
}

/**
 * The ids to build, in catalog order, plus warnings. `catalog` is `[{ id, kind, legacy, required, requires, uses, mailflare, version }]`.
 *
 * - No readable list, or an empty `plugins` list, means every plugin (`full`): the build cannot tell what the
 *   admin chose, and the runtime check shows only what is on, so nothing the admin installed disappears and
 *   nothing removed comes back.
 * - A non-empty `plugins` list builds exactly those, plus what is required.
 * - `required` are the ids the build environment cannot do without, whatever else says.
 */
export function selectPlugins({ catalog, list, preset, coreVersion, required = [] }) {
	if (preset && !PRESETS.includes(preset)) throw new Error(`Unknown plugin preset "${preset}" (use ${PRESETS.join(", ")})`);
	validateCatalog(catalog);
	const byId = new Map(catalog.map((plugin) => [plugin.id, plugin]));
	const warnings = [];
	const selected = new Set([...required, ...catalog.filter((plugin) => plugin.required).map((plugin) => plugin.id)]);
	const legacy = catalog.filter((plugin) => plugin.legacy);
	if (preset === "full" || (!preset && !list?.plugins.length)) for (const plugin of catalog) selected.add(plugin.id);
	else if (preset === "legacy") for (const plugin of legacy) selected.add(plugin.id);
	else if (!preset) {
		for (const id of list.plugins) {
			// A list written by another release may name a plugin this one does not have: that must not break the build.
			if (byId.has(id)) selected.add(id);
			else warnings.push(`Ignoring unknown plugin "${id}" from mailflare.config.json`);
		}
	}
	for (const id of selected) {
		const plugin = byId.get(id);
		if (plugin.mailflare && !satisfies(coreVersion, plugin.mailflare)) throw new Error(`Plugin ${id} supports Mailflare ${plugin.mailflare}, not ${coreVersion}`);
		for (const [needed, range] of Object.entries(dependencyMap(plugin.requires, `${id} requires`))) {
			if (!selected.has(needed)) throw new Error(`Plugin ${id} requires ${needed}, which is not in this build; add it to "plugins" in mailflare.config.json`);
			const have = byId.get(needed).version;
			if (have && !satisfies(have, range)) throw new Error(`Plugin ${id} needs ${needed} ${range}; this build has ${have}`);
		}
		for (const [wanted, range] of Object.entries(dependencyMap(plugin.uses, `${id} uses`))) {
			const have = byId.get(wanted)?.version;
			if (selected.has(wanted) && have && !satisfies(have, range)) warnings.push(`${id} works better with ${wanted} ${range}; this build has ${have}, so that link is off`);
		}
	}
	if (preset === "minimal") {
		// The smallest build still has one app and a way to send system mail.
		const apps = catalog.filter((plugin) => plugin.kind === "app").sort((a, b) => (a.app?.order ?? 999) - (b.app?.order ?? 999));
		if (apps.length && ![...selected].some((id) => byId.get(id).kind === "app")) selected.add(apps[0].id);
		if (!hasSendingProvider(catalog, selected)) for (const plugin of catalog) if (plugin.sends) selected.add(plugin.id);
	}
	if (catalog.some((plugin) => plugin.kind === "app") && ![...selected].some((id) => byId.get(id).kind === "app")) throw new Error("A build needs at least one app");
	// A provider is not an app: system mail (password resets, invitations) needs one even with no Email app.
	if (catalog.some((plugin) => plugin.sends) && !hasSendingProvider(catalog, selected)) throw new Error("A build needs at least one mail provider that can send (email-cloudflare, email-resend, email-ses or email-smtp)");
	return { ids: catalog.map((plugin) => plugin.id).filter((id) => selected.has(id)), warnings };
}

const PATCHED_GLOBALS = /\b(?:globalThis|self|window|global)\s*(?:\.\s*(?:fetch|crypto|Response|Request)|\[\s*["'](?:fetch|crypto|Response|Request)["']\s*\])\s*=(?!=)|\b(?:Response|Request|Crypto|SubtleCrypto)\.prototype\.\w+\s*=(?!=)|Object\.(?:defineProperty|assign)\(\s*(?:globalThis|global|self|window)\b/;

/** Why a plugin may not make this import, or null when it may. `inside` says the target stays in the package. */
export function importViolation(specifier, { dependencies, inside, app = false, coreDependencies = [], isolated = false, own = null }) {
	if (specifier.startsWith(".") || specifier.startsWith("/")) return inside ? null : "reaches outside the plugin package";
	if (specifier === "@mailflare/plugin-sdk" || specifier === "@mailflare/plugin-sdk/ui" || specifier === "@mailflare/plugin-sdk/mail" || specifier === "@mailflare/plugin-sdk/platform" || specifier === "@mailflare/plugin-sdk/video" || specifier === "@mailflare/plugin-sdk/aws") return null;
	// Apps never import each other: a link between apps is a service or a register entry. The package's own name is fine.
	if (app && /^@mailflare\/plugin-app-/.test(specifier) && specifier.split("/").slice(0, 2).join("/") !== own) return "imports another app; use a service or a register entry";
	// An app that is moved out of core (`isolated`) uses the plugin SDK only; the others still run on the system layer.
	if (specifier.startsWith("@/")) return app && !isolated ? null : isolated ? "imports core code; an isolated app uses the plugin SDK only" : "imports core code; use the plugin SDK";
	if (specifier.startsWith("cloudflare:")) return "reaches platform bindings directly";
	const parts = specifier.split("/");
	const name = specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
	return dependencies.includes(name) || (app && (coreDependencies.includes(name) || name === "next" || name === "react" || name === "react-dom")) ? null : `imports "${name}", which is not one of its dependencies`;
}

export function patchesGlobals(source) {
	return PATCHED_GLOBALS.test(source);
}

/**
 * The database driver the build environment names, if any: MAILFLARE_DB_DRIVER, else what the runtime
 * variables say. `resolve` is `resolveDatabaseConfig` of src/db/dialect.ts.
 */
export function buildDatabaseDriver(env, resolve) {
	const named = env.MAILFLARE_DB_DRIVER?.trim();
	const url = env.DATABASE_URL?.trim() || env.TURSO_DATABASE_URL?.trim();
	try {
		if (named) return resolve({ DATABASE_DRIVER: named, DATABASE_URL: url || "unset:" }).driver;
		if (url) return resolve({ DATABASE_URL: url, DATABASE_DRIVER: env.DATABASE_DRIVER }).driver;
		// A driver without a URL is the Hyperdrive case.
		if (env.DATABASE_DRIVER?.trim()) return resolve({ DATABASE_DRIVER: env.DATABASE_DRIVER, DATABASE_URL: "unset:" }).driver;
	} catch (error) {
		// A database plugin whose dialect the build cannot tell yet (no address at build time) still names the connector it needs.
		if (typeof error?.driver === "string") return error.driver;
		if (named) throw error;
	}
	return null;
}

/**
 * The storage connector the build cannot do without: `storage-r2` for a Worker build, unless another storage is
 * named at build time (secrets are usually only set at runtime, so COWORKINC_STORAGE says so; `r2` itself needs it). The self-hosted
 * and Vercel builds bring their own bucket and need no connector.
 */
export function storageRequired(env) {
	if (env.MAILFLARE_RUNTIME === "node" || env.MAILFLARE_RUNTIME === "vercel" || env.VERCEL) return null;
	const named = (env.COWORKINC_STORAGE?.trim() || env.MAILFLARE_STORAGE?.trim())?.toLowerCase();
	// A named storage is the only one used. R2 needs its connector; every other name is served by something else
	// (B2, S3, or a storage plugin in the build, which fails at start-up when it is missing).
	if (named) return named === "r2" ? "storage-r2" : null;
	if (env.B2_BUCKET || env.COWORKINC_S3_BUCKET || env.MAILFLARE_S3_BUCKET || env.S3_BUCKET) return null;
	return "storage-r2";
}

/**
 * Every plugin the list names with a version must be present at exactly that version (put there by the fetch step).
 * With `checkoutsWin`, a development folder (`checkout`) may be at any version.
 */
export function validateListVersions(catalog, entries, { checkoutsWin = false } = {}) {
	for (const entry of entries ?? []) {
		if (!entry.version) continue;
		const found = catalog.find((plugin) => plugin.id === entry.id);
		if (!found) throw new Error(`mailflare.config.json asks for ${entry.id} ${entry.version} (${entry.repo}), but it was not downloaded; run "node scripts/fetch-plugins.mjs"`);
		if (checkoutsWin && found.checkout) continue;
		if (found.version !== entry.version) throw new Error(`mailflare.config.json asks for ${entry.id} ${entry.version}, but this build has ${entry.id} ${found.version}`);
	}
}

/** Every plugin that states an SDK range (`mailflare.sdk`) must fit the SDK of this build. */
export function validateSdkRanges(catalog, sdkVersion) {
	for (const plugin of catalog) if (plugin.sdk && !satisfies(sdkVersion, plugin.sdk)) throw new Error(`Plugin ${plugin.id} needs plugin SDK ${plugin.sdk}; this build has ${sdkVersion}`);
}


/** Oldest releases this Mailflare can run with. A list that pins an older one is built with this version instead. */
export const MINIMUM_PLUGIN_VERSIONS = { "app-email": "1.1.0" };

/** Raises official plugins pinned below what this core needs, so updating Mailflare alone never leaves mail unreceived. */
export function withMinimumVersions(entries, organization = PLUGIN_ORGANIZATION, minimums = MINIMUM_PLUGIN_VERSIONS) {
	const parts = (version) => version.split(".").map(Number);
	const older = (a, b) => {
		const [x, y] = [parts(a), parts(b)];
		const at = x.findIndex((value, index) => value !== y[index]);
		return at >= 0 && x[at] < y[at];
	};
	return entries.map((entry) => {
		const minimum = minimums[entry.id];
		const official = !entry.owner || entry.owner === organization;
		return minimum && official && entry.version && older(entry.version, minimum) ? { ...entry, version: minimum } : entry;
	});
}

/**
 * A plugin can ask for a feature rather than a plugin: `mailflare.needs` maps a feature to its default,
 * `"<name>@1.2.3"`, and `mailflare.provides` says which features a plugin fills. A list that names any provider of the
 * feature has chosen; `"features": { "<feature>": false }` in `mailflare.config.json` chooses none.
 *
 * Features that used to be part of something else: a list that pins the app below `before` and names no provider was
 * written when the app (or core) did this itself, so it keeps that behaviour instead of getting today's default.
 */
export const KEPT_PROVIDERS = [{ feature: "spam-filter", app: "app-email", before: "1.1.0", plugin: "email-spamlite", version: "0.1.0", providers: ["email-spamlite", "email-spamml"] }];

export function keepPreviousProviders(entries, disabled = [], organization = PLUGIN_ORGANIZATION) {
	const added = KEPT_PROVIDERS.filter((kept) => {
		const app = entries.find((entry) => entry.id === kept.app);
		return app?.version && compare(app.version, kept.before) < 0 && !disabled.includes(kept.feature) && !entries.some((entry) => kept.providers.includes(entry.id));
	}).map((kept) => listEntry(kept.plugin, kept.version, organization));
	return [...entries, ...added];
}

/**
 * The list plus what its plugins cannot do without: every `requires` the build has, then the default of each needed
 * feature nothing listed provides. Repeats until nothing is added, so a dependency brings its own.
 */
export function withDependencies(entries, catalog, disabled = [], organization = PLUGIN_ORGANIZATION) {
	const byId = new Map(catalog.map((plugin) => [plugin.id, plugin]));
	const result = [...entries];
	const has = (id) => result.some((entry) => entry.id === id);
	const provided = (feature) => result.some((entry) => [byId.get(entry.id)?.provides ?? []].flat().includes(feature));
	const manifests = () => result.map((entry) => byId.get(entry.id)).filter(Boolean);
	for (let size = -1; size !== result.length;) {
		size = result.length;
		for (const plugin of manifests()) {
			for (const id of Object.keys(plugin.requires && !Array.isArray(plugin.requires) ? plugin.requires : {})) {
				if (!has(id) && byId.has(id)) result.push(listEntry(id, byId.get(id).version, organization));
			}
		}
		// Required plugins are in before defaults are chosen: one of them may provide the feature.
		if (size !== result.length) continue;
		for (const plugin of manifests()) {
			for (const [feature, spec] of Object.entries(plugin.needs ?? {})) {
				if (disabled.includes(feature) || provided(feature)) continue;
				const at = String(spec).lastIndexOf("@");
				if (at < 1) throw new Error(`Plugin ${plugin.id}: needs.${feature} must be "<name>@1.2.3"`);
				const entry = listEntry(spec.slice(0, at), spec.slice(at + 1), organization);
				if (!has(entry.id)) result.push(entry);
			}
		}
	}
	return result;
}

/** For each plugin, the app in the build it belongs to: itself when it is an app, else the first app it requires, then uses. */
export function pluginOwners(plugins, selected) {
	const apps = new Set(selected.filter((plugin) => plugin.app).map((plugin) => plugin.id));
	const ids = (needs) => (Array.isArray(needs) ? needs.map((need) => need.split("@")[0]) : Object.keys(needs ?? {}));
	return Object.fromEntries(
		plugins.flatMap((plugin) => {
			const owner = [plugin.id, ...ids(plugin.requires), ...ids(plugin.uses)].find((id) => apps.has(id));
			return owner ? [[plugin.id, owner]] : [];
		}),
	);
}
