"use client";

import { useState } from "react";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { Alert, Button } from "@mailflare/plugin-sdk/host/design-system";
import { authFetch } from "@mailflare/plugin-sdk/host/lib/auth/client";
import { dispatchMessagesChanged } from "@mailflare/plugin-sdk/host/lib/messages/change-events";
import { clearMessageDetailCache } from "@mailflare/plugin-sdk/host/lib/messages/detail-cache";
import type { FailedDeliveryProps } from "./failed-delivery-types";

const reasonKey = {
	preparation: "message.delivery.preparation",
	rejected: "message.delivery.rejected",
	temporary: "message.delivery.temporary",
	unconfirmed: "message.delivery.unconfirmed",
} as const;

export function FailedDelivery({ messageId, failure, className }: FailedDeliveryProps) {
	const { t } = useLanguage();
	const [pending, setPending] = useState(false);
	const [retryFailed, setRetryFailed] = useState(false);
	const version = failure?.retryVersion;
	const unconfirmed = !failure || failure.kind === "unconfirmed" || failure.outcomeUnknown;

	async function retry() {
		if (!version || pending) return;
		setPending(true);
		setRetryFailed(false);
		try {
			const response = await authFetch(`/api/messages/${encodeURIComponent(messageId)}/retry-delivery`, {
				method: "POST",
				headers: { "If-Match": `"${version}"` },
			});
			setRetryFailed(!response.ok);
		} catch {
			setRetryFailed(true);
		} finally {
			clearMessageDetailCache();
			dispatchMessagesChanged();
			setPending(false);
		}
	}

	return (
		<Alert tone={unconfirmed ? "warning" : "danger"} className={className} aria-busy={pending}>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="min-w-0">
					<p className="font-medium">{t(unconfirmed ? "message.delivery.unknownTitle" : "message.delivery.failedTitle")}</p>
					<p>
						{t(failure?.reference === "Cloudflare 10208" ? "message.delivery.cloudflarePlan" : reasonKey[failure?.kind ?? "unconfirmed"])}
						{failure?.reference && <> ({failure.reference})</>}
					</p>
					{failure?.outcomeUnknown && <p>{t("message.delivery.unconfirmed")}</p>}
					{retryFailed && <p role="alert">{t("message.delivery.retryFailed")}</p>}
				</div>
				{version && (
					<Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => void retry()}>
						{t(pending ? "message.delivery.resending" : "message.delivery.resend")}
					</Button>
				)}
			</div>
		</Alert>
	);
}
