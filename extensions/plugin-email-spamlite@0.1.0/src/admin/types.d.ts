import type { SpamIntelligenceStatus } from "@mailflare/plugin-sdk/host/lib/spam/types";

export type SpamFilterSettingsResponse = SpamIntelligenceStatus & { error?: string };

export type SpamFilterUpdate = {
	spamhausDqsKey?: string | null;
	abuseChAuthKey?: string | null;
	domainAge?: boolean;
};

export type SpamKeyField = "spamhausDqsKey" | "abuseChAuthKey";
