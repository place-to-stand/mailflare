"use client";

import { definePluginUi } from "@mailflare/plugin-sdk/ui";
import { UnifiedNav } from "./components/unified-nav";
import { UnifiedSettings } from "./components/unified-settings";

export default definePluginUi({
	id: "email-unified-inbox",
	settings: { title: "Unified inbox", description: "What the left menu shows, and for which inboxes.", bare: true },
	slots: { "mail.navigation": UnifiedNav, "settings.plugins": UnifiedSettings },
});
