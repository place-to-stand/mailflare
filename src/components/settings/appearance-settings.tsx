"use client";

import { ChoicePicker, Preview, Select, SettingRow } from "@/design-system";
import { useState, useSyncExternalStore } from "react";
import { useLanguage } from "@/components/language-provider";
import type { TranslationKey } from "@/lib/i18n/types";
import {
	readThemePreference,
	saveThemePreference,
	THEME_CHANGED_EVENT,
	type ThemePreference,
} from "@/components/theme-utils";
import { readTextSizePreference, saveTextSizePreference, type TextSizePreference } from "@/components/text-size-utils";
import {
	readDateOrderPreference,
	readHourPreference,
	saveDateOrderPreference,
	saveHourPreference,
	type DateOrderPreference,
	type HourPreference,
} from "@/lib/time/utils";

const OPTIONS: { value: ThemePreference; labelKey: TranslationKey }[] = [
	{ value: "system", labelKey: "settings.theme.system" },
	{ value: "light", labelKey: "settings.theme.light" },
	{ value: "dark", labelKey: "settings.theme.dark" },
];

function subscribeThemePreference(onChange: () => void) {
	window.addEventListener(THEME_CHANGED_EVENT, onChange);
	return () => window.removeEventListener(THEME_CHANGED_EVENT, onChange);
}

const serverThemePreference = (): ThemePreference => "light";

/** A plain choice kept in this browser; reads after mount so the server render matches. */
function PreferenceSelect<Value extends string>({ id, label, read, save, options }: {
	id: string;
	label: string;
	read: () => Value;
	save: (value: Value) => void;
	options: { value: Value; label: string }[];
}) {
	const stored = useSyncExternalStore(subscribeNothing, read, () => options[0].value);
	const [picked, setPicked] = useState<Value | null>(null);
	return (
		<SettingRow label={label} htmlFor={id}>
			<Select id={id} plain value={picked ?? stored} onChange={(event) => { const next = event.target.value as Value; save(next); setPicked(next); }} className="text-sm">
				{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
			</Select>
		</SettingRow>
	);
}

const subscribeNothing = () => () => {};

export function AppearanceSettings() {
	const { t } = useLanguage();
	const preference = useSyncExternalStore(subscribeThemePreference, readThemePreference, serverThemePreference);

	return (
		<>
			<SettingRow label={t("settings.theme.label")} description={t("settings.theme.description")} info={t("settings.theme.descriptionInfo")} wide>
				<ChoicePicker
					label={t("settings.theme.label")}
					value={preference}
					onChange={saveThemePreference}
					options={OPTIONS.map((option) => ({ value: option.value, label: t(option.labelKey), preview: <Preview tone={option.value} /> }))}
				/>
			</SettingRow>
			<PreferenceSelect<TextSizePreference>
				id="appearance-text-size"
				label={t("settings.textSize.label")}
				read={readTextSizePreference}
				save={saveTextSizePreference}
				options={[
					{ value: "normal", label: t("settings.textSize.normal") },
					{ value: "small", label: t("settings.textSize.small") },
					{ value: "large", label: t("settings.textSize.large") },
				]}
			/>
			<PreferenceSelect<DateOrderPreference>
				id="appearance-date-format"
				label={t("settings.dateFormat.label")}
				read={readDateOrderPreference}
				save={saveDateOrderPreference}
				options={[
					{ value: "auto", label: t("settings.dateFormat.auto") },
					{ value: "dmy", label: "31 Dec 2026" },
					{ value: "mdy", label: "Dec 31, 2026" },
					{ value: "ymd", label: "2026-12-31" },
				]}
			/>
			<PreferenceSelect<HourPreference>
				id="appearance-time-format"
				label={t("settings.timeFormat.label")}
				read={readHourPreference}
				save={saveHourPreference}
				options={[
					{ value: "auto", label: t("settings.timeFormat.auto") },
					{ value: "12h", label: t("settings.timeFormat.12h") },
					{ value: "24h", label: t("settings.timeFormat.24h") },
				]}
			/>
		</>
	);
}
