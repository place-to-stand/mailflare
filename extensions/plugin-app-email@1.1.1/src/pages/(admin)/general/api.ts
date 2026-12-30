import { authFetch } from "@mailflare/plugin-sdk/host/lib/auth/client";

/** The parts of `/api/admin/general` that belong to this app. */
export type Settings = {
	outboundAttachmentMaxMb: number;
	outboundAttachmentCeilingMb: number;
	outboundDirectAttachMb: number;
	sharedFilesLinkDays: number;
	sendAs: { enabled: boolean };
};

async function call(init?: RequestInit): Promise<Settings> {
	const response = await authFetch("/api/admin/general", { cache: "no-store", ...init });
	const data = (await response.json()) as Settings & { error?: string };
	if (!response.ok) throw new Error(data.error ?? (init ? "Could not save the settings" : "Could not load the settings"));
	return data;
}

export const loadSettings = () => call();

/** Sends only the fields given, so nothing another screen owns is written. */
export const saveSettings = (changes: Partial<Pick<Settings, "outboundAttachmentMaxMb" | "outboundDirectAttachMb" | "sharedFilesLinkDays"> & { sendAsEnabled: boolean }>) => call({ method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(changes) });
