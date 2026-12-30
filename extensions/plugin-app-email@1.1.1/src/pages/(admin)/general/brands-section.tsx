"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { Button } from "@mailflare/plugin-sdk/host/components/ui/button";
import { Textarea } from "@mailflare/plugin-sdk/host/components/ui/textarea";
import { Section, Skeleton } from "@mailflare/plugin-sdk/host/design-system";
import { formatBrandLines, loadBrands, parseBrandLines, saveBrands } from "./brand-utils";

/** The installation's own brands, which the spam checks use to spot faked sender names. */
export function BrandsSection() {
	const { t } = useLanguage();
	const [text, setText] = useState("");
	const [available, setAvailable] = useState<boolean | null>(null);
	const [status, setStatus] = useState("");
	const [saving, setSaving] = useState(false);
	const [loadError, setLoadError] = useState("");

	useEffect(() => {
		let active = true;
		void loadBrands().then((data) => {
			if (!active) return;
			setAvailable(data.available);
			setText(formatBrandLines(data.brands));
		}).catch((error) => { if (active) setLoadError(error instanceof Error ? error.message : t("spamFilter.loadFailed")); });
		return () => { active = false; };
	}, [t]);

	const parsed = parseBrandLines(text);
	const pending = available === null && !loadError;

	async function save(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (parsed.invalidLines.length) return;
		setSaving(true);
		setStatus("");
		try {
			setText(formatBrandLines((await saveBrands(parsed.brands)).brands));
			setStatus(t("spamFilter.saved"));
		} catch (error) {
			setStatus(error instanceof Error ? error.message : t("spamFilter.saveFailed"));
		} finally { setSaving(false); }
	}

	return <Section title={t("spamFilter.brands")} description={t("spamFilter.brandsHint")}>
		<form onSubmit={save} className="space-y-4">
			{loadError && <p role="alert" className="text-sm text-danger">{loadError}</p>}
			{available === false && <p role="status" className="text-sm text-fg-muted">{t("spamFilter.needsUpdate")}</p>}
			<div className="space-y-2">
				{pending ? <Skeleton className="h-36 w-full" /> : <Textarea id="spam-brands" rows={6} value={text} onChange={(event) => setText(event.target.value)} disabled={!available || saving} placeholder={"PostFinance = postfinance.ch\nSwisscom = swisscom.ch, swisscom.com"} className="font-mono text-sm" aria-describedby="spam-brands-help" />}
				<p id="spam-brands-help" className="text-xs text-fg-muted">{t("spamFilter.brandsBuiltIn")}</p>
				{parsed.invalidLines.length > 0 && <p role="alert" className="text-sm text-danger">{t("spamFilter.brandsInvalid", { lines: parsed.invalidLines.join(", ") })}</p>}
			</div>
			{status && <p role="status" className="text-sm text-fg-body">{status}</p>}
			<Button type="submit" disabled={!available || saving || parsed.invalidLines.length > 0}>{saving ? t("common.saving") : t("spamFilter.saveBrands")}</Button>
		</form>
	</Section>;
}
