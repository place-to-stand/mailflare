import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("Next's upgrade listener stays off the listening server", () => {
	const source = readFileSync(new URL("../server/index.ts", import.meta.url), "utf8");
	assert.match(source, /next\(\{[^}]*httpServer: nextUpgrades/);
	assert.match(source, /nextUpgrades\.emit\("upgrade", request, socket, head\)/);
});

test("Next still attaches that listener to the httpServer option", () => {
	const source = readFileSync(new URL("../node_modules/next/dist/server/next.js", import.meta.url), "utf8");
	assert.match(source, /setupWebSocketHandler\(this\.options\.httpServer/);
});
