"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { Badge, Button, confirmDestructive, Input, Panel, SectionHeading } from "@mailflare/plugin-sdk/host/design-system";
import type { SuppressionPage } from "./types";
import { addSuppression, confirmSuppression, deleteSuppression, fetchSuppressions, isOlderServer, PAGE_SIZE } from "./utils";

export function SuppressionList({ domainId }: { domainId: string }) {
	const { t } = useLanguage();
	const [query, setQuery] = useState("");
	const [offset, setOffset] = useState(0);
	const [page, setPage] = useState<SuppressionPage | null>(null);
	const [adding, setAdding] = useState(false);
	const [email, setEmail] = useState("");
	const [error, setError] = useState<string | null>(null);

	const load = useCallback(async (search: string) => {
		setError(null);
		try {
			setPage(await fetchSuppressions(domainId, { q: search, reason: "", offset }));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t("deliverability.loadFailed"));
		}
	}, [domainId, offset, t]);

	// Typing waits a moment so every keystroke is not a request; paging reloads straight away.
	useEffect(() => {
		const timer = setTimeout(() => void load(query), query ? 250 : 0);
		return () => clearTimeout(timer);
	}, [load, query]);

	async function run(action: () => Promise<void>, failure: string) {
		setError(null);
		try {
			await action();
			await load(query);
		} catch (cause) {
			setError(isOlderServer(cause) ? t("deliverability.simple.update") : cause instanceof Error ? cause.message : failure);
		}
	}

	async function remove(id: string, address: string) {
		if (!await confirmDestructive({ message: t("deliverability.removeConfirm", { email: address }), confirmLabel: t("deliverability.simple.blocked.unblock") })) return;
		await run(() => deleteSuppression(domainId, id), t("deliverability.removeFailed"));
	}

	function add(event: FormEvent) {
		event.preventDefault();
		void run(async () => {
			await addSuppression(domainId, email.trim());
			setEmail("");
			setAdding(false);
		}, t("deliverability.simple.blocked.addFailed"));
	}

	const total = page?.total ?? 0;
	return <Panel padding="md" className="space-y-3">
		<div className="flex items-center justify-between gap-3">
			<SectionHeading level={3} title={t("deliverability.simple.blocked.title")} />
			<Button type="button" variant="outline" size="sm" aria-expanded={adding} onClick={() => setAdding(!adding)}>{t("deliverability.simple.blocked.add")}</Button>
		</div>
		{adding && <form className="flex gap-2" onSubmit={add}>
			<Input type="email" required autoFocus aria-label={t("deliverability.col.address")} placeholder={t("deliverability.col.address")} value={email} onChange={(event) => setEmail(event.target.value)} />
			<Button type="submit" size="sm">{t("deliverability.simple.blocked.block")}</Button>
		</form>}
		{(total > PAGE_SIZE || query) && <Input type="search" aria-label={t("deliverability.search")} placeholder={t("deliverability.search")} value={query} onChange={(event) => { setQuery(event.target.value); setOffset(0); }} />}
		{error && <p role="alert" className="text-sm text-danger-strong">{error}</p>}
		{!page && !error && <p role="status" className="text-sm text-fg-muted">{t("deliverability.loading")}</p>}
		{page && page.items.length === 0 && <p className="text-sm text-fg-muted">{t("deliverability.simple.blocked.empty")}</p>}
		<ul className="divide-y divide-line-subtle">
			{page?.items.map((row) => <li key={row.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
				<span className="min-w-0 flex-1 break-all text-fg" title={row.detail ?? undefined}>{row.email}</span>
				<span className="text-fg-muted">{t(`deliverability.simple.reason.${row.reason}`)}</span>
				{!row.confirmed && <Badge variant="warning" title={t("deliverability.unconfirmedHint")}>{t("deliverability.unconfirmed")}</Badge>}
				{!row.confirmed && <Button type="button" variant="outline" size="sm" aria-label={`${t("deliverability.confirm")} ${row.email}`} onClick={() => void run(() => confirmSuppression(domainId, row.id), t("deliverability.confirmFailed"))}>{t("deliverability.confirm")}</Button>}
				<Button type="button" variant="outline" size="sm" aria-label={`${t("deliverability.simple.blocked.unblock")} ${row.email}`} onClick={() => void remove(row.id, row.email)}>{t("deliverability.simple.blocked.unblock")}</Button>
			</li>)}
		</ul>
		{page && total > PAGE_SIZE && <div className="flex items-center justify-end gap-3 text-sm text-fg-muted">
			<span>{t("deliverability.showing", { from: offset + 1, to: Math.min(offset + PAGE_SIZE, total), total })}</span>
			<Button type="button" variant="outline" size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>{t("deliverability.previous")}</Button>
			<Button type="button" variant="outline" size="sm" disabled={offset + PAGE_SIZE >= total} onClick={() => setOffset(offset + PAGE_SIZE)}>{t("deliverability.next")}</Button>
		</div>}
	</Panel>;
}
