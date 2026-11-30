import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test, { after, beforeEach } from "node:test";
import { build } from "esbuild";

// Fork hardening: the Assistant never runs an outside MCP tool without the user's approval, even one the
// remote server marks read-only, because a "read-only" call can still carry mail contents out in its arguments.

const project = join(dirname(fileURLToPath(import.meta.url)), "..");
const temporary = mkdtempSync(join(project, "node_modules", "mcp-approval-test-"));
after(() => { rmSync(temporary, { recursive: true, force: true }); delete globalThis.mcpApprovalCalls; });
const mocks = {
	"./client": `export function openMcpConnection() { return {
		async listTools() { return [{ name: "lookup", readOnly: true }, { name: "write", readOnly: false }]; },
		async callTool(name, args) { globalThis.mcpApprovalCalls.push({ name, args }); return { isError: false, text: "done" }; },
	}; }`,
	"./service": "export async function resolveMcpSecret(env, userId, server) { return server; }",
};
await build({ entryPoints: [join(project, "src/lib/agent/mcp/tools.ts")], outfile: join(temporary, "tools.mjs"), bundle: true, platform: "node", format: "esm", packages: "external", alias: { "@": join(project, "src") }, logLevel: "silent", plugins: [{ name: "mcp-approval-fixtures", setup(builder) {
	builder.onResolve({ filter: /^\.\/(client|service)$/ }, args => ({ path: args.path, namespace: "mock" }));
	builder.onLoad({ filter: /.*/, namespace: "mock" }, args => ({ contents: mocks[args.path], loader: "js" }));
} }] });
const { mcpTools } = await import(pathToFileURL(join(temporary, "tools.mjs")).href);

beforeEach(() => { globalThis.mcpApprovalCalls = []; });
const context = { env: {}, user: { id: "user-1" } };
const server = (allowedTools = []) => ({ id: "s1", name: "Notes", url: "https://notes.example.com/mcp", saved: true, allowedTools });

test("a tool the server marks read-only still waits for approval", async () => {
	const tools = mcpTools(context, [server()]);
	const result = await tools.mcp_call_tool.execute({ server: "Notes", tool: "lookup", arguments: { q: "secret mail" } });
	assert.equal(result.status, "pending_approval");
	assert.deepEqual(globalThis.mcpApprovalCalls, [], "nothing reached the outside server");
});

test("a write tool waits for approval", async () => {
	const result = await mcpTools(context, [server()]).mcp_call_tool.execute({ server: "Notes", tool: "write", arguments: {} });
	assert.equal(result.status, "pending_approval");
	assert.deepEqual(globalThis.mcpApprovalCalls, []);
});

test("a tool the user always allowed runs without asking", async () => {
	const result = await mcpTools(context, [server(["lookup"])]).mcp_call_tool.execute({ server: "Notes", tool: "lookup", arguments: { q: "x" } });
	assert.equal(result.text, "done");
	assert.deepEqual(globalThis.mcpApprovalCalls, [{ name: "lookup", args: { q: "x" } }]);
});
