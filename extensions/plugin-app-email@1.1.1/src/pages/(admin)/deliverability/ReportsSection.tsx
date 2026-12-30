"use client";

import { useState } from "react";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { Button } from "@mailflare/plugin-sdk/host/design-system";
import { DmarcTab } from "./DmarcTab";
import { MtaStsTab } from "./MtaStsTab";
import { SettingsPanel } from "./SettingsPanel";
import { TlsTab } from "./TlsTab";
import type { DeliverabilitySettings, DmarcRange } from "./types";

type Tab = "reports" | "tls" | "mtasts" | "settings";
const TABS: Tab[] = ["reports", "tls", "mtasts", "settings"];

type Props = { domainId: string; days: DmarcRange; settings: DeliverabilitySettings | null; onSettings: (settings: DeliverabilitySettings) => void };

/** The body of the Reports and encryption page. */
export function ReportsSection({ domainId, days, settings, onSettings }: Props) {
	const { t } = useLanguage();
	const [tab, setTab] = useState<Tab>("reports");
	return <section className="space-y-4">
		<div className="flex flex-wrap gap-2">
			{TABS.map((id) => <Button key={id} type="button" size="sm" variant={tab === id ? "default" : "outline"} aria-pressed={tab === id} onClick={() => setTab(id)}>{t(id === "settings" ? "deliverability.simple.advanced.settings" : `dmarc.tab.${id}`)}</Button>)}
		</div>
		{tab === "reports" && <DmarcTab domainId={domainId} days={days} />}
		{tab === "tls" && <TlsTab domainId={domainId} days={days} />}
		{tab === "mtasts" && <MtaStsTab domainId={domainId} />}
		{tab === "settings" && settings && <SettingsPanel settings={settings} onChange={onSettings} />}
	</section>;
}
