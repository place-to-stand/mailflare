"use client";

import { useEffect, useMemo } from "react";
import type { PluginSlotProps } from "@mailflare/plugin-sdk/ui";
import { ConversationNotes } from "./conversation-notes";
import { ConversationNotesProvider, useConversationNotes } from "./conversation-notes-context";

/** Hands the toolbar and each email's menu what they need to show and open notes. */
function Publish({ publish }: { publish: PluginSlotProps["mail.conversation"]["publish"] }) {
	const state = useConversationNotes()!;
	const { notes, open, setOpen, startNote } = state;
	const controls = useMemo(
		() => ({ total: notes.length, countFor: (messageId: string) => notes.filter((note) => note.messageId === messageId).length, open, setOpen, startNote }),
		[notes, open, setOpen, startNote],
	);
	useEffect(() => publish(controls), [publish, controls]);
	useEffect(() => () => publish(null), [publish]);
	return null;
}

export function ConversationSection({ messageId, conversationKey, emails, className, publish }: PluginSlotProps["mail.conversation"]) {
	return (
		<ConversationNotesProvider key={conversationKey} messageId={messageId} conversationKey={conversationKey} emails={emails}>
			<Publish publish={publish} />
			<ConversationNotes className={className} />
		</ConversationNotesProvider>
	);
}
