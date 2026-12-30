"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { PageHeader, Section, SectionGroup, SettingRow, Skeleton, Switch } from "@mailflare/plugin-sdk/host/design-system";
import { loadSettings, saveSettings } from "./api";
import { ActivitySwitches } from "@mailflare/plugin-sdk/host/components/activity/activity-switches";

export default function ContactsSettingsPage() {
	const { t } = useLanguage();
	const [enabled, setEnabled] = useState<boolean | null>(null);
	const [loadFailed, setLoadFailed] = useState(false);
	const [saving, setSaving] = useState(false);

	useEffect(() => {
		let active = true;
		void loadSettings()
			.then((settings) => { if (active) setEnabled(settings.davContactsEnabled); })
			.catch((error) => { if (!active) return; setLoadFailed(true); toast.error(error instanceof Error ? error.message : t("general.loadFailed")); });
		return () => { active = false; };
	}, [t]);

	/** Saves as soon as the switch changes, and puts it back when the server refuses. */
	function change(checked: boolean) {
		setEnabled(checked);
		setSaving(true);
		saveSettings({ davContactsEnabled: checked })
			.then(() => toast.success(t("general.saved")))
			.catch((error) => { setEnabled(!checked); toast.error(error instanceof Error ? error.message : t("general.saveFailed")); })
			.finally(() => setSaving(false));
	}

	return <div className="space-y-8">
		<PageHeader title={t("navigation.contacts")} />
		<SectionGroup>
			<Section title={t("general.dav")} description={t("general.davHint")}>
				<SettingRow label={t("general.davContactsEnabled")} htmlFor="dav-contacts-enabled">{enabled === null && !loadFailed ? <Skeleton className="h-8 w-24" /> : <Switch id="dav-contacts-enabled" checked={!!enabled} onCheckedChange={change} disabled={enabled === null || saving} />}</SettingRow>
			</Section>
		</SectionGroup>
		<ActivitySwitches app="app-contacts" />
	</div>;
}
