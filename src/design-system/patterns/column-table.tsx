"use client";

import { useState } from "react";
import { MoreHorizontal } from "@/components/icons";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "./dropdown-menu";
import { IconButton } from "./icon-button";
import { Table } from "./table";
import type { ColumnTableProps, TableColumn } from "./types";

const cellClass = <Row,>(column: TableColumn<Row>) => [column.right ? "text-right tabular-nums" : "", column.className ?? ""].join(" ").trim() || undefined;

/**
 * `Table` built from column definitions, one line per record. With more than three columns, a menu at the end of the
 * header shows or hides them; the first column always stays. Columns marked `hidden` start out of sight.
 *
 * @example
 * <ColumnTable label="Senders" menuLabel="Columns" rows={rows} rowKey={(row) => row.id} empty="No senders yet." columns={[{ key: "ip", label: "IP", cell: (row) => row.ip }]} />
 */
export function ColumnTable<Row>({ label, menuLabel, columns, rows, rowKey, empty }: ColumnTableProps<Row>) {
	const [shown, setShown] = useState(() => columns.filter((column) => !column.hidden).map((column) => column.key));
	const visible = columns.filter((column) => shown.includes(column.key));
	const menu = columns.length > 3;
	return (
		<Table aria-label={label} className="[&_td]:whitespace-nowrap">
			<thead>
				<tr>
					{visible.map((column) => <th key={column.key} scope="col" className={column.right ? "text-right" : undefined}>{column.label}</th>)}
					{menu && (
						<th className="w-px text-right">
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<IconButton aria-label={`${menuLabel}: ${label}`} className="-my-2"><MoreHorizontal className="h-4 w-4" /></IconButton>
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end">
									{columns.map((column, index) => (
										<DropdownMenuCheckboxItem
											key={column.key}
											disabled={index === 0}
											checked={shown.includes(column.key)}
											onSelect={(event) => event.preventDefault()}
											onCheckedChange={(on) => setShown((current) => (on ? [...current, column.key] : current.filter((key) => key !== column.key)))}
										>
											{column.label}
										</DropdownMenuCheckboxItem>
									))}
								</DropdownMenuContent>
							</DropdownMenu>
						</th>
					)}
				</tr>
			</thead>
			<tbody>
				{rows.map((row) => (
					<tr key={rowKey(row)}>
						{visible.map((column) => <td key={column.key} className={cellClass(column)}>{column.cell(row)}</td>)}
						{menu && <td />}
					</tr>
				))}
				{rows.length === 0 && <tr><td colSpan={visible.length + (menu ? 1 : 0)} className="text-center text-fg-muted">{empty}</td></tr>}
			</tbody>
		</Table>
	);
}
