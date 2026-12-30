#!/usr/bin/env node
/**
 * `npm run plugins:update`: pulls every development folder (Git checkout) in `extensions/`. A folder with uncommitted
 * changes, or whose branch follows no remote branch, is skipped; only fast-forwards are made, so your work is never merged or lost.
 */
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pluginFolders } from "./plugin-dirs.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failed = false;
for (const { name, directory } of pluginFolders(root).filter((folder) => folder.checkout)) {
	const git = (...args) => execFileSync("git", args, { cwd: directory, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }).trim();
	try {
		if (git("status", "--porcelain")) {
			console.log(`${name}: skipped, it has uncommitted changes`);
			continue;
		}
		try {
			git("rev-parse", "--abbrev-ref", "@{upstream}");
		} catch {
			console.log(`${name}: skipped, its branch follows no remote branch`);
			continue;
		}
		const before = git("rev-parse", "HEAD");
		git("pull", "--ff-only", "--quiet");
		console.log(`${name}: ${git("rev-parse", "HEAD") === before ? "already up to date" : "updated"}`);
	} catch (error) {
		failed = true;
		console.error(`${name}: could not be updated: ${(error.stderr || error.message).trim().split("\n")[0]}`);
	}
}
if (failed) process.exitCode = 1;
