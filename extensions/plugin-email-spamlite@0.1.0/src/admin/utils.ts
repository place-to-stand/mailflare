import { authFetch } from "@mailflare/plugin-sdk/host/lib/auth/client";
import type { SpamFilterSettingsResponse, SpamFilterUpdate } from "./types";

export const SPAMHAUS_SIGNUP_URL = "https://www.spamhaus.com/data-access/free-data-query-service/";
export const ABUSECH_SIGNUP_URL = "https://auth.abuse.ch/";

export async function loadSpamFilterSettings(): Promise<SpamFilterSettingsResponse> {
	const response = await authFetch("/api/admin/spam-filter");
	const data = await response.json() as SpamFilterSettingsResponse;
	if (!response.ok) throw new Error(data.error || "Could not load spam filter settings");
	return data;
}

export async function saveSpamFilterSettings(update: SpamFilterUpdate): Promise<SpamFilterSettingsResponse> {
	const response = await authFetch("/api/admin/spam-filter", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(update) });
	const data = await response.json() as SpamFilterSettingsResponse;
	if (!response.ok) throw new Error(data.error || "Could not save spam filter settings");
	return data;
}
