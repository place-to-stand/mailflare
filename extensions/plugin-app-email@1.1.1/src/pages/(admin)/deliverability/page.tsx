"use client";

import { useRouter } from "next/navigation";
import { ChartBar } from "@mailflare/plugin-sdk/host/components/icons";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { Button, PageHeader, Skeleton, StickyActions, Tooltip } from "@mailflare/plugin-sdk/host/design-system";
import { DeliverabilityPickers, useDeliverability } from "./DeliverabilityPickers";
import { SendingSection } from "./SendingSection";
import { SetupSection } from "./SetupSection";
import { SuppressionList } from "./SuppressionList";

export default function DeliverabilityPage() {
	const { t } = useLanguage();
	const router = useRouter();
	const state = useDeliverability();
	const { domains, domainId, days, settings, setSettings, error, query } = state;
	const reportsLabel = t("deliverability.simple.reports.title");

	return <div className="relative">
		{domains && domains.length > 0 && <StickyActions>
			<Tooltip label={reportsLabel}>
				<Button type="button" variant="ghost" size="icon" className="self-center rounded-xl p-2" aria-label={reportsLabel} onClick={() => router.push(`/deliverability/reports${query}`)}>
					<ChartBar className="h-4 w-4" />
				</Button>
			</Tooltip>
			<DeliverabilityPickers {...state} />
		</StickyActions>}
		<div className="space-y-6">
			<PageHeader title={t("deliverability.title")} description={t("deliverability.simple.description")} />
			{error && <p role="alert" className="text-sm text-danger-strong">{error}</p>}
			{domains?.length === 0 && <p className="text-sm text-fg-muted">{t("deliverability.noDomains")}</p>}
			{!domains && !error && <Skeleton className="h-64 w-full rounded-3xl" />}
			{domains && domainId && <div key={domainId} className="space-y-6">
				<SetupSection domainId={domainId} settings={settings} onSettings={setSettings} />
				<SendingSection domainId={domainId} days={days} tracking={settings?.suppressionMode !== "off"} />
				<SuppressionList domainId={domainId} />
			</div>}
		</div>
	</div>;
}
