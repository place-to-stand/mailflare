"use client";

import { useCallback, useEffect, useState } from "react";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { Button } from "@mailflare/plugin-sdk/host/components/ui/button";
import { RecentReports, Table } from "./DmarcTables";
import { tlsErrorKey, policyKey } from "./mta-sts-utils";
import type { DmarcRange, TlsOverview } from "./types";
import { fetchTls, putTlsRpt } from "./utils";

export function TlsTab({ domainId, days }: { domainId: string; days: DmarcRange }) {
	const { t } = useLanguage();
	const [data, setData] = useState<TlsOverview | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [manual, setManual] = useState<{ before: string | null; after: string | null; address: string } | null>(null);

	const describe = useCallback((cause: unknown, fallback: string) => {
		const key = tlsErrorKey((cause as { code?: string }).code);
		return key ? t(key) : fallback;
	}, [t]);

	// Deferred a tick, like the other tabs: the effect itself must not set state synchronously.
	useEffect(() => {
		let active = true;
		const timer = setTimeout(() => {
			void fetchTls(domainId, days).then((loaded) => { if (active) setData(loaded); }).catch((cause) => { if (active) setError(describe(cause, t("tls.loadFailed"))); });
		}, 0);
		return () => { active = false; clearTimeout(timer); };
	}, [domainId, days, describe, t]);

	async function toggle(enabled: boolean) {
		setBusy(true);
		setError(null);
		setManual(null);
		try {
			const { plan } = await putTlsRpt(domainId, enabled);
			if (plan.manual && plan.changed) setManual({ before: plan.before, after: plan.after, address: plan.address });
			setData(await fetchTls(domainId, days));
		} catch (cause) {
			setError(describe(cause, t("tls.failed")));
		} finally {
			setBusy(false);
		}
	}

	const dns = data?.dns;
	const stats = data?.stats;
	const dayRows = stats ? stats.series.filter((row) => row.success + row.failure > 0).reverse() : [];
	return <div className="space-y-6">
		<p className="text-sm text-neutral-500">{t("tls.description")}</p>
		{error && <p role="alert" className="text-sm text-red-700">{error}</p>}
		{data && <section className="space-y-4 rounded-2xl bg-white p-5">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<p className="text-sm font-semibold text-neutral-900">{t(data.enabled ? "tls.status.on" : "tls.status.off")}</p>
				<Button type="button" variant={data.enabled ? "outline" : "default"} size="sm" disabled={busy || (!data.enabled && !data.reportsEnabled)} onClick={() => void toggle(!data.enabled)}>{t(data.enabled ? "tls.turnOff" : "tls.turnOn")}</Button>
			</div>
			{!data.enabled && !data.reportsEnabled && <p className="text-xs text-neutral-500">{t("tls.needsDmarc")}</p>}
			<dl className="grid gap-3 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-6">
				<dt className="text-neutral-500">{t("dmarc.address")}</dt><dd className="break-all font-mono text-xs">{data.address}</dd>
				<dt className="text-neutral-500">{t("dmarc.dns.label")}</dt><dd>{dns && "error" in dns ? t("tls.dns.unknown") : dns?.hasAddress ? t("tls.dns.present") : t("tls.dns.missing")}</dd>
			</dl>
			{manual && <p role="status" className="break-all rounded-lg bg-neutral-100 p-3 text-xs">{manual.after !== null ? t("tls.manual.set", { name: `_smtp._tls.${data.address.split("@")[1]}`, value: manual.after }) : t("tls.manual.unset", { name: `_smtp._tls.${data.address.split("@")[1]}`, address: manual.address })}</p>}
		</section>}
		{!data && !error && <p role="status" className="text-sm text-neutral-500">{t("deliverability.loading")}</p>}
		{stats && stats.unverifiedReports > 0 && <p role="status" className="text-sm text-amber-900">{t("tls.unverified.note", { count: stats.unverifiedReports })}</p>}
		{stats && <div aria-busy={stats.days !== days} className="space-y-6">
			<Table title={t("tls.daily.title")} rows={dayRows} rowKey={(row) => row.day} empty={t("tls.daily.empty")} columns={[
				{ key: "day", label: t("dmarc.col.day"), cell: (row) => row.day },
				{ key: "success", label: t("tls.col.success"), right: true, cell: (row) => row.success.toLocaleString() },
				{ key: "failure", label: t("tls.col.failure"), right: true, cell: (row) => row.failure.toLocaleString() },
			]} />
			<Table title={t("tls.failures.title")} rows={stats.failureTypes} rowKey={(row) => row.resultType} empty={t("tls.failures.empty")} columns={[
				{ key: "reason", label: t("tls.col.reason"), className: "font-mono text-xs", cell: (row) => row.resultType },
				{ key: "failure", label: t("tls.col.failure"), right: true, cell: (row) => row.failure.toLocaleString() },
			]} />
			<Table title={t("tls.policies.title")} rows={stats.policies} rowKey={(row) => `${row.policyType}|${row.mxHost ?? ""}`} empty={t("tls.daily.empty")} columns={[
				{ key: "policy", label: t("tls.col.policy"), cell: (row) => { const key = policyKey(row.policyType); return key ? t(key) : row.policyType; } },
				{ key: "mx", label: t("tls.col.mx"), cell: (row) => row.mxHost ?? "" },
				{ key: "success", label: t("tls.col.success"), right: true, cell: (row) => row.success.toLocaleString() },
				{ key: "failure", label: t("tls.col.failure"), right: true, cell: (row) => row.failure.toLocaleString() },
			]} />
			<Table title={t("tls.reporters.title")} rows={stats.reporters} rowKey={(row) => row.reporterOrg} empty={t("dmarc.reporters.empty")} columns={[
				{ key: "reporter", label: t("dmarc.col.reporter"), cell: (row) => row.reporterOrg },
				{ key: "success", label: t("tls.col.success"), right: true, cell: (row) => row.success.toLocaleString() },
				{ key: "failure", label: t("tls.col.failure"), right: true, cell: (row) => row.failure.toLocaleString() },
			]} />
			<RecentReports reports={stats.recentReports} />
		</div>}
	</div>;
}
