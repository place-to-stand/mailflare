import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { ColumnTable, SectionHeading, type TableColumn } from "@mailflare/plugin-sdk/host/design-system";
import type { DmarcRecentReport, DmarcStats } from "./types";
import { percent, reportStatusKey } from "./dmarc-utils";
import { formatEventDate } from "./utils";

type TableProps<Row> = { title: string; columns: TableColumn<Row>[]; rows: Row[]; rowKey: (row: Row) => string; empty: string };

/** A titled `ColumnTable`. */
export function Table<Row>({ title, ...table }: TableProps<Row>) {
	const { t } = useLanguage();
	return <section className="space-y-3">
		<SectionHeading level={3} title={title} />
		<ColumnTable {...table} label={title} menuLabel={t("deliverability.simple.reports.columns")} />
	</section>;
}

/** The latest report mails and what became of them; shared by the DMARC and TLS tabs. */
export function RecentReports({ reports }: { reports: DmarcRecentReport[] }) {
	const { t } = useLanguage();
	return <Table title={t("dmarc.recent.title")} rows={reports} rowKey={(row) => row.id} empty={t("dmarc.recent.empty")} columns={[
		{ key: "received", label: t("dmarc.col.received"), cell: (row) => formatEventDate(row.receivedAt) },
		{ key: "reporter", label: t("dmarc.col.reporter"), cell: (row) => row.reporterOrg ?? "" },
		{ key: "messages", label: t("dmarc.col.messages"), right: true, cell: (row) => row.messageCount.toLocaleString() },
		{ key: "status", label: t("dmarc.col.status"), cell: (row) => <span title={row.error ?? undefined}>{t(`dmarc.status.${reportStatusKey(row.status, row.receivedAt)}`)}</span> },
	]} />;
}

export function DmarcTables({ stats }: { stats: DmarcStats }) {
	const { t } = useLanguage();
	return <>
		<Table title={t("dmarc.sources.title")} rows={stats.sources} rowKey={(row) => row.sourceIp} empty={t("dmarc.sources.empty")} columns={[
			{ key: "ip", label: t("dmarc.col.ip"), className: "font-mono text-xs", cell: (row) => row.sourceIp },
			{ key: "host", label: t("dmarc.col.host"), hidden: true, cell: (row) => row.sourceHost ?? "" },
			{ key: "reporters", label: t("dmarc.col.reporters"), right: true, hidden: true, cell: (row) => row.reporters },
			{ key: "messages", label: t("dmarc.col.messages"), right: true, cell: (row) => row.messages.toLocaleString() },
			{ key: "passRate", label: t("dmarc.col.passRate"), right: true, cell: (row) => `${percent(row.passMessages, row.messages)}%` },
			{ key: "dkimRate", label: t("dmarc.col.dkimRate"), right: true, hidden: true, cell: (row) => `${percent(row.dkimMessages, row.messages)}%` },
			{ key: "spfRate", label: t("dmarc.col.spfRate"), right: true, hidden: true, cell: (row) => `${percent(row.spfMessages, row.messages)}%` },
			{ key: "worst", label: t("dmarc.col.worst"), cell: (row) => t(`dmarc.worst.${row.worstDisposition}`) },
		]} />
		<Table title={t("dmarc.reporters.title")} rows={stats.reporters} rowKey={(row) => row.reporterOrg} empty={t("dmarc.reporters.empty")} columns={[
			{ key: "reporter", label: t("dmarc.col.reporter"), cell: (row) => row.reporterOrg },
			{ key: "reports", label: t("dmarc.col.reports"), right: true, cell: (row) => row.reports },
			{ key: "messages", label: t("dmarc.col.messages"), right: true, cell: (row) => row.messages.toLocaleString() },
			{ key: "passRate", label: t("dmarc.col.passRate"), right: true, cell: (row) => `${percent(row.passMessages, row.messages)}%` },
		]} />
		<RecentReports reports={stats.recentReports} />
	</>;
}
