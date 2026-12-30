import { definePluginUi } from "@mailflare/plugin-sdk/ui";
import { SpamFilterSettings } from "./admin/settings";

export default definePluginUi({
	id: "email-spamlite",
	settings: { title: "Spam filter" },
	slots: { "admin.plugins": SpamFilterSettings },
});
