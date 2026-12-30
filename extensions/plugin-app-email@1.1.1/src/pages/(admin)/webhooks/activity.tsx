"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "@mailflare/plugin-sdk/host/components/icons";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { Panel } from "@mailflare/plugin-sdk/host/design-system";
import {
	ACTIVITY_SERIES,
	DELIVERY_STATUS_LABELS,
	bucketByDay,
	fetchActivity,
	formatTimestamp,
} from "./utils";

/** Delivery graph (two thirds) beside the newest events (one third). */
export function WebhookActivity() {
	const { t } = useLanguage();
	const activity = useQuery({ queryKey: ["webhooks", "activity"], queryFn: fetchActivity, refetchInterval: 15_000 });

	// A Mailflare without this endpoint shows the page without the graph.
	if (!activity.data) return null;

	const days = bucketByDay(activity.data.points, activity.data.days);
	const max = Math.max(0, ...days.map((day) => day.total));
	const label = (day: (typeof days)[number]) =>
		`${day.label}: ${ACTIVITY_SERIES.map((series) => `${t(series.labelKey)} ${day[series.key]}`).join(", ")}`;

	return (
		<div className="grid gap-4 lg:grid-cols-3">
			<Panel asChild className="lg:col-span-2">
				<section aria-label={t("webhooks.activityTitle")} className="flex flex-col">
					<div className="flex flex-wrap items-center justify-between gap-3">
						<h2 className="text-base font-semibold text-fg">{t("webhooks.activityTitle")}</h2>
						<ul className="flex flex-wrap items-center gap-4 text-xs text-fg-secondary">
							{ACTIVITY_SERIES.map((series) => (
								<li key={series.key} className="flex items-center gap-1.5">
									<span aria-hidden className={`h-2.5 w-2.5 rounded-full ${series.color}`} />
									{t(series.labelKey)}
								</li>
							))}
						</ul>
					</div>
					<div className="mt-5 flex min-h-48 flex-1 gap-3" role="img" aria-label={days.filter((day) => day.total).map(label).join("; ") || t("webhooks.noDeliveries")}>
						<div aria-hidden className="flex flex-col justify-between pb-5 text-right text-2xs text-fg-muted">
							<span>{max}</span>
							<span>0</span>
						</div>
						<div className="flex min-w-0 flex-1 gap-1">
							{days.map((day, index) => (
								<div key={day.key} title={label(day)} className="flex min-w-0 flex-1 flex-col items-center">
									<div className="flex min-h-0 w-full flex-1 items-end justify-center border-b border-line">
										<div className="flex w-full max-w-5 flex-col-reverse overflow-hidden rounded-md" style={{ height: `${day.total ? Math.max(2, (day.total / max) * 100) : 0}%` }}>
											{ACTIVITY_SERIES.map((series) => day[series.key] > 0 && (
												<div key={series.key} className={series.color} style={{ height: `${(day[series.key] / day.total) * 100}%` }} />
											))}
										</div>
									</div>
									<span className="h-5 whitespace-nowrap pt-1 text-2xs text-fg-muted">{index % 3 === 1 ? day.label : ""}</span>
								</div>
							))}
						</div>
					</div>
				</section>
			</Panel>

			<Panel asChild>
				<section aria-label={t("webhooks.recentTitle")} className="min-w-0">
					<h2 className="text-base font-semibold text-fg">{t("webhooks.recentTitle")}</h2>
					{!activity.data.recent.length ? (
						<p className="mt-3 text-sm text-fg-muted">{t("webhooks.noDeliveries")}</p>
					) : (
						<ul className="mt-2 divide-y divide-line-subtle">
							{activity.data.recent.slice(0, 4).map((event) => {
								const series = ACTIVITY_SERIES.find((item) => item.statuses.includes(event.status));
								return (
									<li key={event.id} className="flex items-start gap-2.5 py-2" title={formatTimestamp(event.createdAt)}>
										<span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${series?.color ?? "bg-line-strong"}`} />
										<div className="min-w-0 flex-1">
											<div className="flex items-baseline justify-between gap-2">
												<span className="truncate text-sm font-medium text-fg">{event.eventType}</span>
												<span className="shrink-0 text-xs text-fg-muted">{DELIVERY_STATUS_LABELS[event.status] ? t(DELIVERY_STATUS_LABELS[event.status]) : event.status}</span>
											</div>
											<span className="block truncate text-xs text-fg-muted">{event.target}</span>
										</div>
									</li>
								);
							})}
						</ul>
					)}
					{activity.data.list && activity.data.recent.length > 0 && (
						<Link href="/webhooks/events" className="mt-2 flex items-center justify-end gap-1 text-sm font-normal text-inherit hover:underline">
							{t("webhooks.viewAll")} <ArrowRight className="h-4 w-4" />
						</Link>
					)}
				</section>
			</Panel>
		</div>
	);
}
