"use client";

import { SettingRow } from "@mailflare/plugin-sdk/host/design-system";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { Switch } from "@mailflare/plugin-sdk/host/components/ui/switch";
import { useAutoAdvanceEnabled } from "@mailflare/plugin-sdk/host/components/messages/use-auto-advance";

export function InboxReadingLayoutSettings() {
	const { t } = useLanguage();
	const [autoAdvance, setAutoAdvance] = useAutoAdvanceEnabled();

	return (
		<div>
			<SettingRow label={t("settings.reading.autoAdvanceTitle")} description={t("settings.reading.autoAdvanceDescription")}>
				<Switch checked={autoAdvance} onCheckedChange={setAutoAdvance} aria-label={t("settings.reading.autoAdvanceTitle")} />
			</SettingRow>
		</div>
	);
}
