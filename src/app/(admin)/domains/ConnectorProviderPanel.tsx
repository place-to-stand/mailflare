"use client";

import { useCallback, useState } from "react";
import toast from "react-hot-toast";
import { useLanguage } from "@/components/language-provider";
import { Alert, Button } from "@/design-system";
import { runReceivingSetup } from "./api";
import EnvProviderStatus from "./EnvProviderStatus";

type Props = {
	domainId: string;
	provider: string;
	direction: "sending" | "receiving";
	onStatus?: (ok: boolean | null) => void;
};

/**
 * Status and setup for a mail provider that comes from a connector plugin, one that has no screen of its own.
 * The connector answers the check; receiving can also run its setup.
 */
export default function ConnectorProviderPanel({ domainId, provider, direction, onStatus }: Props) {
	const { t } = useLanguage();
	const [round, setRound] = useState(0);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [ok, setOk] = useState<boolean | null>(null);
	const report = useCallback((value: boolean | null) => { setOk(value); onStatus?.(value); }, [onStatus]);

	async function setUp() {
		setBusy(true);
		setError("");
		try {
			if (await runReceivingSetup(domainId, provider)) {
				toast.success(t("domains.setupFinished"));
				setRound((value) => value + 1);
			}
		} catch (err) {
			setError(err instanceof Error ? err.message : t("domains.setupFailed"));
		} finally { setBusy(false); }
	}

	return (
		<div className="space-y-3">
			<EnvProviderStatus url={`/api/domains/${domainId}/provider-check?provider=${encodeURIComponent(provider)}&direction=${direction}&round=${round}`} onStatus={report} />
			{direction === "receiving" && ok === false ? (
				<div className="flex justify-end">
					<Button size="sm" onClick={() => void setUp()} disabled={busy}>{busy ? t("domains.working") : t("domains.setup")}</Button>
				</div>
			) : null}
			{error ? <Alert tone="danger" role="alert">{error}</Alert> : null}
		</div>
	);
}
