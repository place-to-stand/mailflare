"use client";

import { useState } from "react";
import type { BulkMessageAction } from "@mailflare/plugin-sdk/host/app/api/messages/bulk/types";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { useReaderHeaderEnd } from "./reading-layout-menu";
import { BulkMessageToolbar } from "./bulk-message-toolbar";
import { X } from "@mailflare/plugin-sdk/host/components/icons";
import { ToolbarButton } from "@mailflare/plugin-sdk/host/design-system";
import type { BulkMessageActionBarProps } from "@mailflare/plugin-sdk/host/components/messages/types";
import { confirmDestructive } from "@mailflare/plugin-sdk/host/components/ui/confirm-dialog";
import { PartialDeleteError, getPermanentDeleteConfirmText } from "@mailflare/plugin-sdk/host/lib/messages/permanent-delete-utils";
import { runBulkMessageAction } from "@mailflare/plugin-sdk/host/components/messages/utils";
import { setConversationLabel } from "../../lib/labels/client";

/**
 * Bulk actions for a selection whose messages are listed in the split-view
 * sidebar. It sits above the focused message instead of replacing it.
 */
export function BulkMessageActionBar({
	folder,
	selectedMessages,
	onClearSelection,
}: BulkMessageActionBarProps) {
	const { t } = useLanguage();
	const headerEnd = useReaderHeaderEnd();
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const hasUnreadSelection = selectedMessages.some((message) => !message.read);

	async function runAction(action: BulkMessageAction, folderId?: string) {
		if (selectedMessages.length === 0) return;
		// A conversation row stands for every message of its thread in this folder.
		const ids = selectedMessages.flatMap((message) => message.threadMessageIds ?? [message.id]);
		if (action === "delete" && !await confirmDestructive(getPermanentDeleteConfirmText(ids.length, t))) return;

		setPending(true);
		setError(null);
		try {
			if (action === "folder" && folderId) {
				await Promise.all(ids.map((id) => setConversationLabel(id, folderId, true)));
			} else {
				await runBulkMessageAction(ids, action, true, folderId);
			}
			onClearSelection();
		} catch (actionError) {
			setError(actionError instanceof PartialDeleteError ? t("actions.error.deleteSkipped") : t("actions.error.update"));
		} finally {
			setPending(false);
		}
	}

	return (
		<div
			role="region"
			aria-label={t("common.selectedCount", { count: selectedMessages.length })}
			className="shrink-0 bg-white"
		>
			{/* Same height, edges and icon spacing as the reader's toolbar below, so the two rows line up. */}
			<div className="flex h-12 items-center gap-3 px-2">
				<div className="ml-4.5 min-w-0 flex-1 overflow-x-auto">
					<BulkMessageToolbar
						selectedCount={selectedMessages.length}
						hideSelectedCount
						hasUnreadSelection={hasUnreadSelection}
						onAction={runAction}
						onClearSelection={onClearSelection}
						pending={pending}
						folder={folder}
					/>
				</div>
				<ToolbarButton label={t("common.clearSelection")} icon={<X size={14} />} onClick={onClearSelection} disabled={pending} />
				{headerEnd}
			</div>
			{error && <p role="alert" className="px-6 pb-2 text-sm font-medium text-red-700">{error}</p>}
		</div>
	);
}
