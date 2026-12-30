import type { McpServer } from "@modelcontextprotocol/server";
import { getEnv } from "@/lib/cloudflare";
import { classifyToolCall, toolCallCount } from "./ai-utils";
import { recordActivity } from "./record";

/** Logs a tool call that deleted something or changed a setting on a user's behalf. */
export async function recordToolActivity(env: CloudflareEnv, userId: string, surface: "chat" | "mcp", tool: string, input: unknown, result?: unknown): Promise<void> {
	const type = classifyToolCall(tool, input, result);
	if (type) await recordActivity(env, { type, actorUserId: userId, metadata: { tool, surface, count: toolCallCount(input) } });
}

/** Every call of a tool, reads included. The name only, never what was passed to it. */
export async function recordToolCall(env: CloudflareEnv, userId: string, surface: "chat" | "mcp", tool: string): Promise<void> {
	await recordActivity(env, { type: "ai.tool_called", actorUserId: userId, metadata: { tool, surface } });
}

/** The same server, logging the changes its tools make. */
export function withToolActivity(server: McpServer, userId: string): Pick<McpServer, "registerTool"> {
	const registerTool = (name: string, config: unknown, handler: (...args: unknown[]) => Promise<{ isError?: boolean }>) =>
		(server.registerTool as (...args: unknown[]) => unknown).call(server, name, config, async (...args: unknown[]) => {
			const out = await handler(...args);
			if (!out.isError) {
				await recordToolCall(getEnv(), userId, "mcp", name);
				await recordToolActivity(getEnv(), userId, "mcp", name, args[0]);
			}
			return out;
		});
	return { registerTool: registerTool as unknown as McpServer["registerTool"] };
}
