"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { PluginSlot } from "@mailflare/plugin-sdk/host/plugins/plugin-slot";
import type { ConversationNotesControls, PluginSlotProps } from "@mailflare/plugin-sdk/ui";

type Value = { controls: ConversationNotesControls | null; publish: (controls: ConversationNotesControls | null) => void };

const Context = createContext<Value | null>(null);

/** Holds what the notes plugin published for the open conversation. */
export function ConversationNotesControlsProvider({ children }: { children: ReactNode }) {
	const [controls, publish] = useState<ConversationNotesControls | null>(null);
	const value = useMemo(() => ({ controls, publish }), [controls]);
	return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function ConversationNotesSlot(props: Omit<PluginSlotProps["mail.conversation"], "publish">) {
	const value = useContext(Context);
	return value ? <PluginSlot name="mail.conversation" {...props} publish={value.publish} /> : null;
}

/** Null outside a conversation page, and without a notes plugin. */
export function useConversationNotes(): ConversationNotesControls | null {
	return useContext(Context)?.controls ?? null;
}
