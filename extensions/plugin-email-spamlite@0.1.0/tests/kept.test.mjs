import assert from "node:assert/strict";
import test from "node:test";
import { applyChanges } from "../../../scripts/plugin-changes-utils.mjs";
import { keepPreviousProviders, withDependencies, withMinimumVersions } from "../../../scripts/resolve-plugins-utils.mjs";

const entries = (list) => Object.entries(list).map(([id, version]) => ({ id, version }));
const catalog = [
	{ id: "app-email", version: "1.1.0", needs: { "spam-filter": "email-spamml@0.2.1" } },
	{ id: "email-spamml", version: "0.2.1", provides: "spam-filter" },
	{ id: "email-spamlite", version: "0.1.0", provides: "spam-filter", requires: { "app-email": "^1.0.0" } },
];
const build = (list, off = []) => withDependencies(keepPreviousProviders(entries(list), off), catalog, off).map((entry) => entry.id);

test("Email gets its default, a chosen provider replaces it, and none can be chosen", () => {
	assert.deepEqual(build({ "app-email": "1.1.0" }), ["app-email", "email-spamml"]);
	assert.deepEqual(build({ "app-email": "1.1.0", "email-spamlite": "0.1.0" }), ["app-email", "email-spamlite"]);
	assert.deepEqual(build({ "app-email": "1.1.0" }, ["spam-filter"]), ["app-email"]);
});

test("a list from before the split keeps the old filter", () => {
	assert.deepEqual(build({ "app-email": "1.0.4" }), ["app-email", "email-spamlite"]);
	assert.deepEqual(build({ "app-email": "1.0.4", "email-spamml": "0.2.1" }), ["app-email", "email-spamml"]);
});

test("a required plugin is added, with what it needs", () => {
	assert.deepEqual(build({ "email-spamlite": "0.1.0" }), ["email-spamlite", "app-email"]);
});

test("updating Email from the Admin screen writes the old filter into the list", () => {
	const { plugins } = applyChanges('{"plugins":{"app-email":"1.0.4"}}', { set: { "app-email": "1.1.0" }, remove: [] });
	assert.equal(plugins["email-spamlite"], "0.1.0");
});

test("an Email app pinned below what core needs is built at the minimum", () => {
	const version = (entry) => withMinimumVersions([entry])[0].version;
	assert.equal(version({ id: "app-email", version: "1.0.2" }), "1.1.0");
	assert.equal(version({ id: "app-email", version: "1.2.0" }), "1.2.0");
	assert.equal(version({ id: "app-email", version: "1.0.2", owner: "someone" }), "1.0.2");
	assert.equal(version({ id: "app-drive", version: "1.0.0" }), "1.0.0");
});
