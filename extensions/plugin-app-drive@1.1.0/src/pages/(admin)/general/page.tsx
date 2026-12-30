"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { PageHeader, Section, SectionGroup, SettingRow, Skeleton, Switch } from "@mailflare/plugin-sdk/host/design-system";
import { loadSettings, saveSettings } from "./api";
import { UnitInput } from "./unit-input";
import { ActivitySwitches } from "@mailflare/plugin-sdk/host/components/activity/activity-switches";

export default function DriveSettingsPage() {
	const { t } = useLanguage();
	const [unlimited, setUnlimited] = useState(true);
	const [limitText, setLimitText] = useState("10");
	const [loaded, setLoaded] = useState(false);
	const [loadFailed, setLoadFailed] = useState(false);
	// What the server holds once every queued save lands.
	const saved = useRef<number | null>(null);
	const saveChain = useRef<Promise<void>>(Promise.resolve());
	const lastToast = useRef("");

	useEffect(() => {
		let active = true;
		void loadSettings().then(({ driveStorageLimitGb }) => {
			if (!active) return;
			saved.current = driveStorageLimitGb;
			setUnlimited(driveStorageLimitGb === null);
			if (driveStorageLimitGb !== null) setLimitText(String(driveStorageLimitGb));
			setLoaded(true);
		}).catch((error) => { if (!active) return; setLoadFailed(true); toast.error(error instanceof Error ? error.message : t("general.loadFailed")); });
		return () => { active = false; };
	}, [t]);

	// A switch saves as soon as it changes; the number box saves when it loses focus.
	function persist(next: number | null) {
		const previous = saved.current;
		if (!loaded || next === previous || (next !== null && !(next > 0))) return;
		saved.current = next;
		saveChain.current = saveChain.current.then(() => saveSettings({ driveStorageLimitGb: next })).then(() => {
			toast.dismiss(lastToast.current);
			lastToast.current = toast.success(t("general.saved"));
		}).catch((error) => {
			if (saved.current === next) saved.current = previous;
			toast.dismiss(lastToast.current);
			lastToast.current = toast.error(error instanceof Error ? error.message : t("general.saveFailed"));
		});
	}

	// A control shows a placeholder until its saved value arrives.
	const value = (control: ReactNode) => (!loaded && !loadFailed ? <Skeleton className="h-8 w-24" /> : control);

	return <div className="space-y-8">
		<PageHeader title={t("account.drive")} />
		<SectionGroup>
			<Section title={t("general.drive")} description={t("general.driveHint")}>
				<div className="divide-y divide-line-subtle">
					<SettingRow label={t("general.driveUnlimited")} htmlFor="drive-unlimited">{value(<Switch id="drive-unlimited" checked={unlimited} onCheckedChange={(checked) => { setUnlimited(checked); persist(checked ? null : Number(limitText)); }} disabled={!loaded} />)}</SettingRow>
					{!unlimited && <SettingRow label={t("general.driveLimit")} htmlFor="drive-limit">{value(<UnitInput id="drive-limit" unit={t("general.unitGb")} min="0.01" max="1000000" step="any" value={limitText} onChange={(event) => setLimitText(event.target.value)} onBlur={() => { if (limitText.trim() === "") setLimitText("0"); else persist(Number(limitText)); }} disabled={!loaded} required />)}</SettingRow>}
				</div>
			</Section>
		</SectionGroup>
		<ActivitySwitches app="app-drive" />
	</div>;
}
