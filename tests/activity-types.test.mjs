import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = mkdtempSync(join(root, "tests", ".tmp-activity-"));
after(() => rmSync(outDir, { recursive: true, force: true }));
await build({
	entryPoints: { types: join(root, "src/lib/activity/types-utils.ts"), display: join(root, "src/lib/activity/display-utils.ts"), ai: join(root, "src/lib/activity/ai-utils.ts") },
	outdir: outDir, outExtension: { ".js": ".mjs" }, bundle: true, platform: "node", format: "esm", target: "node22", logLevel: "silent",
});
const load = (name) => import(pathToFileURL(join(outDir, `${name}.mjs`)).href);
const { CORE_ACTIVITY_TYPES, activityFilter, resolveActivityTypes, typeOfAction } = await load("types");
const { activityDetail, safeMetadata } = await load("display");
const { classifyToolCall } = await load("ai");

const plugin = (id, ...types) => ({ id, name: id, activities: types.map((type) => ({ type, label: type })) });

test("reading email cannot be switched on", () => {
	assert.equal(typeOfAction(CORE_ACTIVITY_TYPES, "email.read"), undefined);
});

test("frequent types say what they log, and every type has a unique name", () => {
	const names = CORE_ACTIVITY_TYPES.map((entry) => entry.type);
	assert.equal(new Set(names).size, names.length);
	const many = CORE_ACTIVITY_TYPES.filter((entry) => entry.description === `activity.describe.${entry.type}`).map((entry) => entry.type);
	assert.deepEqual(many.sort(), ["ai.tool_called", "email.received", "security.access_denied"]);
	for (const type of ["security.two_factor_on", "account.suspended", "email.delivery_failed", "workspace.security_changed", "ai.agent_run"]) assert.ok(names.includes(type), type);
});

test("a plugin cannot redefine a type or claim an action, and the first one wins", () => {
	const types = resolveActivityTypes([plugin("a", "account.created", "auth.login", "email.send", "plugin.install", "a.thing", "Bad"), plugin("b", "a.thing", "b.thing")]);
	const added = types.slice(CORE_ACTIVITY_TYPES.length);
	assert.deepEqual(added.map((entry) => [entry.type, entry.app]), [["a.thing", "a"], ["b.thing", "b"]]);
	assert.ok(added.every((entry) => entry.actions[0] === entry.type));
});

test("switches that are off leave only sign-ins and sign-outs", () => {
	assert.deepEqual(activityFilter(CORE_ACTIVITY_TYPES, new Set()), { actions: ["auth.login", "auth.logout"], prefixes: [], matched: [] });
});

test("switches choose actions, prefixes and matched rows", () => {
	const filter = activityFilter(CORE_ACTIVITY_TYPES, new Set(["admin.plugins", "signin.sso", "email.deleted"]));
	assert.deepEqual(filter.prefixes, ["plugin."]);
	assert.ok(filter.actions.includes("auth.oidc_login") && filter.actions.includes("email.sender_trash"));
	assert.deepEqual(filter.matched.map((entry) => entry.action), ["email.delete"]);
});

test("subjects and recipients never leave the server", () => {
	assert.deepEqual(safeMetadata({ subject: "Secret", to: "x@example.com", fileName: "a.txt" }), { fileName: "a.txt" });
	assert.equal(activityDetail({ count: 2, names: ["a", "b"] }, "t@example.com", "me@example.com"), "t@example.com · a, b · ×2");
});

test("only changes made by AI tools are logged", () => {
	assert.equal(classifyToolCall("list_emails", {}, {}), null);
	assert.equal(classifyToolCall("delete_events", {}, { status: "pending_approval" }), null);
	assert.equal(classifyToolCall("move_emails", { destination: "trash" }, {}), "ai.items_deleted");
	assert.equal(classifyToolCall("manage_plugins", { action: "enable" }), "ai.settings_changed");
	assert.equal(classifyToolCall("manage_plugins", { action: "list" }), null);
});
