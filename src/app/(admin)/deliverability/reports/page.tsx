"use client";

import { lazy } from "react";
import { SettingsScreen } from "@/plugins/settings-screen";

// Email releases without this screen show their one-page Deliverability instead.
const LegacyPage = lazy(() => import("../legacy-page"));

export default function DeliverabilityReportsPage(props: Record<string, unknown>) {
	return <SettingsScreen {...props} app="app-email" page="admin/deliverability/reports" fallback={LegacyPage} />;
}
