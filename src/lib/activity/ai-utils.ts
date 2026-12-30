/** Which tool calls of the Assistant or a connected AI tool change something worth logging. Reads are never logged. */

type Fields = Record<string, unknown>;

const fields = (value: unknown): Fields => (value && typeof value === "object" && !Array.isArray(value) ? (value as Fields) : {});

const SETTINGS_TOOLS = ["create_inbox_rule", "create_accounts", "disable_accounts", "bulk_create_accounts", "bulk_disable_accounts"];
const SETTINGS_ACTIONS: Record<string, string[]> = {
	manage_accounts: ["create", "update"],
	manage_mailboxes: ["create", "update"],
	manage_domains: ["create", "setup_dns", "cancel_delete"],
	manage_plugins: ["install", "remove", "enable", "disable"],
	manage_backups: ["restore"],
};
const DELETE_ACTIONS: Record<string, string[]> = { manage_mailboxes: ["delete"], manage_domains: ["delete"] };

export function classifyToolCall(tool: string, input: unknown, result?: unknown): "ai.items_deleted" | "ai.settings_changed" | null {
	const outcome = fields(result);
	// Only a proposal so far, or a call that failed.
	if (outcome.status === "pending_approval" || outcome.error || outcome.isError) return null;
	const args = fields(input);
	const action = typeof args.action === "string" ? args.action : "";
	if (["delete_events", "discard_draft", "delete_conversation_note"].includes(tool)) return "ai.items_deleted";
	if ((tool === "move_email" || tool === "move_emails") && args.destination === "trash") return "ai.items_deleted";
	if (DELETE_ACTIONS[tool]?.includes(action)) return "ai.items_deleted";
	if (SETTINGS_TOOLS.includes(tool) || SETTINGS_ACTIONS[tool]?.includes(action)) return "ai.settings_changed";
	return null;
}

/** How many things one call was about, when it says. */
export function toolCallCount(input: unknown): number | undefined {
	const args = fields(input);
	const list = [args.emailIds, args.eventIds, args.ids, args.accounts].find(Array.isArray);
	return list?.length;
}
