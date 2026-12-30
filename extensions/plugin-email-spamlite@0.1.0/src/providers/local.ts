import type { SpamIntelligenceProvider, SpamSignal } from "@mailflare/plugin-sdk/host/lib/spam/types";

export class LocalSpamIntelligenceProvider implements SpamIntelligenceProvider {
	check(): Promise<SpamSignal[]> {
		return Promise.resolve([]);
	}
}
