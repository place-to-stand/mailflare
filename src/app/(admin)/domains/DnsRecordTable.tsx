import type { ReactNode } from "react";
import toast from "react-hot-toast";
import { AlertTriangle, Check, Clock1 } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button, Table, Tooltip } from "@/design-system";
import { cn } from "@/lib/utils";
import { relativeRecordName, sortDnsRecords } from "./dns-record-utils";
import type { DnsTableRecord } from "./types";

function RecordStatusIcon({ status }: { status: string }) {
	const text = status.replace(/_/g, " ");
	const label = text.charAt(0).toUpperCase() + text.slice(1);
	return (
		<Tooltip label={label}>
			<span role="img" aria-label={label} tabIndex={0} className="flex">
				{status === "verified" ? <Check className="h-3.5 w-3.5 text-green-600" />
					: status === "pending" ? <Clock1 className="h-3.5 w-3.5 text-amber-500" />
					: <AlertTriangle className="h-3.5 w-3.5 text-red-600" />}
			</span>
		</Tooltip>
	);
}

export default function DnsRecordTable({ records, hostname, className }: { records: DnsTableRecord[]; hostname: string; className?: string }) {
	const { t } = useLanguage();

	async function copy(value: string) {
		try {
			await navigator.clipboard.writeText(value);
			toast.success(t("common.copied"));
		} catch {
			toast.error(t("source.couldNotCopy"));
		}
	}

	const copyCell = (text: string, label: ReactNode = text) => (
		<Tooltip label={t("common.clickToCopy")}>
			<Button
				variant="ghost"
				size="icon"
				className="h-auto w-auto min-w-0 items-start justify-start whitespace-normal break-all rounded p-0 text-left text-xs font-normal"
				onClick={() => void copy(text)}
			>
				{label}
			</Button>
		</Tooltip>
	);

	const sorted = sortDnsRecords(records, hostname);
	// Mail routing records have a priority of their own, so they get their own table.
	const groups = [
		{ mx: false, rows: sorted.filter((record) => record.type !== "MX") },
		{ mx: true, rows: sorted.filter((record) => record.type === "MX") },
	].filter((group) => group.rows.length > 0);

	return (
		<div className={cn("space-y-6", className)}>
			{groups.map(({ mx, rows }) => {
				// The button column only takes room when a record still needs setting up.
				const hasSetup = rows.some((record) => record.setup);
				return (
					<Table divided stickyHeader key={mx ? "mx" : "other"} className={cn("table-fixed", mx && "border-t-2 border-line")}>
						<thead>
							<tr>
								<th className="w-10"><span className="sr-only">{t("accounts.colStatus")}</span></th>
								<th className="w-20">{t("mailboxes.type")}</th>
								<th className="w-1/4">{t("common.name")}</th>
								<th>{t("rules.valueLabel")}</th>
								{mx && <th className="w-24">{t("routing.priority")}</th>}
								{hasSetup && <th className="w-28" />}
							</tr>
						</thead>
						<tbody className="text-xs text-fg-muted">
							{rows.map((record) => {
								const name = relativeRecordName(record.name, hostname);
								return (
									<tr key={`${record.type}-${record.name}-${record.value}`}>
										<td>{record.status && <RecordStatusIcon status={record.status} />}</td>
										<td className="font-medium text-fg">{record.type}</td>
										<td>{copyCell(name)}</td>
										<td>{record.value ? copyCell(record.value) : "—"}</td>
										{mx && <td>{record.priority ?? "—"}</td>}
										{hasSetup && (
											<td>
												<span className="flex justify-end">
													{record.setup && (
														<Button variant="outline" size="sm" disabled={record.setup.busy} title={record.setup.title} onClick={record.setup.run}>
															{record.setup.label}
														</Button>
													)}
												</span>
											</td>
										)}
									</tr>
								);
							})}
						</tbody>
					</Table>
				);
			})}
		</div>
	);
}
