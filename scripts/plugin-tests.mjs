#!/usr/bin/env node
/** Prints the test files of the plugins in use, for `npm test`. A plain `extensions/*` glob would also run every other downloaded version. */
import { existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pluginFolders } from "./plugin-dirs.mjs";

for (const { name, directory } of pluginFolders(join(dirname(fileURLToPath(import.meta.url)), ".."))) {
	const tests = join(directory, "tests");
	for (const file of existsSync(tests) ? readdirSync(tests).sort() : []) if (file.endsWith(".test.mjs")) console.log(`extensions/${name}/tests/${file}`);
}
