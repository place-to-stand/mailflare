"use client";

import { useRouter } from "next/navigation";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { SettingsPage } from "@mailflare/plugin-sdk/host/components/settings/settings-page";
import { Skeleton } from "@mailflare/plugin-sdk/host/design-system";
import { DeliverabilityPickers, useDeliverability } from "../DeliverabilityPickers";
import { ReportsSection } from "../ReportsSection";

export default function DeliverabilityReportsPage() {
	const { t } = useLanguage();
	const router = useRouter();
	const state = useDeliverability();
	const { domains, domainId, days, settings, setSettings, error, query } = state;

	return <SettingsPage
		bare
		headerClassName="pt-0"
		crumbs={[
			{ label: t("deliverability.title"), onClick: () => router.push(`/deliverability${query}`) },
			{ label: t("deliverability.simple.reports.title") },
		]}
		headerActions={domains && domains.length > 0 && <div className="flex flex-wrap justify-end gap-2"><DeliverabilityPickers {...state} /></div>}
	>
		{error && <p role="alert" className="text-sm text-danger-strong">{error}</p>}
		{domains?.length === 0 && <p className="text-sm text-fg-muted">{t("deliverability.noDomains")}</p>}
		{!domains && !error && <Skeleton className="h-64 w-full rounded-3xl" />}
		{domains && domainId && <ReportsSection key={domainId} domainId={domainId} days={days} settings={settings} onSettings={setSettings} />}
	</SettingsPage>;
}
