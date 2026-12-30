"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { SettingsPage } from "@mailflare/plugin-sdk/host/components/settings/settings-page";
import { Select } from "@mailflare/plugin-sdk/host/design-system";
import { WebhookDeliveries } from "../deliveries";
import { fetchWebhooks } from "../utils";

export default function WebhookEventsPage() {
	const { t } = useLanguage();
	const router = useRouter();
	const webhookId = useSearchParams().get("webhook");
	const webhooks = useQuery({ queryKey: ["webhooks"], queryFn: fetchWebhooks });

	return <SettingsPage
		bare
		// No modal close button on this page, so drop the room kept for it.
		headerClassName="pt-0 [&>div]:pr-0"
		crumbs={[
			{ label: t("webhooks.title"), onClick: () => router.push("/webhooks") },
			{ label: t("webhooks.eventsTitle") },
		]}
		headerActions={<Select
			aria-label={t("webhooks.endpointUrl")}
			variant="pill"
			value={webhookId ?? ""}
			onChange={(event) => router.replace(event.target.value ? `/webhooks/events?webhook=${encodeURIComponent(event.target.value)}` : "/webhooks/events")}
		>
			<option value="">{t("webhooks.allEndpoints")}</option>
			{webhooks.data?.map((hook) => <option key={hook.id} value={hook.id}>{hook.url}</option>)}
		</Select>}
	>
		<WebhookDeliveries webhookId={webhookId} all />
	</SettingsPage>;
}
