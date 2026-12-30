"use client";

import type { PluginSlotProps } from "@mailflare/plugin-sdk/ui";
import { MessageNotesPopover, NoteBadge } from "./message-notes-popover";

export function ListNote({ messageId, conversationKey, count, preview, variant }: PluginSlotProps["mail.list.note"]) {
	if (variant === "badge") return <NoteBadge count={count} className="ml-2" />;
	return count ? <MessageNotesPopover messageId={messageId} conversationKey={conversationKey} count={count} preview={preview} /> : null;
}
