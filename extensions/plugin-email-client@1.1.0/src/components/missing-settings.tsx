"use client";

import { Alert } from "@mailflare/plugin-sdk/ui";
import { useText } from "./api";

export type Missing = "key" | "keyInvalid" | "database";

const TEXT = { key: "missingKey", keyInvalid: "invalidKey", database: "missingDatabase" } as const;

export function MissingSettings({ missing }: { missing: Missing[] }) {
	const t = useText();
	if (!missing.length) return null;
	return (
		<Alert tone="warning" role="status">
			{missing.map((item) => <p key={item}>{t(TEXT[item])}</p>)}
		</Alert>
	);
}
