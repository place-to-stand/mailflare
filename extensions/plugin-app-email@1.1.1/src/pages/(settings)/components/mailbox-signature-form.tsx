"use client";

import { Skeleton } from "@mailflare/plugin-sdk/host/components/ui/skeleton";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { useSelectedMailbox } from "@mailflare/plugin-sdk/host/components/mailbox-provider";
import { isHtmlSignature } from "@mailflare/plugin-sdk/host/components/compose/rich-text-utils";
import { EmailHtmlRenderer } from "@mailflare/plugin-sdk/host/components/messages/email-html-renderer";
import { EditableRow } from "@mailflare/plugin-sdk/host/design-system";
import { updateMailboxSignature } from "@mailflare/plugin-sdk/host/components/settings/utils";

export function MailboxSignatureForm() {
	const { t } = useLanguage();
	const { selectedMailbox, setSelectedMailbox, isLoading } = useSelectedMailbox();

	if (isLoading) return <Skeleton className="h-14 w-full" />;
	if (!selectedMailbox) return <p className="text-sm text-neutral-500">{t("settings.signature.selectInbox")}</p>;

	const mailbox = selectedMailbox;
	const signature = mailbox.signature ?? "";
	const address = `${mailbox.localPart}@${mailbox.hostname}`;
	const canManage = mailbox.permission === "full_access";

	async function save(next: string) {
		const saved = await updateMailboxSignature(mailbox.id, next);
		setSelectedMailbox({ ...mailbox, signature: saved });
	}

	return (
		<div className="space-y-4">
			<EditableRow
				id="mailboxSignature"
				multiline
				label={t("settings.signature.for", { address })}
				description={canManage ? t("settings.signature.hint") : t("settings.signature.needFullAccess")}
				info={canManage ? t("settings.signature.hintInfo") : undefined}
				value={signature}
				placeholder={t("settings.signature.placeholder")}
				disabled={!canManage}
				onSave={save}
			/>
			{isHtmlSignature(signature) && (
				<div className="space-y-2">
					<p className="text-xs font-medium text-neutral-500">{t("settings.signature.preview")}</p>
					<EmailHtmlRenderer
						className="rounded-md border border-neutral-200 bg-white p-4 text-sm text-neutral-900"
						html={signature}
					/>
				</div>
			)}
		</div>
	);
}
