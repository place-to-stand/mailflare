"use client";

import { lazy } from "react";
import { SettingsScreen } from "@/plugins/settings-screen";

// Email releases without this screen show their one-page Webhooks instead.
const LegacyPage = lazy(() => import("../legacy-page"));

export default function WebhookEventsPage(props: Record<string, unknown>) {
	return <SettingsScreen {...props} app="app-email" page="admin/webhooks/events" fallback={LegacyPage} />;
}
