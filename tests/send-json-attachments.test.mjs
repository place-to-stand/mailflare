import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

// Fork hardening: an attachment with no bytes is copied from its r2Key at send time, so the JSON
// body of POST /api/send must never carry attachments, or a user could mail out any stored object.

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const directory = mkdtempSync(join(root, "node_modules", "mailflare-send-json-test-"));
after(() => rmSync(directory, { recursive: true, force: true }));
await build({
	entryPoints: [join(root, "extensions/plugin-app-email/src/routes/send/utils.ts")],
	outfile: join(directory, "entry.mjs"),
	bundle: true,
	platform: "node",
	format: "esm",
	target: "node24",
	tsconfig: join(root, "tsconfig.json"),
	packages: "external",
	logLevel: "silent",
});
const { parseSendRequest } = await import(pathToFileURL(join(directory, "entry.mjs")).href);

test("a JSON send request cannot name stored objects as attachments", async () => {
	const request = new Request("https://mail.example.test/api/send", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({
			from: "a@example.test",
			to: "b@example.test",
			subject: "x",
			attachments: [{ filename: "x.json", type: "application/json", r2Key: "backups/latest.json", storageId: "att_1", size: 1 }],
		}),
	});
	const parsed = await parseSendRequest(request, 1024 * 1024);
	assert.deepEqual(parsed.attachments, []);
	assert.equal(parsed.subject, "x");
});

test("multipart uploads still become attachments", async () => {
	const form = new FormData();
	form.set("from", "a@example.test");
	form.set("to", "b@example.test");
	form.set("subject", "x");
	form.append("attachments", new File(["hello"], "hello.txt", { type: "text/plain" }));
	const parsed = await parseSendRequest(new Request("https://mail.example.test/api/send", { method: "POST", body: form }), 1024 * 1024);
	assert.equal(parsed.attachments.length, 1);
	assert.equal(parsed.attachments[0].filename, "hello.txt");
	assert.equal(parsed.attachments[0].r2Key, undefined);
});
