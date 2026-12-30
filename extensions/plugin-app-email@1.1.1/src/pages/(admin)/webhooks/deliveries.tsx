"use client";

import { Fragment, useState, type MouseEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCw } from "@mailflare/plugin-sdk/host/components/icons";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { Badge } from "@mailflare/plugin-sdk/host/components/ui/badge";
import { Button } from "@mailflare/plugin-sdk/host/components/ui/button";
import { Table, TableAction } from "@mailflare/plugin-sdk/host/design-system";
import type { WebhookDelivery } from "./types";
import {
	DELIVERY_STATUS_LABELS,
	fetchDeliveries,
	fetchEvents,
	formatDuration,
	formatShortTime,
	formatTimestamp,
	isRetryable,
	retryDelivery,
} from "./utils";

const STATUS_STYLES: Record<WebhookDelivery["status"], string> = {
	delivered: "bg-green-600/10 text-green-700",
	failed: "bg-red-600/10 text-red-700",
	exhausted: "bg-red-600/10 text-red-700",
	retrying: "bg-amber-500/10 text-amber-700",
	pending: "bg-neutral-200 text-neutral-700",
};

/** Deliveries of one webhook, or with `all`, the newest across webhooks (optionally filtered to one). */
export function WebhookDeliveries({ webhookId, all }: { webhookId: string | null; all?: boolean }) {
	const { t } = useLanguage();
	const qc = useQueryClient();
	const deliveries = useQuery({
		queryKey: ["webhook-deliveries", webhookId, all ?? false],
		queryFn: () => (all || !webhookId ? fetchEvents(webhookId) : fetchDeliveries(webhookId)),
		// Retries land asynchronously from the queue, so keep the table fresh while it is open.
		refetchInterval: 15_000,
	});

	const retry = useMutation({
		mutationFn: (delivery: WebhookDelivery) => retryDelivery(delivery.webhookId ?? webhookId ?? "", delivery.id),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: ["webhook-deliveries"] });
			qc.invalidateQueries({ queryKey: ["webhooks"] });
		},
	});

	const [open, setOpen] = useState<string | null>(null);
	const toggle = (event: MouseEvent, id: string) => {
		// The retry button acts on its own.
		if ((event.target as HTMLElement).closest("[data-row-actions]")) return;
		setOpen(open === id ? null : id);
	};
	const statusText = (delivery: WebhookDelivery) => DELIVERY_STATUS_LABELS[delivery.status] ? t(DELIVERY_STATUS_LABELS[delivery.status]) : delivery.status;
	const details = (delivery: WebhookDelivery): [string, ReactNode][] => [
		[t("webhooks.col.event"), delivery.eventType],
		...(delivery.target ? [[t("webhooks.endpointUrl"), delivery.target] as [string, ReactNode]] : []),
		[t("webhooks.col.status"), statusText(delivery)],
		[t("webhooks.col.response"), delivery.responseStatus ?? "—"],
		[t("webhooks.col.responseTime"), formatDuration(delivery.durationMs)],
		...(delivery.error ? [[t("webhooks.col.error"), <span key="error" className="text-danger-strong">{delivery.error}</span>] as [string, ReactNode]] : []),
		[t("webhooks.col.attempts"), `${delivery.attempts} / ${Math.max(delivery.maxAttempts, delivery.attempts)}`],
		[t("webhooks.col.created"), formatTimestamp(delivery.createdAt)],
		[t("webhooks.col.lastAttempt"), formatTimestamp(delivery.lastAttemptAt)],
		[t("webhooks.col.nextRetry"), formatTimestamp(delivery.nextRetryAt)],
		...(delivery.payload ? [[t("webhooks.col.payload"), <pre key="payload" className="max-h-64 overflow-auto whitespace-pre-wrap break-all text-xs">{delivery.payload}</pre>] as [string, ReactNode]] : []),
	];

	if (deliveries.isLoading) {
		return <p className="text-sm text-neutral-500">{t("webhooks.loadingDeliveries")}</p>;
	}

	if (deliveries.isError && !deliveries.data) {
		return <p role="alert" className="text-sm text-red-600">{deliveries.error.message}</p>;
	}

	if (!deliveries.data?.length) {
		return <p className="text-sm text-neutral-500">{t("webhooks.noDeliveries")}</p>;
	}

	return (
		<Table aria-label={t("webhooks.stat.deliveries")} className="[&_tbody_tr[data-row]:hover_td]:bg-surface-muted">
			<thead>
				<tr>
					<th scope="col">{t("webhooks.col.event")}</th>
					<th scope="col">{t("webhooks.col.status")}</th>
					<th scope="col">{t("webhooks.col.attempts")}</th>
					<th scope="col">{t("webhooks.col.lastAttempt")}</th>
					<th scope="col">{t("webhooks.col.nextRetry")}</th>
					<th scope="col" aria-label={t("common.actions")} />
				</tr>
			</thead>
			<tbody>
				{deliveries.data.map((delivery) => (
					<Fragment key={delivery.id}>
						<tr data-row className="group cursor-pointer" onClick={(event) => toggle(event, delivery.id)}>
							<td>
								<Button variant="ghost" className="h-auto p-0 font-normal hover:bg-transparent" aria-expanded={open === delivery.id}>
									{delivery.eventType}
								</Button>
							</td>
							<td className="whitespace-nowrap">
								<Badge className={STATUS_STYLES[delivery.status]}>
									{delivery.responseStatus === null ? "" : `${delivery.responseStatus} - `}{statusText(delivery)}
								</Badge>
								{delivery.durationMs !== null && <span className="ml-2 text-xs text-fg-muted">{formatDuration(delivery.durationMs)}</span>}
							</td>
							<td className="whitespace-nowrap">
								{/* Manual retries can push attempts past the configured max, so never show "3 / 2". */}
								{delivery.attempts} / {Math.max(delivery.maxAttempts, delivery.attempts)}
							</td>
							<td className="whitespace-nowrap text-fg-muted">{formatShortTime(delivery.lastAttemptAt)}</td>
							<td className="whitespace-nowrap text-fg-muted">{formatShortTime(delivery.nextRetryAt)}</td>
							<td>
								{isRetryable(delivery) && (
									<div data-row-actions className="flex justify-end pointer-fine:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
										<TableAction label={t("webhooks.retry")} name={delivery.eventType} disabled={retry.isPending} onClick={() => retry.mutate(delivery)}>
											<RotateCw className="h-4 w-4" />
										</TableAction>
									</div>
								)}
							</td>
						</tr>
						{open === delivery.id && (
							<tr>
								<td colSpan={6}>
									<dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-6 gap-y-2">
										{details(delivery).map(([label, value]) => (
											<Fragment key={label}>
												<dt className="text-fg-muted">{label}</dt>
												<dd className="min-w-0 break-words text-fg">{value}</dd>
											</Fragment>
										))}
									</dl>
								</td>
							</tr>
						)}
					</Fragment>
				))}
			</tbody>
		</Table>
	);
}
