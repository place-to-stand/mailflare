"use client";

import { useEffect, useState } from "react";
import { Alert } from "@mailflare/plugin-sdk/ui";
import { OTHER_PROVIDER, PROVIDERS } from "../server/providers";
import { AccountTypeSelect } from "./account-type-select";
import { AddAccountForm } from "./add-account-form";
import { MissingSettings, type Missing } from "./missing-settings";
import { call, useText } from "./api";

/**
 * On "Add another account". By default the page's own sign-in form stays; another account type shows its sign-in
 * right here (`onExternal` tells the page to hide its form) and is added to the current login.
 */
export default function ProviderPicker({ onExternal }: { onExternal: (external: boolean) => void }) {
	const t = useText();
	const [provider, setProvider] = useState("");
	const [mainDomain, setMainDomain] = useState("");
	const [missing, setMissing] = useState<Missing[]>([]);
	const [problem, setProblem] = useState("");
	const [off, setOff] = useState(false);
	const [microsoft, setMicrosoft] = useState(false);

	useEffect(() => {
		call<{ mainDomain: string | null; missing: Missing[]; microsoft: boolean }>("")
			.then((data) => {
				setMainDomain(data.mainDomain ?? "");
				setMissing(data.missing);
				setMicrosoft(data.microsoft);
			})
			.catch((error: Error & { status?: number }) => {
				// The app is switched off: no choice to offer. Any other failure is shown once a type is picked.
				if (error.status === 404) setOff(true);
				else setProblem(error.message);
			});
	}, []);

	if (off) return null;

	return (
		<div className="mb-5 space-y-5">
			<AccountTypeSelect
				id="account-type"
				value={provider}
				onChange={(event) => {
					setProvider(event.target.value);
					onExternal(!!event.target.value);
				}}
			>
				<option value="">{mainDomain ? t("defaultDomain", { domain: mainDomain }) : t("default")}</option>
				{PROVIDERS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
				<option value={OTHER_PROVIDER}>{t("other")}</option>
			</AccountTypeSelect>
			{provider && (
				<>
					<MissingSettings missing={missing} />
					{problem && <Alert tone="danger" role="alert">{problem}</Alert>}
					<AddAccountForm key={provider} provider={provider} disabled={missing.length > 0} microsoft={microsoft} onAdded={() => window.location.assign("/")} />
				</>
			)}
		</div>
	);
}
