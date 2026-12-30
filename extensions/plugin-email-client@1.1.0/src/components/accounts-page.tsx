"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Button, confirmDestructive, PageHeader, Panel, Select, Spinner } from "@mailflare/plugin-sdk/ui";
import { INTERVALS, OTHER_PROVIDER, PROVIDERS } from "../server/providers";
import type { AccountView } from "../server/accounts";
import { AccountTypeSelect } from "./account-type-select";
import { AddAccountForm } from "./add-account-form";
import { MissingSettings, type Missing } from "./missing-settings";
import { announceChange, call, useText } from "./api";

export default function AccountsPage() {
	const t = useText();
	const [accounts, setAccounts] = useState<AccountView[] | null>(null);
	const [missing, setMissing] = useState<Missing[]>([]);
	const [provider, setProvider] = useState("gmail");
	const [error, setError] = useState("");
	const [busy, setBusy] = useState("");
	const [microsoft, setMicrosoft] = useState(false);

	const load = useCallback(async () => {
		const data = await call<{ accounts: AccountView[]; missing: Missing[]; microsoft: boolean }>("");
		setAccounts(data.accounts);
		setMissing(data.missing);
		setMicrosoft(data.microsoft);
	}, []);

	// Why a Microsoft sign-in that just came back here did not work.
	useEffect(() => {
		const reason = document.cookie.split("; ").find((item) => item.startsWith("email_client_error="));
		if (!reason) return;
		setError(decodeURIComponent(reason.slice(reason.indexOf("=") + 1)));
		document.cookie = "email_client_error=; Path=/; Max-Age=0";
	}, []);

	useEffect(() => {
		load().catch((failure: Error) => setError(failure.message));
	}, [load]);

	async function act(key: string, work: () => Promise<unknown>) {
		setBusy(key);
		setError("");
		try {
			await work();
		} catch (failure) {
			setError((failure as Error).message);
		} finally {
			setBusy("");
			await load().catch(() => undefined);
		}
	}

	async function remove(account: AccountView) {
		if (!(await confirmDestructive({ title: t("removeTitle", { email: account.email }), message: t("removeText"), confirmLabel: t("remove") }))) return;
		await act(`remove-${account.id}`, async () => {
			while ((await call<{ remaining: number }>(`/${account.id}`, "DELETE")).remaining > 0);
			announceChange(true);
		});
	}

	return (
		<div className="mx-auto w-full max-w-2xl space-y-6 p-6">
			<PageHeader title={t("title")} description={t("intro")} />
			<MissingSettings missing={missing} />
			{error && <Alert tone="danger" role="alert">{error}</Alert>}
			{accounts === null && !error && <Spinner />}
			{accounts?.map((account) => (
				<Panel key={account.id} className="space-y-3">
					<div>
						<p className="font-medium text-fg">{account.email}</p>
						<p className="text-sm text-fg-muted">{account.lastSyncedAt ? t("lastChecked", { when: new Date(account.lastSyncedAt).toLocaleString() }) : t("never")}</p>
					</div>
					{account.lastError && <Alert tone="danger">{account.lastError}</Alert>}
					<div className="flex flex-wrap items-center gap-2">
						<Select
							aria-label={t("interval")}
							value={account.intervalMinutes}
							onChange={(event) => void act(account.id, () => call(`/${account.id}`, "PATCH", { intervalMinutes: Number(event.target.value) }))}
						>
							{INTERVALS.map((minutes) => <option key={minutes} value={minutes}>{t("every", { n: minutes })}</option>)}
						</Select>
						<Button variant="outline" size="sm" disabled={!!busy} onClick={() => void act(`check-${account.id}`, async () => { await call(`/${account.id}`, "POST"); announceChange(); })}>
							{busy === `check-${account.id}` && <Spinner size="sm" />}
							{t("checkNow")}
						</Button>
						<Button variant="ghost" size="sm" disabled={!!busy} onClick={() => void remove(account)}>
							{busy === `remove-${account.id}` ? t("removing") : t("remove")}
						</Button>
					</div>
				</Panel>
			))}
			<Panel>
				<div className="space-y-4">
					<h2 className="text-lg font-medium text-fg">{t("add")}</h2>
					<AccountTypeSelect id="account-provider" value={provider} onChange={(event) => setProvider(event.target.value)}>
						{PROVIDERS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
						<option value={OTHER_PROVIDER}>{t("other")}</option>
					</AccountTypeSelect>
					<AddAccountForm key={provider} provider={provider} disabled={missing.length > 0} microsoft={microsoft} onAdded={async () => {
						announceChange(true);
						await load();
					}} />
				</div>
			</Panel>
		</div>
	);
}
