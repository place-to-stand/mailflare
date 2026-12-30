"use client";

import { useCallback, useEffect, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { Button } from "@/design-system";
import { requestJson } from "./api";
import { StatusRow } from "./status-row";

type Check = { ok: boolean; error?: string; detail?: string };

type Props = {
	/** Answers `{ ok, error?, detail? }`; `?recheck=true` makes it ask the server again. */
	url: string;
	/** Reports whether the connection works (null while unknown). */
	onStatus?: (ok: boolean | null) => void;
};

/** Connection check for a provider configured only through environment variables (SMTP, IMAP). */
export default function EnvProviderStatus({ url, onStatus }: Props) {
	const { t } = useLanguage();
	const [check, setCheck] = useState<Check | null>(null);
	const [loading, setLoading] = useState(true);
	const [recheck, setRecheck] = useState({ count: 0, fresh: false });
	const [checkedUrl, setCheckedUrl] = useState(url);
	if (checkedUrl !== url) {
		setCheckedUrl(url);
		setLoading(true);
	}

	useEffect(() => {
		let active = true;
		requestJson<Check>(recheck.fresh ? `${url}${url.includes("?") ? "&" : "?"}recheck=true` : url, "GET")
			.then((data) => { if (active) setCheck(data); })
			.catch((error) => { if (active) setCheck({ ok: false, error: error instanceof Error ? error.message : t("domains.providerUnreachable") }); })
			.finally(() => { if (active) setLoading(false); });
		return () => { active = false; };
	}, [url, recheck]);

	useEffect(() => { if (!loading) onStatus?.(check ? check.ok : null); }, [loading, check, onStatus]);

	const run = useCallback(() => {
		setLoading(true);
		setRecheck((value) => ({ count: value.count + 1, fresh: true }));
	}, []);

	return (
		<ul>
			<StatusRow
				ok={!!check?.ok}
				title={t("domains.envConnection")}
				action={<Button variant="outline" size="sm" onClick={run} disabled={loading}>{loading ? t("domains.envChecking") : t("domains.envCheck")}</Button>}
			>
				{check?.ok ? <span role="status">{t("domains.envConnected")}{check.detail ? `: ${check.detail}` : ""}</span> : check ? <span role="alert">{check.error}</span> : null}
			</StatusRow>
		</ul>
	);
}
