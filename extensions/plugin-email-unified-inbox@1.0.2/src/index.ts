import { definePlugin } from "@mailflare/plugin-sdk";
import { routes } from "./routes";
import { readChoice } from "./choice";

export default definePlugin({
	id: "email-unified-inbox",
	version: "1.0.2",
	mailflare: ">=0.6.0",
	name: "Unified inbox menu",
	capabilities: ["storage"],
	routes,
	hooks: {
		// Switched-off inboxes are left out of every view over all inboxes.
		"mail:unifiedScope": {
			handler: async ({ userId, primaryMailboxId }, ctx) => ({ mailboxIds: (await readChoice(ctx, userId)).ids ?? [primaryMailboxId] }),
		},
	},
});
