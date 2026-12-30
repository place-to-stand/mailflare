import { definePlugin } from "@mailflare/plugin-sdk";


/**
 * The Contacts app. Its handlers and screens live in this package (`./routes`, `./pages`); what it does when the system fires an
 * event or a timer is registered here. The system calls these only while the app is built, on and has what it requires.
 */
export default definePlugin({
	id: "app-contacts",
	version: "1.1.0",
	mailflare: ">=0.7.0",
	name: "Contacts",
	description: "Address book and recipient lookup.",
	capabilities: [],
	registers: {
		// Off until the administrator switches it on. Counts only, never who the contacts are.
		activities: [
			{ type: "contacts.created", label: "Contact created" },
			{ type: "contacts.deleted", label: "Contact deleted" },
			{ type: "contacts.imported", label: "Contacts imported", description: "A large file is imported in parts, one line each." },
		],
		tools: async () => (await import("./tools")).contactTools,
		"dav.areas": [{ area: "addressbooks", load: async () => (await import("./dav/area")).default }],
		// Copies existing contacts into the address book in slices; its budget assumes one run per five minutes.
		"app.jobs": [
			{ id: "contact-seeding", name: "Contact seeding", schedule: "spaced", run: async ({ env }) => (await import("./dav/contact-seed")).runContactSeeding(env as CloudflareEnv) },
		],
	},
});
