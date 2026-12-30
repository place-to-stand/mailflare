"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Ban, Folder, Forward, Inbox, Pencil, Plus, ShieldAlert, Trash2 } from "@mailflare/plugin-sdk/host/components/icons";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { useSelectedMailbox } from "@mailflare/plugin-sdk/host/components/mailbox-provider";
import { SettingsPage, SettingsSection, type SettingsCrumb } from "@mailflare/plugin-sdk/host/components/settings/settings-page";
import { Badge } from "@mailflare/plugin-sdk/host/components/ui/badge";
import { Button } from "@mailflare/plugin-sdk/host/components/ui/button";
import { Skeleton } from "@mailflare/plugin-sdk/host/components/ui/skeleton";
import { Switch } from "@mailflare/plugin-sdk/host/components/ui/switch";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Panel, Select, Table, TableAction, Tooltip } from "@mailflare/plugin-sdk/host/design-system";
import { useDomainRouting } from "@mailflare/plugin-sdk/host/components/settings/domain-routing/domain-routing";
import { describeRule, formatLastMatched } from "@mailflare/plugin-sdk/host/components/settings/domain-routing/utils";
import { useCurrentUser } from "@mailflare/plugin-sdk/host/hooks/use-current-user";
import { canManageDomains } from "@mailflare/plugin-sdk/host/lib/auth/admin";
import { fetchAdminRoutingDomains } from "../../(admin)/routing/utils";
import { useInboxRules } from "./inbox-rules";
import { getRuleFieldLabel, getRuleOperatorLabel } from "./inbox-rules-utils";

type RuleRow = {
	key: string;
	icon: typeof Inbox;
	name: string;
	detail?: string;
	when: string;
	action: string;
	disabled?: boolean;
	enabled?: boolean;
	onToggle?: () => void;
	onEdit: () => void;
	onDelete: () => void;
};

/**
 * Every rule in one table: domain rules (block, then catch-all and forwarding) and the selected inbox's rules,
 * for one domain at a time, with a column that says when each one runs.
 */
export function RulesTable({ crumbs }: { crumbs: SettingsCrumb[] }) {
	const { t } = useLanguage();
	const { selectedMailbox, mailboxes } = useSelectedMailbox();
	const currentUser = useCurrentUser();
	const [pickedDomainId, setPickedDomainId] = useState("");
	// Someone who manages domains may pick any of them; everyone else picks among the domains of their inboxes.
	const managed = useQuery({
		queryKey: ["admin-routing-domains"],
		queryFn: fetchAdminRoutingDomains,
		enabled: !!currentUser && canManageDomains(currentUser),
	});
	const domains = [...new Map([...mailboxes.map((mailbox) => ({ id: mailbox.domainId, hostname: mailbox.hostname })), ...(managed.data?.domains ?? [])].map((item) => [item.id, item])).values()];
	const selectedDomain = domains.find((item) => item.id === (pickedDomainId || selectedMailbox?.domainId)) ?? domains[0];
	const domain = useDomainRouting(selectedDomain);
	const inbox = useInboxRules();

	const inboxAddress = selectedMailbox ? `${selectedMailbox.localPart}@${selectedMailbox.hostname}` : "";
	// Inbox rules belong to the selected inbox, so they show only under its domain.
	const showInbox = !!selectedDomain && selectedMailbox?.domainId === selectedDomain.id;
	const loading = domain.loading || inbox.rules.isLoading;
	const error = domain.remove.error ?? domain.toggle.error ?? (inbox.remove.isError ? inbox.remove.error : null);

	const ICONS = { store: Inbox, forward: Forward, reject: Ban } as const;
	const domainRow = (rule: (typeof domain.blockRules)[number]): RuleRow => {
		const description = describeRule(rule, domain.mailboxes, domain.hostname, t);
		return {
			key: `domain:${rule.id}`,
			icon: ICONS[rule.action],
			name: rule.name || description,
			detail: [rule.name ? description : "", t("routing.activity", { count: rule.matchCount, last: formatLastMatched(rule.lastMatchedAt, t) })].filter(Boolean).join(" · "),
			when: t("rules.whenArrival"),
			action: rule.action === "reject" ? t("routing.action.reject") : rule.action === "forward" ? t("routing.action.forward") : t("routing.action.store"),
			disabled: !rule.enabled,
			enabled: rule.enabled,
			onToggle: () => domain.toggle.mutate({ rule }),
			onEdit: () => domain.openEdit(rule),
			onDelete: () => domain.remove.mutate(rule.id),
		};
	};
	const inboxRow = (rule: (typeof inbox.ruleList)[number]): RuleRow => {
		const condition = rule.matchField === "mail_type"
			? getRuleFieldLabel(rule.matchField, t)
			: `${getRuleFieldLabel(rule.matchField, t)} ${getRuleOperatorLabel(rule.matchOperator, t)} ${rule.matchValue || rule.pattern}`;
		return {
			key: `inbox:${rule.id}`,
			icon: rule.action === "forward" ? Forward : rule.action === "spam" ? ShieldAlert : rule.action === "trash" ? Trash2 : Folder,
			name: condition,
			when: t("rules.whenAfter"),
			action: inbox.getRuleDestinationLabel(rule),
			onEdit: () => inbox.openEditDialog(rule),
			onDelete: () => inbox.remove.mutate(rule.id),
		};
	};

	const rows: RuleRow[] = [
		...(domain.canManage ? [...domain.blockRules, ...domain.fallbackRules].map(domainRow) : []),
		...(showInbox ? inbox.ruleList.map(inboxRow) : []),
	];

	const actions = (
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button type="button" disabled={!domain.domainId && !showInbox}>
						<Plus className="h-4 w-4" />
						{t("rules.add")}
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					{domain.canManage && <DropdownMenuItem disabled={!domain.domainId} onSelect={domain.openCreate}>{t("rules.addDomainRule", { host: domain.hostname })}</DropdownMenuItem>}
					<DropdownMenuItem disabled={!showInbox || !inbox.mailboxId} onSelect={inbox.openCreateDialog}>{t("rules.addInboxRule", { address: inboxAddress })}</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
	);

	return (
		<SettingsPage
			sections
			crumbs={crumbs}
			actions={actions}
			headerActions={selectedDomain && (
				<Select variant="pill" aria-label={t("routingAdmin.domain")} value={selectedDomain.id} onChange={(event) => setPickedDomainId(event.target.value)}>
					{domains.map((item) => <option key={item.id} value={item.id}>{item.hostname}</option>)}
				</Select>
			)}
		>
		<SettingsSection bare>
		<section className="space-y-4">
			{error && <p role="alert" className="text-sm text-danger">{error.message}</p>}
			{loading ? (
				<Panel><Skeleton className="h-14 w-full rounded-xl" /></Panel>
			) : rows.length === 0 ? (
				<Panel><p className="text-sm text-fg-muted">{t("rules.none")}</p></Panel>
			) : (
				<Table>
					<thead>
						<tr>
							<th className="w-px"><span className="sr-only">{t("rules.column.action")}</span></th>
							<th>{t("rules.column.rule")}</th>
							<th>{t("rules.column.when")}</th>
							<th><span className="sr-only">{t("common.actions")}</span></th>
						</tr>
					</thead>
					<tbody>
						{rows.map((row) => {
							const Icon = row.icon;
							const summary = `${row.name} · ${row.action}`;
							return (
								<tr key={row.key} className="group">
									<td className="w-px">
										<Tooltip label={summary}>
											<span role="img" tabIndex={0} aria-label={summary} className="flex">
												<Icon className="h-4 w-4 text-fg-muted" aria-hidden="true" />
											</span>
										</Tooltip>
									</td>
									<td>
										<span className="flex flex-wrap items-center gap-2 break-words font-medium text-fg">
											{row.name}
											{row.disabled && <Badge variant="secondary">{t("routing.disabled")}</Badge>}
										</span>
										{row.detail && <span className="block text-xs text-fg-muted">{row.detail}</span>}
									</td>
									<td className="text-fg-muted">{row.when}</td>
									<td className="w-px whitespace-nowrap text-right">
										<span className="inline-flex items-center gap-3">
											{/* Hidden until the row is hovered or focused; always shown on touch screens. */}
											<span className="inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100">
												<TableAction label={t("rules.update")} name={row.name} onClick={row.onEdit}><Pencil className="h-4 w-4" /></TableAction>
												<TableAction label={t("rules.delete")} name={row.name} onClick={row.onDelete}><Trash2 className="h-4 w-4" /></TableAction>
											</span>
											{/* Inbox rules have no switch; the space keeps the buttons in line. */}
											{row.onToggle ? <Switch size="sm" checked={!!row.enabled} onCheckedChange={row.onToggle} aria-label={`${t("routing.enableRule")}: ${row.name}`} /> : <span aria-hidden="true" className="w-7" />}
										</span>
									</td>
								</tr>
							);
						})}
					</tbody>
				</Table>
			)}
			{domain.dialogs}
			{inbox.dialogs}
		</section>
		</SettingsSection>
		</SettingsPage>
	);
}
