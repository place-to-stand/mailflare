"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { Select } from "@mailflare/plugin-sdk/host/design-system";
import type { DeliverabilitySettings, DmarcRange, DomainOption } from "./types";
import { fetchDomains, fetchSettings } from "./utils";

/** What both Deliverability pages share: the domains, the settings, and the chosen domain and period (kept in the address when moving between them). */
export function useDeliverability() {
	const { t } = useLanguage();
	const params = useSearchParams();
	const [domains, setDomains] = useState<DomainOption[] | null>(null);
	const [domainId, setDomainId] = useState(() => params.get("domain") ?? "");
	const [days, setDays] = useState<DmarcRange>(() => {
		const value = Number(params.get("days"));
		return value === 7 || value === 90 ? value : 30;
	});
	const [settings, setSettings] = useState<DeliverabilitySettings | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		let active = true;
		void Promise.all([fetchDomains(), fetchSettings()]).then(([list, loaded]) => {
			if (!active) return;
			setDomains(list);
			setDomainId((current) => (list.some((domain) => domain.id === current) ? current : list[0]?.id ?? ""));
			setSettings(loaded);
		}).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : t("deliverability.loadFailed")); });
		return () => { active = false; };
	}, [t]);

	const query = `?${new URLSearchParams({ domain: domainId, days: String(days) })}`;
	return { domains, domainId, setDomainId, days, setDays, settings, setSettings, error, query };
}

type Props = Pick<ReturnType<typeof useDeliverability>, "domains" | "domainId" | "setDomainId" | "days" | "setDays">;

export function DeliverabilityPickers({ domains, domainId, setDomainId, days, setDays }: Props) {
	const { t } = useLanguage();
	return <>
		<Select variant="pill" aria-label={t("deliverability.domain")} value={domainId} onChange={(event) => setDomainId(event.target.value)}>
			{(domains ?? []).map((domain) => <option key={domain.id} value={domain.id}>{domain.hostname}</option>)}
		</Select>
		<Select variant="pill" aria-label={t("dmarc.range.label")} value={String(days)} onChange={(event) => setDays(Number(event.target.value) as DmarcRange)}>
			{[7, 30, 90].map((option) => <option key={option} value={option}>{t("dmarc.range.option", { days: option })}</option>)}
		</Select>
	</>;
}
