"use client";

import { useState } from "react";
import { DropdownMenuCheckboxItem, DropdownMenuItem, DropdownMenuSeparator } from "@mailflare/plugin-sdk/host/design-system";
import { Plus, Tag } from "@mailflare/plugin-sdk/host/components/icons";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { useCompose } from "@mailflare/plugin-sdk/host/components/compose/compose-context";
import { setConversationLabel, useConversationLabels } from "../../lib/labels/client";
import { useMailboxFolders } from "../messages/use-mailbox-folders";

/** Submenu content that ticks labels on or off; creating and deleting stay in the dialog. */
export function MessageLabelsMenu({ messageId, mailboxId, onManage }: { messageId: string; mailboxId: string; onManage: () => void }) {
	const { t } = useLanguage();
	const { showNotice } = useCompose();
	const mailboxLabels = useMailboxFolders(mailboxId);
	const { labels: applied, setLabels } = useConversationLabels(messageId, true);
	const [pending, setPending] = useState(false);
	const appliedIds = new Set(applied.map((label) => label.id));

	async function toggle(labelId: string, next: boolean) {
		setPending(true);
		try {
			setLabels(await setConversationLabel(messageId, labelId, next));
		} catch {
			showNotice(t("label.changeFailed"));
		} finally {
			setPending(false);
		}
	}

	return (
		<>
			{mailboxLabels.map((label) => (
				<DropdownMenuCheckboxItem
					key={label.id}
					icon={<Tag size={16} style={{ color: label.color }} />}
					checked={appliedIds.has(label.id)}
					disabled={pending}
					// Stays open so several labels can be ticked.
					onSelect={(event) => event.preventDefault()}
					onCheckedChange={(next) => void toggle(label.id, next === true)}
				>
					<span className="block truncate">{label.name}</span>
				</DropdownMenuCheckboxItem>
			))}
			{mailboxLabels.length > 0 && <DropdownMenuSeparator />}
			<DropdownMenuItem icon={<Plus size={16} />} onSelect={onManage}>{t("navigation.createFolder")}</DropdownMenuItem>
		</>
	);
}
