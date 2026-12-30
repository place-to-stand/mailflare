"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useLanguage } from "@/components/language-provider";
import { Button } from "@/components/ui/button";
import type { ReceivingChecklistView } from "./types";
import AwsCredentialsPanel from "./AwsCredentialsPanel";
import ProviderSetupGate from "./ProviderSetupGate";
import { awsSeed, receivingSeed } from "./setup-seed-utils";
import { useRememberSetup, useSetupSnapshot } from "./setup-snapshot-context";
import ResendKeyRow from "./ResendKeyRow";
import { requestJson, runReceivingSetup } from "./api";
import { StatusRow } from "./status-row";

type ViewResponse = {
	credentials?: boolean;
	view?: ReceivingChecklistView | null;
	error?: string;
};

type Props = {
	domainId: string;
	provider: "resend" | "ses";
	/** Reports whether the provider is fully ready (null while unknown). */
	onReady?: (ready: boolean | null) => void;
};

/** Checklist and setup button for receiving through Resend or Amazon SES. */
export default function ReceivingProviderConfig({ domainId, provider, onReady }: Props) {
	const { t } = useLanguage();
	const queryClient = useQueryClient();
	const saved = useSetupSnapshot();
	const [seed] = useState(() => receivingSeed(saved, provider));
	const [credentials, setCredentials] = useState<boolean | null>(seed?.credentials ?? null);
	const [view, setView] = useState<ViewResponse["view"]>(seed?.view ?? null);
	const [loading, setLoading] = useState(!seed);
	// `recheck` asks the provider again instead of taking the saved answer.
	const [reload, setReload] = useState({ count: 0, recheck: false });
	// Latched after the first load, so later reloads keep what is on screen.
	const [settled, setSettled] = useState(!!seed);
	const [credentialsLoaded, setCredentialsLoaded] = useState(() => (provider === "ses" ? !!awsSeed(saved) : !!saved));
	const onCredentialsLoaded = useCallback(() => setCredentialsLoaded(true), []);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");

	useRememberSetup(`${provider}-receiving-view`, view);

	useEffect(() => {
		let active = true;
		requestJson<ViewResponse & { keyConfigured?: boolean }>(`/api/domains/${domainId}/receiving/${provider}${reload.recheck ? "?recheck=true" : ""}`, "GET")
			.then((data) => {
				if (!active) return;
				// The domain's row shows the same checklist.
				queryClient.setQueryData(["receiving-status", domainId, provider], data);
				// Resend has no separate credentials call: the key is the first step of its checklist.
				const keyStep = data.view?.steps.find((step) => step.key === "key");
				setCredentials(provider === "resend" && keyStep ? keyStep.ok : (data.credentials ?? true));
				setView(data.view ?? null);
				setError(data.error ?? "");
			})
			.catch((err) => { if (active) setError(err instanceof Error ? err.message : t("domains.providerUnreachable")); })
			.finally(() => { if (active) { setLoading(false); setSettled(true); } });
		return () => { active = false; };
	}, [domainId, provider, reload]);

	useEffect(() => { if (!loading) onReady?.(view ? view.ready : credentials === false ? false : null); }, [loading, view, credentials, onReady]);

	const refresh = useCallback((recheck = false) => { setLoading(true); setReload((value) => ({ count: value.count + 1, recheck })); }, []);

	async function setup() {
		setBusy(true);
		setError("");
		try {
			const done = await runReceivingSetup(domainId, provider);
			if (done) toast.success(t("domains.setupFinished"));
			refresh();
		} catch (err) {
			setError(err instanceof Error ? err.message : t("domains.setupFailed"));
		} finally { setBusy(false); }
	}

	const needsSetup = !!view && !view.ready;
	const isResend = provider === "resend";
	// Resend's later steps depend on receiving being enabled for the domain.
	const resendDisabled = isResend && view?.steps.find((step) => step.key === "domain")?.ok === false;
	return (
		<ProviderSetupGate ready={settled && credentialsLoaded}>
			{provider === "ses"
				? <AwsCredentialsPanel domainId={domainId} need="receiving" onLoaded={onCredentialsLoaded} onChanged={(configured) => { setCredentials(configured); refresh(); }} />
				: (
					<ul className="space-y-2">
						<ResendKeyRow configured={credentials} onLoaded={onCredentialsLoaded} onChanged={(configured) => { setCredentials(configured); refresh(); }} onError={setError} />
					</ul>
				)}
			{credentials && (
				<ul className="space-y-2 border-t border-line pt-3">
					{loading && !view && <li className="list-none text-sm text-neutral-500">{t("domains.checking")}</li>}
					{view?.steps.filter((step) => provider !== "resend" || step.key !== "key").map((step) => (
						<StatusRow
							key={step.key}
							ok={step.ok}
							title={step.label}
							className={resendDisabled ? "opacity-40" : ""}
						>
							{step.detail ?? (step.ok ? t("domains.ok") : t("domains.notSetUp"))}
						</StatusRow>
					))}
				</ul>
			)}
			{credentials && view?.restrictedKey && <p className="text-xs text-neutral-500">{t("domains.restrictedKey", { webhook: "\u0001" }).split("\u0001").flatMap((part, index) => index === 0 ? [part] : [<code key={index}>email.received</code>, part])}</p>}
			{/* Also the only way to retry when the provider could not be read. */}
			{credentials && !view?.restrictedKey && (
				<div className="flex flex-wrap items-center justify-between gap-2">
					{!isResend && <p className="text-xs text-neutral-500">{t("domains.sesReceivingHint")}</p>}
					<span className="ml-auto flex gap-2">
						<Button size="sm" variant="outline" className="bg-white px-5" disabled={busy || loading} onClick={() => refresh(true)}>{loading ? t("domains.checking") : t("aws.recheck")}</Button>
						{needsSetup && <Button size="sm" className="px-5" disabled={busy || loading} onClick={() => void setup()}>{busy ? t("domains.working") : t("domains.setup")}</Button>}
					</span>
				</div>
			)}
			{error && <p role="alert" className="text-xs text-red-600">{error}</p>}
		</ProviderSetupGate>
	);
}
