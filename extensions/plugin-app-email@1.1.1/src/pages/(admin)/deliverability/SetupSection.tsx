"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "@mailflare/plugin-sdk/host/components/icons";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { Button, Panel, SectionHeading, Skeleton } from "@mailflare/plugin-sdk/host/design-system";
import { DmarcRecordPreviewDialog } from "./DmarcRecordPreviewDialog";
import type { DeliverabilitySettings, DmarcOverview, DnsAudit, DnsRecordName } from "./types";
import { fetchDnsAudit, fetchOverview, saveMode, setupDnsRecord } from "./utils";

type Props = { domainId: string; settings: DeliverabilitySettings | null; onSettings: (settings: DeliverabilitySettings) => void };
type Step = { id: string; label: string; state: "ok" | "missing" | "unknown"; fix?: () => void };

const RECORDS: DnsRecordName[] = ["spf", "dkim", "dmarc"];

/** The setup checklist. */
export function SetupSection({ domainId, settings, onSettings }: Props) {
	const { t } = useLanguage();
	const [audit, setAudit] = useState<DnsAudit | null>(null);
	const [overview, setOverview] = useState<DmarcOverview | null>(null);
	const [loaded, setLoaded] = useState(false);
	const [busy, setBusy] = useState(false);
	const [dialog, setDialog] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const load = useCallback(async () => {
		const [dns, dmarc] = await Promise.allSettled([fetchDnsAudit(domainId), fetchOverview(domainId)]);
		if (dns.status === "fulfilled") setAudit(dns.value);
		else setError(t("deliverability.simple.setup.failed"));
		if (dmarc.status === "fulfilled") setOverview(dmarc.value);
		setLoaded(true);
	}, [domainId, t]);

	// Deferred a tick: the effect itself must not set state synchronously.
	useEffect(() => {
		const timer = setTimeout(() => void load(), 0);
		return () => clearTimeout(timer);
	}, [load]);

	async function run(action: () => Promise<void>) {
		setBusy(true);
		setError(null);
		try {
			await action();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t("deliverability.simple.setup.fixFailed"));
		} finally {
			setBusy(false);
		}
	}

	function fix(record: DnsRecordName) {
		// The DMARC record also turns reports on, and shows the change before making it.
		if (record === "dmarc" && overview && !overview.enabled) return setDialog(true);
		void run(async () => setAudit(await setupDnsRecord(domainId, record)));
	}

	const steps: Step[] = RECORDS.map((record) => {
		const state = audit?.[record].status ?? "unknown";
		return { id: record, label: t(`deliverability.simple.setup.${record}`), state, fix: state === "missing" ? () => fix(record) : undefined };
	});
	if (settings) {
		const on = settings.suppressionMode !== "off";
		steps.push({
			id: "tracking",
			label: t("deliverability.simple.setup.tracking"),
			state: on ? "ok" : "missing",
			fix: !on && settings.canEdit ? () => void run(async () => onSettings(await saveMode("record"))) : undefined,
		});
	}

	if (!loaded) return <Skeleton className="h-48 w-full rounded-3xl" />;

	const warnings = overview?.alerts.length ?? 0;
	return <>
		<Panel padding="md" className="space-y-3">
			<SectionHeading level={3} title={t("deliverability.simple.setup.title")} />
			{warnings > 0 && <p className="text-sm text-warning">{t("deliverability.simple.health.warnings", { count: warnings })}</p>}
			{error && <p role="alert" className="text-sm text-danger-strong">{error}</p>}
			<ul className="divide-y divide-line-subtle">
				{steps.map((step) => {
					const Icon = step.state === "ok" ? CheckCircle2 : AlertTriangle;
					return <li key={step.id} className="flex items-center gap-3 py-2 text-sm">
						<span role="img" aria-label={t(`deliverability.simple.setup.state.${step.state}`)} title={t(`deliverability.simple.setup.state.${step.state}`)}>
							<Icon className={step.state === "ok" ? "h-5 w-5 text-success" : "h-5 w-5 text-warning"} />
						</span>
						<span className="min-w-0 flex-1 text-fg">{step.label}</span>
						{step.fix && <Button type="button" variant="outline" size="sm" disabled={busy} aria-label={`${t("deliverability.simple.setup.fix")} ${step.label}`} onClick={step.fix}>{t("deliverability.simple.setup.fix")}</Button>}
					</li>;
				})}
			</ul>
		</Panel>
		{dialog && <DmarcRecordPreviewDialog domainId={domainId} enable onClose={() => setDialog(false)} onDone={() => { setDialog(false); void load(); }} />}
	</>;
}
