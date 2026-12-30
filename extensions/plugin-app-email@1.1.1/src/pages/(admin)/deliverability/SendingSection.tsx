"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { Panel, SectionHeading, Skeleton } from "@mailflare/plugin-sdk/host/design-system";
import { percent } from "./dmarc-utils";
import type { DmarcRange, SendingStats } from "./types";
import { fetchSending, isOlderServer } from "./utils";

/** Sent, bounced and spam complaint totals with a bar per day. */
export function SendingSection({ domainId, tracking, days }: { domainId: string; tracking: boolean; days: DmarcRange }) {
	const { t } = useLanguage();
	const [stats, setStats] = useState<SendingStats | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		let active = true;
		void fetchSending(domainId, days)
			.then((loaded) => { if (active) { setStats(loaded); setError(null); } })
			.catch((cause) => { if (active) setError(t(isOlderServer(cause) ? "deliverability.simple.update" : "deliverability.loadFailed")); });
		return () => { active = false; };
	}, [domainId, days, tracking, t]);

	const series = stats?.series ?? [];
	const sum = (key: "sent" | "bounced" | "complained") => series.reduce((total, day) => total + day[key], 0);
	const sent = sum("sent");
	const max = Math.max(1, ...series.map((day) => Math.max(day.sent, day.bounced)));
	const metrics = [
		{ id: "sent" as const, value: sent, share: false },
		{ id: "bounced" as const, value: sum("bounced"), share: true },
		{ id: "complained" as const, value: sum("complained"), share: true },
	];
	return <section className="space-y-3">
		<SectionHeading level={3} title={t("deliverability.simple.sending.title")} />
		{error && <p role="alert" className="text-sm text-danger-strong">{error}</p>}
		{!stats && !error && <Skeleton className="h-48 w-full rounded-3xl" />}
		{stats && <>
			<dl className="grid grid-cols-3 gap-3">
				{metrics.map((metric) => <Panel key={metric.id} padding="md" radius="2xl">
					<dt className="text-sm text-fg-muted">{t(`deliverability.simple.sending.${metric.id}`)}</dt>
					<dd className="text-2xl font-medium text-fg">{metric.share && !stats.tracking ? "–" : metric.value.toLocaleString()}</dd>
					{metric.share && stats.tracking && sent > 0 && <dd className="text-xs text-fg-muted">{percent(metric.value, sent)}%</dd>}
				</Panel>)}
			</dl>
			<Panel padding="md" className="space-y-3">
				<ul className="flex gap-4 text-xs text-fg-muted">
					<li className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm bg-accent" />{t("deliverability.simple.sending.sent")}</li>
					<li className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm bg-danger" />{t("deliverability.simple.sending.bounced")}</li>
				</ul>
				<div className="flex h-32 items-end gap-0.5" role="img" aria-label={t("deliverability.simple.sending.chart", { sent, bounced: sum("bounced") })}>
					{series.map((day) => <div key={day.day} title={`${day.day}: ${day.sent} / ${day.bounced}`} className="flex h-full min-w-0 flex-1 flex-col justify-end">
						<div className="bg-danger" style={{ height: `${(day.bounced / max) * 100}%` }} />
						<div className="bg-accent" style={{ height: `${(Math.max(0, day.sent - day.bounced) / max) * 100}%` }} />
					</div>)}
				</div>
				<div className="flex justify-between text-xs text-fg-muted"><span>{series[0]?.day}</span><span>{series[series.length - 1]?.day}</span></div>
			</Panel>
			<p className="text-xs text-fg-muted">{t("deliverability.simple.sending.note")}</p>
		</>}
	</section>;
}
