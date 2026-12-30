import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after } from "node:test";
import { checkoutMismatches, importViolation, outdatedCheckouts, parseListFile, parsePinnedPlugins, pluginDownloads, validateListVersions, validateSdkRanges } from "../scripts/resolve-plugins-utils.mjs";
import { fetchPinnedPlugins, linkPlugins } from "../scripts/fetch-plugins-utils.mjs";

const scratch = mkdtempSync(join(tmpdir(), "mailflare-pins-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

const app = { dependencies: [], inside: false, app: true, coreDependencies: ["zod"], own: "@mailflare/plugin-app-x" };

test("an isolated app may use the SDK only: no core code, no other app", () => {
	assert.equal(importViolation("@/lib/ids", { ...app, isolated: false }), null, "apps not yet moved still use the system layer");
	assert.match(importViolation("@/lib/ids", { ...app, isolated: true }), /isolated app uses the plugin SDK only/);
	assert.equal(importViolation("@mailflare/plugin-sdk", { ...app, isolated: true }), null);
	assert.equal(importViolation("./local", { ...app, isolated: true, inside: true }), null);
});

test("no app imports another app, isolated or not; its own package name is fine", () => {
	assert.match(importViolation("@mailflare/plugin-app-calendar", app), /another app/);
	assert.match(importViolation("@mailflare/plugin-app-calendar/routes", { ...app, isolated: true }), /another app/);
	assert.equal(importViolation("@mailflare/plugin-app-x/routes", { ...app, dependencies: ["@mailflare/plugin-app-x"] }), null);
	assert.match(importViolation("@/lib/ids", { ...app, app: false }), /imports core code/);
});

test("the config file names each plugin at one exact version; no owner means the main organization", () => {
	const { plugins, entries } = parseListFile(JSON.stringify({ plugins: { "app-x": "1.2.3", "acme/video-y": "2.0.0" } }), "org");
	assert.deepEqual(plugins, ["app-x", "video-y"]);
	assert.deepEqual(entries, [{ key: "app-x", id: "app-x", owner: null, repo: "org/plugin-app-x", version: "1.2.3" }, { key: "acme/video-y", id: "video-y", owner: "acme", repo: "acme/video-y", version: "2.0.0" }]);
	assert.deepEqual(parseListFile(JSON.stringify({ plugins: {} })).plugins, []);
	assert.deepEqual(parseListFile(JSON.stringify({ plugins: ["app-x"] })).entries, [{ key: "app-x", id: "app-x", owner: null, repo: null, version: null }], "the first shape, ids only, is still read");
	for (const bad of [{ "app-x": "^1.2.3" }, { "app-x": "latest" }, { "App X": "1.0.0" }, { "a/b/c": "1.0.0" }, { "app-x": 1 }, { "app-x": "1.0.0", "acme/app-x": "1.0.0" }]) assert.throws(() => parseListFile(JSON.stringify({ plugins: bad })), undefined, JSON.stringify(bad));
	for (const bad of [{ "app-x": { repo: "https://evil/x", version: "1.0.0" } }, { "app-x": { repo: "a/b" } }, []]) assert.throws(() => parsePinnedPlugins(bad));
});

test("your own checkout is used at any version, and a difference from the list is reported", () => {
	const local = new Map([["app-email", { version: "1.0.0", name: "plugin-app-email" }]]);
	const { entries } = parseListFile(JSON.stringify({ plugins: { "app-email": "1.0.0", "app-x": "1.2.3", "acme/video-y": "2.0.0" } }), "org");
	assert.deepEqual(pluginDownloads(entries, local, {}, "org"), { "app-x": { repo: "org/plugin-app-x", version: "1.2.3" }, "video-y": { repo: "acme/video-y", version: "2.0.0" } });
	const newer = parseListFile('{"plugins":{"app-email":"1.1.0"}}').entries;
	assert.deepEqual(pluginDownloads(newer, local, {}), {});
	assert.match(checkoutMismatches(newer, local)[0], /asks for app-email 1\.1\.0, but your checkout in extensions\/plugin-app-email is 1\.0\.0/);
	assert.match(checkoutMismatches(parseListFile('{"plugins":{"acme/app-email":"1.0.0"}}').entries, local)[0], /is your own checkout/);
	assert.deepEqual(checkoutMismatches(entries, local), []);
	assert.match(outdatedCheckouts(local, [entries, newer])[0], /plugin-app-email is 1\.0\.0, but 1\.1\.0 is out/);
	assert.deepEqual(outdatedCheckouts(local, [entries]), []);
	assert.deepEqual(pluginDownloads(parseListFile('{"plugins":["app-x"]}').entries, local, {}), {}, "no version and no default: nothing to download");
});

test("the starter set is downloaded whether listed or not (the list decides what is built); the conventional repository prefixes are not part of the id", () => {
	assert.deepEqual(pluginDownloads([], new Map(), { "app-x": "1.0.0" }, "org"), { "app-x": { repo: "org/plugin-app-x", version: "1.0.0" } });
	assert.deepEqual(pluginDownloads(parseListFile('{"plugins":["app-x"]}').entries, new Map(), { "app-x": "1.0.0" }, "org"), { "app-x": { repo: "org/plugin-app-x", version: "1.0.0" } });
	assert.deepEqual(pluginDownloads(parseListFile('{"plugins":{"app-x":"2.0.0"}}', "org").entries, new Map(), { "app-x": "1.0.0", "app-y": "1.0.0" }, "org"), { "app-x": { repo: "org/plugin-app-x", version: "2.0.0" }, "app-y": { repo: "org/plugin-app-y", version: "1.0.0" } }, "a starter plugin the list leaves out is still downloaded");
	assert.deepEqual(pluginDownloads([], new Map(), { "app-x": "1.0.0", "app-y": "1.0.0" }, "org", ["app-y"]), { "app-x": { repo: "org/plugin-app-x", version: "1.0.0" }, "app-y": { repo: "org/plugin-app-y", version: "1.0.0" } }, "no list: the starter set");
	assert.deepEqual(pluginDownloads(parseListFile('{"plugins":{"app-x":"2.0.0"}}', "org").entries, new Map(), { "app-x": "1.0.0", "db-d1": "1.0.0" }, "org", ["db-d1"]), { "app-x": { repo: "org/plugin-app-x", version: "2.0.0" }, "db-d1": { repo: "org/plugin-db-d1", version: "1.0.0" } }, "what the environment needs is added");
	assert.equal(parseListFile('{"plugins":{"acme/coworkinc-video-y":"1.0.0"}}').entries[0].id, "video-y");
});

test("a listed version needs the package at exactly that version; an SDK range must fit", () => {
	const catalog = [{ id: "app-x", version: "1.2.3", sdk: "^1.0.0" }];
	validateListVersions(catalog, parseListFile('{"plugins":{"app-x":"1.2.3"}}').entries);
	assert.throws(() => validateListVersions(catalog, parseListFile('{"plugins":{"app-x":"1.2.4"}}').entries), /asks for app-x 1\.2\.4, but this build has app-x 1\.2\.3/);
	assert.throws(() => validateListVersions(catalog, parseListFile('{"plugins":{"app-y":"1.0.0"}}').entries), /was not downloaded/);
	const checkout = [{ ...catalog[0], checkout: true }];
	const other = parseListFile('{"plugins":{"app-x":"1.2.4"}}').entries;
	validateListVersions(checkout, other, { checkoutsWin: true });
	assert.throws(() => validateListVersions(checkout, other), /this build has app-x 1\.2\.3/);
	validateSdkRanges(catalog, "1.4.0");
	assert.throws(() => validateSdkRanges(catalog, "2.0.0"), /needs plugin SDK \^1\.0\.0; this build has 2\.0\.0/);
});

function makeRepository(base, name, versions, id = "app-demo") {
	const directory = join(base, "acme", `${name}.git`);
	mkdirSync(directory, { recursive: true });
	const git = (...args) => execFileSync("git", args, { cwd: directory, stdio: "ignore", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.test", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.test" } });
	git("init", "-q", "-b", "main");
	for (const version of versions) {
		writeFileSync(join(directory, "package.json"), JSON.stringify({ name: `@mailflare/plugin-${id}`, version, mailflare: { id, kind: "app" } }));
		writeFileSync(join(directory, "index.txt"), `release ${version}`);
		git("add", "-A");
		git("commit", "-q", "-m", `release ${version}`);
		git("tag", `v${version}`);
	}
}

test("the build fetches each pinned release into its versioned folder, points the link to it, and never deletes a folder", () => {
	const base = join(scratch, "remote");
	makeRepository(base, "app-demo", ["1.0.0", "1.1.0"]);
	const root = join(scratch, "install");
	mkdirSync(root);
	const pins = { "app-demo": { repo: "acme/app-demo", version: "1.0.0" } };
	assert.deepEqual(fetchPinnedPlugins({ root, pins, base }), { added: ["app-demo"], updated: [] });
	assert.equal(readFileSync(join(root, "extensions", "plugin-app-demo", "index.txt"), "utf8"), "release 1.0.0");
	assert.equal(existsSync(join(root, "extensions", "plugin-app-demo", ".git")), false);
	assert.equal(readlinkSync(join(root, "extensions", "plugin-app-demo")), "plugin-app-demo@1.0.0");
	assert.deepEqual(fetchPinnedPlugins({ root, pins, base }), { added: [], updated: [] }, "already at the pinned version: nothing fetched");
	assert.deepEqual(fetchPinnedPlugins({ root, pins: { "app-demo": { repo: "acme/app-demo", version: "1.1.0" } }, base }), { added: [], updated: ["app-demo"] }, "upgrade");
	assert.equal(readFileSync(join(root, "extensions", "plugin-app-demo", "index.txt"), "utf8"), "release 1.1.0");
	assert.deepEqual(fetchPinnedPlugins({ root, pins: pins, base }), { added: [], updated: ["app-demo"] }, "downgrade points the link back to the older version");
	assert.equal(existsSync(join(root, "extensions", "plugin-app-demo@1.1.0")), true, "versions lie side by side");
	assert.equal(readFileSync(join(root, "extensions", "plugin-app-demo", "index.txt"), "utf8"), "release 1.0.0");
	const folder = join(root, "extensions", "plugin-app-demo");
	assert.deepEqual(fetchPinnedPlugins({ root, pins: {}, base }), { added: [], updated: [] });
	assert.equal(existsSync(folder), true, "no longer pinned: left in place");
	const manifest = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
	writeFileSync(join(folder, "package.json"), JSON.stringify({ ...manifest, mailflare: { ...manifest.mailflare, repository: "other/app-demo" } }));
	assert.deepEqual(fetchPinnedPlugins({ root, pins, base }), { added: [], updated: ["app-demo"] }, "same version from another repository");
	// A folder downloaded by an older Mailflare takes its versioned name without a new download.
	const versioned = join(root, "extensions", "plugin-app-demo@1.0.0");
	unlinkSync(folder);
	renameSync(versioned, folder);
	assert.deepEqual(fetchPinnedPlugins({ root, pins, clone: () => assert.fail("nothing to download") }), { added: [], updated: [] });
	assert.equal(existsSync(versioned), true);
	unlinkSync(folder);
	renameSync(versioned, folder);
	mkdirSync(join(folder, ".git"));
	assert.deepEqual(fetchPinnedPlugins({ root, pins: { "app-demo": { repo: "acme/app-demo", version: "1.1.0" } }, base }), { added: [], updated: [] }, "your own checkout is never touched");
	assert.equal(readFileSync(join(folder, "index.txt"), "utf8"), "release 1.0.0");
});

test("a tag that holds another plugin or another version is refused and leaves nothing behind", () => {
	const base = join(scratch, "remote2");
	makeRepository(base, "other", ["1.0.0"], "app-other");
	const root = join(scratch, "install2");
	mkdirSync(root);
	assert.throws(() => fetchPinnedPlugins({ root, pins: { "app-demo": { repo: "acme/other", version: "1.0.0" } }, base }), /is plugin "app-other", not "app-demo"/);
	assert.throws(() => fetchPinnedPlugins({ root, pins: { "app-other": { repo: "acme/other", version: "9.9.9" } }, base }));
	assert.deepEqual(readdirSync(join(root, "extensions")), []);
});

test("tests of a release made before the rename are pointed at extensions/", () => {
	const root = join(scratch, "renamed");
	mkdirSync(root);
	const clone = (url, tag, release) => {
		mkdirSync(join(release, "tests", "helpers"), { recursive: true });
		writeFileSync(join(release, "package.json"), JSON.stringify({ name: "@mailflare/plugin-app-demo", version: "1.0.0", mailflare: { id: "app-demo" } }));
		writeFileSync(join(release, "tests", "helpers", "load.mjs"), '"packages/plugin-app-demo/src"; packages: "external"');
		writeFileSync(join(release, "index.ts"), "// packages/plugin-app-demo");
	};
	fetchPinnedPlugins({ root, pins: { "app-demo": { repo: "acme/app-demo", version: "1.0.0" } }, clone });
	const folder = join(root, "extensions", "plugin-app-demo");
	assert.equal(readFileSync(join(folder, "tests", "helpers", "load.mjs"), "utf8"), '"extensions/plugin-app-demo/src"; packages: "external"');
	assert.equal(readFileSync(join(folder, "index.ts"), "utf8"), "// packages/plugin-app-demo", "only tests are rewritten");
});

test("downloaded plugins are linked into node_modules, as npm ci ran before they arrived", () => {
	const root = join(scratch, "linked");
	mkdirSync(join(root, "extensions", "plugin-app-demo"), { recursive: true });
	writeFileSync(join(root, "extensions", "plugin-app-demo", "package.json"), '{"name":"@mailflare/plugin-app-demo"}');
	linkPlugins(root);
	linkPlugins(root);
	assert.equal(existsSync(join(root, "node_modules", "@mailflare", "plugin-app-demo", "package.json")), true);
});
