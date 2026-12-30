import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { downloadFolder, pluginFolders } from "./plugin-dirs.mjs";
import { parsePinnedPlugins } from "./resolve-plugins-utils.mjs";

/** Where a pinned plugin's repository is cloned from. `owner/name` is GitHub; a local path or URL is for tests and mirrors. */
export const repositoryUrl = (repo, base = process.env.MAILFLARE_PLUGIN_REPOSITORY_BASE) => `${(base || "https://github.com").replace(/\/$/, "")}/${repo}.git`;

/**
 * Makes sure each plugin of `pins` is at its release tag `v<version>` in `extensions/plugin-<id>@<version>`, judged by the
 * folder's own package.json (its version, and `mailflare.repository` when it names one), and that the link
 * `extensions/plugin-<id>` points to it: everything else reads the plugin through that link. Other versions stay beside
 * it. A development folder (`extensions/plugin-<id>` with `.git`) is never touched. Returns what changed.
 */
export function fetchPinnedPlugins({ root, pins, clone = defaultClone, base }) {
	const extensionsDir = join(root, "extensions");
	const changed = { added: [], updated: [] };
	mkdirSync(extensionsDir, { recursive: true });
	for (const [id, pin] of Object.entries(parsePinnedPlugins(pins))) {
		const active = join(extensionsDir, `plugin-${id}`);
		if (isCheckout(active)) continue;
		const before = readManifest(active);
		adoptPlainFolder(extensionsDir, id, active, before);
		const folder = downloadFolder(id, pin.version);
		const target = join(extensionsDir, folder);
		const have = readManifest(target);
		const matches = have?.version === pin.version && (have.mailflare?.repository ?? pin.repo) === pin.repo;
		if (!matches) {
			// The `@` keeps an interrupted download out of the build; it is renamed only when complete.
			const staging = mkdtempSync(join(extensionsDir, ".download@"));
			const release = join(staging, "release");
			try {
				clone(repositoryUrl(pin.repo, base), `v${pin.version}`, release);
				const manifest = readManifest(release);
				if (!manifest) throw new Error(`${pin.repo} v${pin.version} has no package.json at its root`);
				rmSync(join(release, ".git"), { recursive: true, force: true });
				if (manifest.mailflare?.id !== id) throw new Error(`${pin.repo} v${pin.version} is plugin "${manifest.mailflare?.id}", not "${id}"`);
				if (manifest.version !== pin.version) throw new Error(`${pin.repo} tag v${pin.version} holds version ${manifest.version}`);
				if (isCheckout(target)) throw new Error(`${target} is a Git checkout; move it to extensions/plugin-${id} to develop the plugin`);
				rewriteTestPaths(join(release, "tests"));
				rmSync(target, { recursive: true, force: true });
				renameSync(release, target);
			} finally {
				rmSync(staging, { recursive: true, force: true });
			}
		}
		pointLink(active, folder);
		if (!before) changed.added.push(id);
		else if (!matches || before.version !== pin.version) changed.updated.push(id);
	}
	return changed;
}

const isLink = (path) => !!lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink();
const isCheckout = (path) => !isLink(path) && existsSync(join(path, ".git"));

/** Tests of releases made before the rename name their own files as packages/plugin-<id>. */
function rewriteTestPaths(tests) {
	if (!existsSync(tests)) return;
	for (const entry of readdirSync(tests, { withFileTypes: true })) {
		const path = join(tests, entry.name);
		if (entry.isDirectory()) rewriteTestPaths(path);
		else if (entry.isFile() && /\.(mjs|ts|tsx|js)$/.test(entry.name)) {
			const text = readFileSync(path, "utf8");
			const next = text.replaceAll("packages/plugin-", "extensions/plugin-");
			if (next !== text) writeFileSync(path, next);
		}
	}
}

function readManifest(directory) {
	const file = join(directory, "package.json");
	return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
}

/** Older Mailflare downloaded into `extensions/plugin-<id>` itself: that folder takes its versioned name, so nothing is downloaded twice. */
function adoptPlainFolder(extensionsDir, id, active, manifest) {
	if (isLink(active) || !existsSync(active)) return;
	const target = manifest?.version ? join(extensionsDir, downloadFolder(id, manifest.version)) : null;
	if (target && !existsSync(target)) renameSync(active, target);
	else rmSync(active, { recursive: true, force: true });
}

function pointLink(link, folder) {
	if (isLink(link)) {
		if (basename(readlinkSync(link)) === folder) return;
		unlinkSync(link);
	}
	// Relative, so the link survives a copy of the whole folder (the Docker image).
	symlinkSync(folder, link, "junction");
}

/**
 * Links every plugin in use into `node_modules` under its package name, under `node_modules/@mailflare`.
 * Plugins are not npm workspaces (the lock file would list them), so without this they could not be imported.
 */
export function linkPlugins(root) {
	for (const { directory, manifest } of pluginFolders(root)) {
		const link = join(root, "node_modules", ...manifest.name.split("/"));
		if (existsSync(link)) continue;
		// A link left pointing at a removed folder.
		if (lstatSync(link, { throwIfNoEntry: false })) rmSync(link, { force: true });
		mkdirSync(dirname(link), { recursive: true });
		symlinkSync(directory, link, "junction");
	}
}

function defaultClone(url, tag, destination) {
	execFileSync("git", ["clone", "--quiet", "--depth", "1", "--branch", tag, url, destination], { stdio: ["ignore", "inherit", "inherit"] });
}
