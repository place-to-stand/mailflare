import { authFetch } from "@mailflare/plugin-sdk/host/lib/auth/client";
import type { SpamBrand, SpamIntelligenceStatus } from "@mailflare/plugin-sdk/host/lib/spam/types";

const DOMAIN = /^(?=.{3,253}$)[a-z0-9-]+(\.[a-z0-9-]+)+$/;

async function call(init?: RequestInit) {
	const response = await authFetch("/api/admin/spam-filter", init);
	const data = await response.json() as SpamIntelligenceStatus & { error?: string };
	if (!response.ok) throw new Error(data.error || (init ? "Could not save the brands" : "Could not load the brands"));
	return data;
}

export const loadBrands = () => call();

export const saveBrands = (brands: SpamBrand[]) => call({ method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brands }) });

/** One brand per line, `Name = domain.ch, domain.com`; blank lines are skipped, unreadable ones reported (1-based). */
export function parseBrandLines(text: string): { brands: SpamBrand[]; invalidLines: number[] } {
	const brands: SpamBrand[] = [];
	const invalidLines: number[] = [];
	text.split("\n").forEach((line, index) => {
		if (!line.trim()) return;
		const [name, list] = line.split("=", 2).map((part) => part?.trim() ?? "");
		const domains = (list ?? "").split(/[\s,;]+/).map((domain) => domain.toLowerCase().replace(/^@/, "")).filter(Boolean);
		if (name.length < 2 || name.length > 60 || !domains.length || domains.length > 20 || !domains.every((domain) => DOMAIN.test(domain))) invalidLines.push(index + 1);
		else brands.push({ name, domains });
	});
	return { brands, invalidLines };
}

export function formatBrandLines(brands: SpamBrand[]): string {
	return brands.map((brand) => `${brand.name} = ${brand.domains.join(", ")}`).join("\n");
}
