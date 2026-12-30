#!/usr/bin/env node
/**
 * Downloads the plugins `mailflare.config.json` names (the starter set when it names none), each at its exact version, into
 * `extensions/plugin-<id>@<version>` (gitignored), with the link `extensions/plugin-<id>` pointing to the one in use. `<id>`
 * comes from the main organization's `plugin-<id>`, `owner/name` from that GitHub account. Run before the resolver.
 * A Git checkout in `extensions/plugin-<id>` is a development folder: it is used as it is, whatever version the list
 * names, except in CI, where a difference stops the build.
 */
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, readFileSync, renameSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchPinnedPlugins, linkPlugins } from "./fetch-plugins-utils.mjs";
import { pluginFolders } from "./plugin-dirs.mjs";
import { checkoutMismatches, DEFAULT_CONFIG_TEXT, outdatedCheckouts, parseListFile, pluginDownloads, requiredDownloads, withDependencies, withMinimumVersions, keepPreviousProviders } from "./resolve-plugins-utils.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const listPath = join(root, "mailflare.config.json");
const extensionsDir = join(root, "extensions");
// The folder was called packages/: it is renamed, so development folders are kept.
const oldDir = join(root, "packages");
if (!existsSync(extensionsDir) && lstatSync(oldDir, { throwIfNoEntry: false })?.isDirectory() && readdirSync(oldDir).some((name) => name.startsWith("plugin-"))) {
	renameSync(oldDir, extensionsDir);
	console.log("Renamed packages/ to extensions/, where plugins live now.");
}
let entries = [];
let disabled = [];
try {
	const list = parseListFile(existsSync(listPath) ? readFileSync(listPath, "utf8") : DEFAULT_CONFIG_TEXT);
	disabled = list.disabled ?? [];
	entries = withMinimumVersions(keepPreviousProviders(list.entries, disabled));
} catch (error) {
	console.warn(`mailflare.config.json is unreadable, downloading no plugins: ${error.message}`);
}
const checkouts = new Map(pluginFolders(root).filter(({ checkout, manifest }) => checkout && manifest.mailflare?.id).map(({ manifest, name }) => [manifest.mailflare.id, { version: manifest.version, name }]));
const mismatches = checkoutMismatches(entries, checkouts);
if (mismatches.length && process.env.CI) {
	console.error(mismatches.join("\n"));
	process.exit(1);
}
if (checkouts.size) {
	console.log(`Using your development folders for: ${[...checkouts].map(([id, { version }]) => `${id} ${version}`).join(", ")}`);
	for (const line of outdatedCheckouts(checkouts, [entries, parseListFile(DEFAULT_CONFIG_TEXT).entries])) console.warn(line);
}
const required = requiredDownloads(process.env);
const pins = pluginDownloads(entries, checkouts, undefined, undefined, required);
// Fork: plugins are committed in extensions/, so a build uses only code that went through review here. A Git tag can be
// moved to other code after a review, so nothing is downloaded unless a person updating the plugins asks for it.
const allowDownload = process.env.MAILFLARE_ALLOW_PLUGIN_DOWNLOAD === "1";
const named = new Set([...entries.map((entry) => entry.id), ...required]);
if (!allowDownload) for (const id of Object.keys(pins)) if (!named.has(id)) delete pins[id];
const refuseDownload = (url, tag) => {
	throw new Error(`${url} ${tag} is not committed in extensions/. Run "MAILFLARE_ALLOW_PLUGIN_DOWNLOAD=1 npm run db:bundle", review the new folder and commit it`);
};
const fetchOptions = allowDownload ? {} : { clone: refuseDownload };
let changed;
try {
	changed = fetchPinnedPlugins({ root, pins, ...fetchOptions });
} catch (error) {
	// The source is down, or the release is not there: the build stops rather than going on without the plugin.
	const wanted = Object.entries(pins).map(([id, pin]) => `${id} ${pin.version} (${pin.repo})`).join(", ");
	console.error(`Could not download the plugins mailflare.config.json lists: ${wanted}. ${error.message.split("\n")[0]}`);
	process.exit(1);
}
// A default or required plugin outside the starter set is only known once the plugins asking for it are here.
if (entries.length) {
	const manifests = pluginFolders(root).filter(({ manifest }) => manifest.mailflare?.id).map(({ manifest }) => ({ ...manifest.mailflare, version: manifest.version }));
	const extra = withDependencies(entries, manifests, disabled).filter((entry) => !(entry.id in pins) && !checkouts.has(entry.id));
	if (extra.length) {
		Object.assign(pins, Object.fromEntries(extra.map((entry) => [entry.id, { repo: entry.repo, version: entry.version }])));
		for (const [what, ids] of Object.entries(fetchPinnedPlugins({ root, pins, ...fetchOptions }))) changed[what] = [...new Set([...(changed[what] ?? []), ...ids])];
	}
}
for (const [what, ids] of Object.entries(changed)) if (ids.length) console.log(`Plugins ${what}: ${ids.join(", ")}`);
// Plugins' npm dependencies: the default ones are in Mailflare's own package.json, so `npm ci` installed them; anything
// else is installed here. `--no-save` keeps package.json and the lock file.
const missing = Object.keys(pins).flatMap((id) => {
	const manifest = join(extensionsDir, `plugin-${id}`, "package.json");
	if (!existsSync(manifest)) return [];
	return Object.entries(JSON.parse(readFileSync(manifest, "utf8")).dependencies ?? {}).filter(([name]) => !name.startsWith("@mailflare/") && !existsSync(join(root, "node_modules", name))).map(([name, range]) => `${name}@${range}`);
});
if (missing.length) {
	if (!allowDownload) {
		console.error(`Plugins need npm packages that are not in package.json and the lock file: ${missing.join(", ")}. Add them there.`);
		process.exit(1);
	}
	console.log(`Installing what the downloaded plugins need: ${missing.join(", ")}`);
	execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", ["install", "--no-save", "--ignore-scripts", "--no-audit", "--no-fund", ...new Set(missing)], { cwd: root, stdio: "inherit" });
}
// After the install, which removes links it does not know about.
linkPlugins(root);
