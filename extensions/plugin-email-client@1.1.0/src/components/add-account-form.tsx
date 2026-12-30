"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, Input, Label, Select, Spinner } from "@mailflare/plugin-sdk/ui";
import { findProvider, OTHER_PROVIDER } from "../server/providers";
import { call, useText } from "./api";

function Field({ name, label, type = "text", required, defaultValue }: { name: string; label: string; type?: string; required?: boolean; defaultValue?: string | number }) {
	return (
		<div className="space-y-2">
			<Label htmlFor={`account-${name}`}>{label}</Label>
			<Input id={`account-${name}`} name={name} type={type} required={required} defaultValue={defaultValue} autoComplete="off" />
		</div>
	);
}

function ServerFields({ kind, title, port }: { kind: "imap" | "smtp"; title: string; port: number }) {
	const t = useText();
	return (
		<fieldset className="space-y-3">
			<legend className="text-sm font-medium text-fg">{title}</legend>
			<div className="grid gap-3 sm:grid-cols-3">
				<Field name={`${kind}Host`} label={t("host")} required />
				<Field name={`${kind}Port`} label={t("port")} type="number" defaultValue={port} required />
				<div className="space-y-2">
					<Label htmlFor={`account-${kind}Security`}>{t("security")}</Label>
					<Select id={`account-${kind}Security`} name={`${kind}Security`} defaultValue="tls">
						<option value="tls">TLS</option>
						<option value="starttls">STARTTLS</option>
					</Select>
				</div>
			</div>
		</fieldset>
	);
}

/** Address and password (and server names for "Other") for one account type. */
export function AddAccountForm({ provider, disabled, microsoft, onAdded }: { provider: string; disabled?: boolean; microsoft: boolean; onAdded: () => void | Promise<void> }) {
	const t = useText();
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);

	async function add(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = event.currentTarget;
		const data = new FormData(form);
		const value = (name: string) => String(data.get(name) ?? "");
		const server = (kind: string) => ({ host: value(`${kind}Host`), port: Number(value(`${kind}Port`)), security: value(`${kind}Security`) });
		setBusy(true);
		setError("");
		try {
			await call("", "POST", {
				provider,
				email: value("email"),
				password: value("password"),
				username: value("username"),
				displayName: value("displayName"),
				...(provider === OTHER_PROVIDER ? { imap: server("imap"), smtp: server("smtp") } : {}),
			});
			form.reset();
			await onAdded();
		} catch (failure) {
			setError((failure as Error).message);
		} finally {
			setBusy(false);
		}
	}

	if (findProvider(provider)?.oauth) {
		return (
			<div className="space-y-4">
				<p className="text-sm text-fg-muted">{t(microsoft ? "microsoftHint" : "missingMicrosoft")}</p>
				<Button type="button" className="w-full" disabled={disabled || !microsoft} onClick={() => window.location.assign("/api/email-client/oauth/microsoft/start")}>
					{t("microsoftSignIn")}
				</Button>
			</div>
		);
	}

	return (
		<form onSubmit={(event) => void add(event)} className="space-y-4">
			<Field name="email" label={t("email")} type="email" required />
			<Field name="password" label={t("password")} type="password" required />
			<p className="text-sm text-fg-muted">{t("passwordHint")}</p>
			<Field name="displayName" label={t("name")} />
			{provider === OTHER_PROVIDER && (
				<>
					<Field name="username" label={t("username")} />
					<ServerFields kind="imap" title={t("incoming")} port={993} />
					<ServerFields kind="smtp" title={t("outgoing")} port={465} />
				</>
			)}
			{error && <Alert tone="danger" role="alert">{error}</Alert>}
			<Button type="submit" className="w-full" disabled={disabled || busy}>
				{busy && <Spinner size="sm" />}
				{busy ? t("connecting") : t("connect")}
			</Button>
		</form>
	);
}
