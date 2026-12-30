"use client";

import { lazy } from "react";
import { SettingsScreen } from "@/plugins/settings-screen";

const LegacyPage = lazy(() => import("./legacy-page"));

export default function MailboxSettingsPage(props: Record<string, unknown>) {
	return <SettingsScreen {...props} app="app-email" page="admin/mailboxes/[id]" fallback={LegacyPage} />;
}
