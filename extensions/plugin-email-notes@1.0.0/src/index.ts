import { definePlugin } from "@mailflare/plugin-sdk";

export default definePlugin({
	id: "email-notes",
	version: "1.0.0",
	mailflare: ">=0.6.1",
	name: "Conversation notes",
	// The table is created by core's migrations, which shipped before this became a plugin.
	capabilities: [],
});
