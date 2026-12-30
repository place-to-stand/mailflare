"use client";

import { useState, type ReactNode } from "react";
import { Check, Pencil, X } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Input } from "@/components/ui/input";
import { IconButton } from "@/design-system";
import { StatusRow } from "./status-row";
import type { CredentialRowProps } from "./types";

/** One credential as a status card: its input, and a save button once something was typed. */
export default function CredentialRow({ ok, label, envName, value, savedText, placeholder, secret, list, fromEnvironment = false, editing, busy, onChange, onSave, extra, hint, hintTone, showEmpty, inputLabel, info, note, resetValue = "", badge, surface }: CredentialRowProps): ReactNode {
	const { t } = useLanguage();
	const [focused, setFocused] = useState(false);
	// An existing value reads as text until clicked.
	const showText = (!!savedText || !!showEmpty) && !focused && !editing;
	// A `showEmpty` row stays in edit mode until saved or cancelled, not just until the input loses focus.
	const inline = !!showEmpty && !showText && !fromEnvironment;
	const cancel = () => { onChange(resetValue); setFocused(false); };
	const commit = () => {
		setFocused(false);
		if (value.trim().toLowerCase() === resetValue.toLowerCase()) onChange(resetValue);
		else onSave();
	};
	return (
		<StatusRow
			ok={ok}
			hint={hint}
			hintTone={hintTone}
			badge={badge}
			surface={surface}
			title={info ? <span className="flex items-center gap-1">{label}{info}</span> : label}
			action={inline ? (
				<>
					<IconButton aria-label={t("domains.saveCredential", { label })} title={t("domains.saveCredential", { label })} disabled={busy} onClick={commit}>
						<Check className="h-4 w-4" />
					</IconButton>
					<IconButton aria-label={t("common.cancel")} title={t("common.cancel")} disabled={busy} onClick={cancel}>
						<X className="h-4 w-4" />
					</IconButton>
				</>
			) : editing ? (
				<IconButton aria-label={t("domains.saveCredential", { label })} title={t("domains.saveCredential", { label })} disabled={busy} onClick={onSave}>
					<Check className="h-4 w-4" />
				</IconButton>
			) : extra}
		>
			{fromEnvironment ? t("domains.setFromEnv", { name: envName ?? "" }) : showText ? (
				<span className="inline-flex max-w-full items-center gap-1">
					{savedText ? <span className="min-w-0 truncate">{savedText}</span> : <em className="text-fg-subtle">{t("domains.emptyValue")}</em>}
					<IconButton aria-label={t("domains.editCredential", { label })} title={t("domains.editCredential", { label })} disabled={busy} onClick={() => setFocused(true)}>
						<Pencil className="h-3.5 w-3.5" />
					</IconButton>
				</span>
			) : (
				<span className="inline-flex max-w-full items-center gap-2">
					{inputLabel && <span className="shrink-0">{inputLabel}</span>}
					<Input
						autoFocus={focused}
						onBlur={() => { if (!showEmpty) setFocused(false); }}
						type={secret ? "password" : "text"}
						autoComplete="off"
						list={list}
						aria-label={label}
						placeholder={placeholder}
						value={value}
						disabled={busy}
						onChange={(event) => onChange(event.target.value)}
						onKeyDown={(event) => {
							if (event.key === "Enter" && (editing || inline)) { event.preventDefault(); if (inline) commit(); else { setFocused(false); onSave(); } }
							if (event.key === "Escape") cancel();
						}}
						className="w-64 max-w-full bg-surface"
					/>
				</span>
			)}
			{note}
		</StatusRow>
	);
}
