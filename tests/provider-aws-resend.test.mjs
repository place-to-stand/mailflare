import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = mkdtempSync(join(tmpdir(), "mailflare-providers-"));
after(() => rmSync(outDir, { recursive: true, force: true }));

async function bundle(entry, outfile) {
	await build({
		entryPoints: [join(root, entry)],
		outfile: join(outDir, outfile),
		bundle: true,
		platform: "node",
		format: "esm",
		target: "node22",
		logLevel: "silent",
		tsconfig: join(root, "tsconfig.json"),
	});
	return import(pathToFileURL(join(outDir, outfile)).href);
}

const sigv4 = await bundle("src/lib/aws/sigv4.ts", "sigv4.mjs");
const xml = await bundle("src/lib/aws/xml.ts", "xml.mjs");

test("SigV4 matches the AWS get-vanilla test vector", async () => {
	const headers = await sigv4.signAwsRequest({
		method: "GET",
		url: new URL("https://example.amazonaws.com/"),
		headers: {},
		body: "",
		region: "us-east-1",
		service: "service",
		credentials: { accessKeyId: "AKIDEXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY" },
		now: new Date("2015-08-30T12:36:00Z"),
	});
	assert.equal(
		headers.Authorization,
		"AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31",
	);
});

test("SigV4 matches the AWS post-x-www-form-urlencoded test vector", async () => {
	const headers = await sigv4.signAwsRequest({
		method: "POST",
		url: new URL("https://example.amazonaws.com/"),
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		body: "Param1=value1",
		region: "us-east-1",
		service: "service",
		credentials: { accessKeyId: "AKIDEXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY" },
		now: new Date("2015-08-30T12:36:00Z"),
	});
	assert.equal(
		headers.Authorization,
		"AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=content-type;host;x-amz-date, Signature=ff11897932ad3f4e8b18135d722051e5ac45fc38421b1da7b9d196a0fe09473a",
	);
});

test("XML helpers read AWS responses", () => {
	const doc = "<R><Account>1234</Account><Rules><member><Name>a</Name></member><member><Name>b&amp;c</Name></member></Rules></R>";
	assert.equal(xml.xmlTag(doc, "Account"), "1234");
	assert.deepEqual(xml.xmlBlocks(xml.xmlBlocks(doc, "Rules")[0], "member").map((member) => xml.xmlTag(member, "Name")), ["a", "b&c"]);
	assert.equal(xml.xmlTag(doc, "Missing"), null);
});
