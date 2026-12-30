"use client";

import { SettingsPage, SettingsSection } from "@/components/settings/settings-page";
import { useLanguage } from "@/components/language-provider";
import { useShowsCoreSettings } from "@/plugins/use-app-settings";
import { AppearanceSettings } from "@/components/settings/appearance-settings";
import { InboxReadingLayoutSettings } from "@/components/settings/inbox-reading-layout-settings";
import { InboxThreadingSettings } from "@/components/settings/inbox-threading-settings";

export default function SettingsAppearancePage() {
	const { t } = useLanguage();
	// Mail reading settings: here only while the installed Email release has no settings screen of its own for them.
	const mail = useShowsCoreSettings("app-email");
	return (
		<SettingsPage sections crumbs={[{ label: t("settings.nav.appearance") }]}>
			<SettingsSection>
				<AppearanceSettings />
				{mail && <InboxReadingLayoutSettings />}
			</SettingsSection>
			{mail && (
				<SettingsSection title={t("settingsPage.appearance.threading")} description={t("settingsPage.appearance.threadingDescription")}>
					<InboxThreadingSettings />
				</SettingsSection>
			)}
		</SettingsPage>
	);
}
