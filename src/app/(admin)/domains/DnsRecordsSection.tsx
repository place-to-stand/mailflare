import { useState } from "react";
import { ChevronDown, RefreshCw } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button, DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/design-system";
import { cn } from "@/lib/utils";
import DnsRecordTable from "./DnsRecordTable";
import { SECTION, SECTION_TILE, StatusBadge } from "./status-row";
import { readDnsMode, readSectionOpen, writeDnsMode, writeSectionOpen } from "./utils";
import type { DnsMode, DnsRecordsSectionProps } from "./types";

/** The domain's records under a header that opens and closes them, shaped like the mail direction sections. */
export default function DnsRecordsSection({ records, hostname, storageKey, automatic, recheck }: DnsRecordsSectionProps) {
	const { t } = useLanguage();
	const ok = records.every((record) => record.status === "verified");
	const [chosenOpen, setChosenOpen] = useState(() => readSectionOpen(storageKey));
	// Closed once everything is in place, until the user chooses otherwise.
	const open = chosenOpen ?? !ok;
	const [mode, setMode] = useState<DnsMode>(() => readDnsMode(storageKey));
	const showTable = !automatic || mode === "custom";
	const modes: { id: DnsMode; title: string }[] = [
		{ id: "automatic", title: t("domains.dnsAutomatic") },
		{ id: "custom", title: t("domains.dnsCustom") },
	];
	const modeTitle = modes.find((item) => item.id === mode)?.title;

	const recheckButton = (
		<Button size="sm" variant="outline" className="rounded-full bg-surface px-3 text-sm" disabled={recheck.busy} onClick={recheck.run}>
			<RefreshCw className={cn("h-4 w-4", recheck.busy && "animate-spin")} />
			{recheck.busy ? t("domains.checking") : t("domains.recheckDns")}
		</Button>
	);

	function pick(next: DnsMode) {
		writeDnsMode(storageKey, next);
		setMode(next);
		writeSectionOpen(storageKey, true);
		setChosenOpen(true);
	}

	function toggle() {
		writeSectionOpen(storageKey, !open);
		setChosenOpen(!open);
	}

	return (
		<section className={SECTION}>
			<div className={cn(SECTION_TILE, "flex items-center justify-between gap-3 transition-colors duration-300 has-[>button:active]:bg-surface-muted has-[>button:active]:duration-0")}>
				<Button type="button" variant="ghost" aria-expanded={open} onClick={toggle} className="h-auto min-w-0 flex-1 justify-start gap-3 p-0 text-left hover:bg-transparent">
					<StatusBadge ok={ok} circle />
					<span data-section-label="" className="min-w-0 flex-1 font-medium text-fg">{t("domains.dnsRecords")}</span>
					{!automatic && <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", open && "rotate-180")} />}
				</Button>
				{automatic && (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button type="button" variant="ghost" className="h-auto shrink-0 gap-1 p-0 text-sm font-medium text-fg hover:bg-transparent" aria-label={`${t("domains.dnsRecords")}: ${modeTitle}`}>
								{modeTitle}
								<ChevronDown className="h-4 w-4" />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent>
							{modes.map((item) => (
								<DropdownMenuCheckboxItem key={item.id} checked={item.id === mode} onCheckedChange={(checked) => { if (checked) pick(item.id); }}>
									{item.title}
								</DropdownMenuCheckboxItem>
							))}
						</DropdownMenuContent>
					</DropdownMenu>
				)}
			</div>
			<div hidden={!open} className={SECTION_TILE}>
				{showTable ? (
					<>
						<DnsRecordTable hostname={hostname} records={records} />
						<div className="mt-3 flex justify-end">{recheckButton}</div>
					</>
				) : (
					<div className="flex flex-wrap items-center justify-between gap-3">
						<p className="text-sm text-fg-muted">
							{automatic.missing > 0 ? t("domains.recordsMissing", { count: automatic.missing }) : t(ok ? "domains.dnsAllSet" : "domains.dnsNothingToSetUp")}
						</p>
						<div className="ml-auto flex flex-wrap gap-2">
							{recheckButton}
							{automatic.missing > 0 && (
								<Button size="sm" className="text-sm" disabled={automatic.busy} onClick={automatic.run}>
									{automatic.busy ? t("domains.settingUp") : t("domains.dnsSetupAll")}
								</Button>
							)}
						</div>
					</div>
				)}
			</div>
		</section>
	);
}
