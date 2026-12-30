import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

/* The email:spamSignals hook: what core accepts from a plugin, and what it does to the score. */

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = mkdtempSync(join(root, "tests", ".tmp-plugin-spam-signals-"));
after(() => rmSync(outDir, { recursive: true, force: true }));

await build({
	entryPoints: {
		utils: join(root, "src/lib/plugins/spam-signals-utils.ts"),
		sdk: join(root, "src/plugins/sdk/index.ts"),
		engine: join(root, "src/lib/spam/engine.ts"),
		database: join(root, "server/runtime/sqlite-database.ts"),
		migrate: join(root, "server/runtime/migrate.ts"),
		db: join(root, "src/db/index.ts"),
		feedback: join(root, "src/lib/spam/basic-feedback.ts"),
	},
	outdir: outDir,
	outExtension: { ".js": ".mjs" },
	bundle: true,
	platform: "node",
	format: "esm",
	target: "node22",
	tsconfig: join(root, "tsconfig.json"),
	external: ["better-sqlite3", "drizzle-orm", "drizzle-orm/*"],
	logLevel: "silent",
});

const load = (path) => import(pathToFileURL(join(outDir, path)).href);
const { sanitizeSpamSignals, runSpamSignalHook } = await load("utils.mjs");
const { definePlugin } = await load("sdk.mjs");
const { analyzeSpam } = await load("engine.mjs");
const { SqliteDatabase } = await load("database.mjs");
const { applyMigrations } = await load("migrate.mjs");
const { createDb } = await load("db.mjs");
const { applyBasicSpamFeedback } = await load("feedback.mjs");

const signal = (score, id = "s") => ({ id, score, reason: "because" });
const total = (signals) => signals.reduce((sum, item) => sum + item.score, 0);
const event = { subject: "Hi", from: "a@b.example", replyTo: null, text: "body", html: null, attachments: [{ filename: "a.txt", type: "text/plain" }] };
const plugin = (id, handler, capabilities = ["messages:content"], timeout) => ({ id, capabilities, hooks: { "email:spamSignals": { handler, timeout } } });
const run = (plugins, errors = []) => runSpamSignalHook(plugins, event, () => ({}), (id) => errors.push(id));

test("ids are prefixed and a plugin's total stays between -10 and +90", () => {
	assert.deepEqual(sanitizeSpamSignals("x", [signal(12.4)]), [{ id: "x:s", score: 12, reason: "because" }]);
	assert.equal(total(sanitizeSpamSignals("x", [signal(100), signal(100)])), 90);
	assert.equal(total(sanitizeSpamSignals("x", [signal(60), signal(60)])), 90);
	assert.equal(total(sanitizeSpamSignals("x", [signal(-90)])), -10);
	assert.equal(total(sanitizeSpamSignals("x", [signal(60), signal(-30)])), 30);
	assert.equal(total(sanitizeSpamSignals("x", [signal(-30), signal(5)])), -10);
});

test("junk is left out and the count is capped", () => {
	assert.deepEqual(sanitizeSpamSignals("x", "nope"), []);
	assert.deepEqual(sanitizeSpamSignals("x", undefined), []);
	assert.deepEqual(sanitizeSpamSignals("x", [null, 5, { id: "a" }, signal(Number.NaN), signal("9"), { id: "", score: 1, reason: "r" }]), []);
	assert.equal(sanitizeSpamSignals("x", Array.from({ length: 50 }, () => signal(1))).length, 10);
	const [long] = sanitizeSpamSignals("x", [{ id: "i".repeat(500), score: 3, reason: "r".repeat(5000), metadata: { big: "m".repeat(5000) } }]);
	assert.equal(long.id.length, 62);
	assert.equal(long.reason.length, 300);
	assert.equal(long.metadata, undefined);
});

test("only plugins with messages:content are asked, and a failing or slow one adds nothing", async () => {
	let asked = false;
	const errors = [];
	const signals = await run([
		plugin("blind", () => { asked = true; return [signal(10)]; }, []),
		plugin("broken", () => { throw new Error("boom"); }),
		plugin("slow", () => new Promise(() => {}), undefined, 20),
		plugin("meddler", (received) => { received.attachments[0].filename = "changed"; received.subject = "changed"; return []; }),
		plugin("good", (received) => [signal(received.subject === "Hi" && received.attachments[0].filename === "a.txt" ? 7 : 1)]),
	], errors);
	assert.equal(asked, false);
	assert.deepEqual(errors, ["broken", "slow"]);
	assert.deepEqual(signals.map((item) => [item.id, item.score]), [["good:s", 7]]);
	assert.deepEqual(await run([]), []);
});

test("a result that throws while being read adds nothing", async () => {
	const errors = [];
	assert.deepEqual(await run([plugin("trap", () => [{ get id() { throw new Error("trap"); } }])], errors), []);
	assert.deepEqual(errors, ["trap"]);
});

test("the hook needs the capability", () => {
	const hooks = { "email:spamSignals": { handler() {} } };
	assert.throws(() => definePlugin({ id: "nosy", capabilities: [], hooks }), /messages:content/);
	assert.ok(definePlugin({ id: "polite", capabilities: ["messages:content"], hooks }));
});

test("plugin signals count in the score but cannot offset a failed authentication", async (t) => {
	const database = new SqliteDatabase(join(outDir, "spam.sqlite"));
	t.after(() => database.db.close());
	await applyMigrations(database, join(root, "drizzle/migrations"));
	const now = Math.floor(Date.now() / 1000);
	database.db.prepare("INSERT INTO users (id, email, name, password_hash, created_at) VALUES ('u1', 'k@example.com', 'K', 'x', ?)").run(now);
	const message = { subject: "Hello", text: "Plain note.", html: null, messageId: null, fromAddr: null, toAddr: "k@example.com", ccAddr: null, bccAddr: null, replyTo: null, inReplyTo: null, references: [], date: null, attachments: [{ filename: "a.txt", type: "text/plain", content: new ArrayBuffer(1) }] };
	const analyze = (extra, verdicts = { spf: "pass", dkim: "pass", dmarc: "pass" }) => analyzeSpam(createDb(database), { mailboxId: "mb1", userId: "u1", envelopeFrom: "a@b.example", message, verdicts, ...extra });

	const plain = await analyze({});
	assert.deepEqual(await analyze({ pluginSignals: async () => [] }), plain);
	assert.deepEqual(await analyze({ pluginSignals: async () => { throw new Error("boom"); } }), plain);

	let seen;
	const marked = await analyze({ pluginSignals: async (received) => { seen = received; return [signal(40, "p:spam")]; } });
	assert.equal(seen.from, "a@b.example");
	assert.deepEqual(seen.attachments, [{ filename: "a.txt", type: "text/plain" }]);
	assert.ok(marked.signals.some((item) => item.id === "p:spam"));
	assert.ok(marked.score > plain.score);

	const failed = { spf: "pass", dkim: "pass", dmarc: "fail" };
	const spoofed = await analyze({ pluginSignals: async () => [signal(-10, "p:ham")] }, failed);
	assert.equal(spoofed.verdict, "spam");
});

test("plugins are told what only core knows about a sender", async (t) => {
	const database = new SqliteDatabase(join(outDir, "facts.sqlite"));
	t.after(() => database.db.close());
	await applyMigrations(database, join(root, "drizzle/migrations"));
	const now = Math.floor(Date.now() / 1000);
	const insert = (table, row) => database.db.prepare(`INSERT INTO ${table} (${Object.keys(row).join(", ")}) VALUES (${Object.keys(row).map(() => "?").join(", ")})`).run(...Object.values(row));
	insert("users", { id: "u1", email: "k@example.com", name: "K", password_hash: "x", created_at: now });
	insert("domains", { id: "d1", user_id: "u1", hostname: "example.com", zone_id: "z", created_at: now });
	for (const id of ["mb1", "mb2"]) insert("mailboxes", { id, user_id: "u1", domain_id: "d1", local_part: id, created_at: now });
	for (const [id, source] of [["friend", "manual"], ["sent", "outbound"], ["seen", "inbound"]]) insert("contacts", { id, user_id: "u1", email: `${id}@b.example`, source, created_at: now });
	const db = createDb(database);

	const pass = { spf: "pass", dkim: "pass", dmarc: "pass" };
	const facts = async (from, { verdicts = pass, mailboxId = "mb1", brands } = {}) => {
		let seen;
		await analyzeSpam(db, {
			mailboxId, userId: "u1", envelopeFrom: from, verdicts, brands, pluginSignals: async (received) => { seen = received.sender; return []; },
			message: { subject: "Hi", text: "x", html: null, fromAddr: from, replyTo: null, attachments: [] },
		});
		return seen;
	};

	assert.deepEqual(await facts("Friend <Friend@B.example>"), { address: "friend@b.example", verified: true, known: true, reported: false });
	for (const verdicts of [{}, { dmarc: "fail" }, { spf: "pass", dkim: "pass" }, { dmarc: "pass", spf: "fail", dkim: "fail" }]) assert.equal((await facts("friend@b.example", { verdicts })).verified, false, JSON.stringify(verdicts));
	assert.equal((await facts("sent@b.example")).known, true);
	assert.equal((await facts("seen@b.example")).known, false, "having received mail from someone is not knowing them");
	assert.equal((await facts("stranger@b.example")).known, false);

	const brands = [{ name: "My Bank", domains: ["mybank.example", "gmail.com"] }];
	assert.equal((await facts("a@mybank.example", { brands })).known, true);
	assert.equal((await facts("a@mail.mybank.example", { brands })).known, true);
	assert.equal((await facts("a@notmybank.example", { brands })).known, false);
	assert.equal((await facts("a@gmail.com", { brands })).known, false, "a free mailbox is never a brand's");

	// A plugin cannot change what the next one is told.
	const copies = [];
	await runSpamSignalHook([plugin("first", (received) => { received.sender.verified = true; return []; }), plugin("second", (received) => { copies.push(received.sender.verified); return []; })], { ...event, sender: { address: "a@b.example", verified: false, known: false, reported: false } }, () => ({}), () => {});
	assert.equal(copies.at(-1), false);

	const message = (id, from) => insert("messages", { id, user_id: "u1", mailbox_id: "mb1", direction: "inbound", from_addr: from, to_addr: "k@example.com", status: "spam", created_at: now });
	const mark = (id, classification) => applyBasicSpamFeedback(db, { id: "u1" }, id, classification, { canManage: true });
	message("m1", "News <news@b.example>");
	await mark("m1", "ham");
	assert.equal((await facts("news@b.example")).known, true);
	assert.equal((await facts("news@b.example", { mailboxId: "mb2" })).known, false, "other mailboxes learn nothing");

	await mark("m1", "spam");
	assert.deepEqual(await facts("news@b.example"), { address: "news@b.example", verified: true, known: false, reported: true });
	assert.equal((await facts("news@b.example", { mailboxId: "mb2" })).reported, false);
	assert.deepEqual(database.db.prepare("SELECT spam_count, ham_count FROM spam_reputation WHERE key = 'news@b.example'").all(), [{ spam_count: 1, ham_count: 0 }]);
});
