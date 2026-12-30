"use client";

import { useParams } from "next/navigation";
import { AppSettingsScreen } from "@/plugins/app-settings-screen";

/** The admin address of every app settings screen that has no file of its own in core: `/admin/apps/<app>/<screen>`. */
export default function AppAdminSettingsPage() {
	const { path } = useParams<{ path: string[] }>();
	return <AppSettingsScreen scope="admin" path={path ?? []} />;
}
