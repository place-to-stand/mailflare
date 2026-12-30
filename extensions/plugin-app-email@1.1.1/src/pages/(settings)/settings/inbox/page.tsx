"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@mailflare/plugin-sdk/host/design-system";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { RemoteContentSettings } from "../../components/remote-content-settings";
import { RecipientAddressSettings } from "../../components/recipient-address-settings";
import { ComposeDefaultsSettings } from "../../components/compose-defaults-settings";
import { InboxShortcutsSettings } from "../../components/inbox-shortcuts-settings";
import { MailboxAutoReplyForm } from "../../components/mailbox-auto-reply-form";
import { SpamFilterSettings } from "../../components/spam-filter-settings";
import { TrashRetentionSettings } from "../../components/trash-retention-settings";
import { PromotionsSettings } from "../../components/promotions-settings";
import { SubscriptionsPage } from "../../components/subscriptions-page";
import { SendAsSettings, useSendAsEnabled } from "../../components/send-as-settings";
import { useSettingsModal } from "@mailflare/plugin-sdk/host/components/settings/settings-modal-context";
import { getSettingsHref } from "@mailflare/plugin-sdk/host/components/settings/settings-modal-utils";
import { SettingsPage, SettingsSection } from "@mailflare/plugin-sdk/host/components/settings/settings-page";
import { RulesTable } from "../../components/rules-table";
import { InboxReadingLayoutSettings } from "../../components/inbox-reading-layout-settings";
import { InboxThreadingSettings } from "../../components/inbox-threading-settings";
import { MailboxSignatureForm } from "../../components/mailbox-signature-form";

export default function SettingsInboxPage() {
	const { t } = useLanguage();
	const router = useRouter();
	const pathname = usePathname();
	const search = useSearchParams().toString();
	const sub = useSettingsModal()?.sub;
	const inboxHref = getSettingsHref(pathname, search, "inbox");
	const sendAsEnabled = useSendAsEnabled();
	const [addingSendAs, setAddingSendAs] = useState(false);
	const back = () => router.replace(inboxHref, { scroll: false });

	if (sub === "subscriptions") {
		const params = new URLSearchParams(search);
		const listing = params.get("view") === "list";
		const overviewHref = getSettingsHref(pathname, "", "inbox/subscriptions");
		const allHref = `${overviewHref}&view=list`;
		if (listing) {
			return (
				<SettingsPage bare crumbs={[{ label: t("settings.nav.inbox"), onClick: back }, { label: t("navigation.subscriptions"), onClick: () => router.replace(overviewHref, { scroll: false }) }, { label: t("subscriptions.allSubscriptions") }]}>
					<SubscriptionsPage />
				</SettingsPage>
			);
		}
		return (
			<SettingsPage
				bare
				crumbs={[{ label: t("settings.nav.inbox"), onClick: back }, { label: t("navigation.subscriptions") }]}
				headerActions={<Link href={allHref} replace scroll={false} className="whitespace-nowrap text-sm font-medium text-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">{t("subscriptions.viewAll")}</Link>}
			>
				<PromotionsSettings />
			</SettingsPage>
		);
	}
	if (sub === "rules") return <RulesTable crumbs={[{ label: t("settings.nav.inbox"), onClick: back }, { label: t("settings.nav.rules") }]} />;
	if (sub === "send-as" && sendAsEnabled) {
		return (
			<SettingsPage bare={!addingSendAs} crumbs={[{ label: t("settings.nav.inbox"), onClick: back }, { label: t("settingsPage.inbox.sendAs") }]} actions={!addingSendAs && <Button onClick={() => setAddingSendAs(true)}>{t("settings.sendAs.add")}</Button>}>
				<SendAsSettings adding={addingSendAs} onAddingChange={setAddingSendAs} />
			</SettingsPage>
		);
	}

	return (
		<SettingsPage sections crumbs={[{ label: t("settings.nav.inbox") }]}>
			<SettingsSection>
				<RecipientAddressSettings />
				<InboxShortcutsSettings />
				<RemoteContentSettings />
				<TrashRetentionSettings />
				<MailboxAutoReplyForm />
				<InboxReadingLayoutSettings />
			</SettingsSection>
			<SettingsSection>
				<MailboxSignatureForm />
			</SettingsSection>
			<SettingsSection title={t("settingsPage.appearance.threading")} description={t("settingsPage.appearance.threadingDescription")}>
				<InboxThreadingSettings />
			</SettingsSection>
			<SettingsSection title={t("settingsPage.inbox.compose")} description={t("settingsPage.inbox.composeDescription")}>
				<ComposeDefaultsSettings />
			</SettingsSection>
			<SettingsSection title={t("settingsPage.inbox.spamProtection")} description={t("settingsPage.inbox.spamProtectionDescription")}>
				<SpamFilterSettings />
			</SettingsSection>
		</SettingsPage>
	);
}
