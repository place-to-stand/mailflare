"use client";

import { useState } from "react";
import { ChevronDown, Minus } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { Button, DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/design-system";
import { cn } from "@/lib/utils";
import { SECTION, SECTION_TILE, StatusBadge } from "./status-row";
import type { ProviderSectionProps } from "./types";
import { readSectionOpen, writeSectionOpen } from "./utils";

/** One mail direction: a status header with a service dropdown, then the selected service's setup. */
export default function ProviderSection<T extends string>({ title, ok, value, options, disabled, onChange, cleanups, error, storageKey, inline, children }: ProviderSectionProps<T>) {
	const { t } = useLanguage();
	const selected = options.find((option) => option.id === value);
	const selectedTitle = selected?.title ?? t("domains.notSelected");
	const choices = [...options.map(({ id, title }) => ({ id, title })), { id: "none" as const, title: t("domains.notSelected") }];
	const [chosenOpen, setChosenOpen] = useState(() => readSectionOpen(storageKey));
	// Decided by the first known status and then kept, so finishing a setup does not close it mid-use.
	const [defaultOpen, setDefaultOpen] = useState<boolean | null>(null);
	if (defaultOpen === null && ok !== null) setDefaultOpen(!ok);
	const open = chosenOpen ?? defaultOpen ?? true;

	function toggle() {
		writeSectionOpen(storageKey, !open);
		setChosenOpen(!open);
	}

	// A newly picked service starts from its own default, so its setup is not hidden by an old choice.
	function pick(next: T | "none") {
		writeSectionOpen(storageKey, null);
		setChosenOpen(null);
		setDefaultOpen(null);
		onChange(next);
	}

	const mark = ok === null ? (
		<Minus weight="fill" className="h-5 w-5 shrink-0 text-fg-muted" />
	) : (
		<span title={t(ok ? "domains.setUp" : "domains.needsSetup")} className="flex shrink-0"><StatusBadge ok={ok} circle /></span>
	);
	const label = <span data-section-label="" className="min-w-0 font-medium text-fg">{title}</span>;

	return (
		<section className={SECTION}>
			<div className={cn(SECTION_TILE, "flex items-center justify-between gap-3 transition-colors duration-300 has-[>button:active]:bg-surface-muted has-[>button:active]:duration-0")}>
				{inline ? (
					// One status needs no body: it sits beside the label.
					<div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
						{mark}
						{label}
						<div className="flex min-w-0 flex-wrap items-center gap-2 font-medium text-fg-muted">{inline}</div>
					</div>
				) : (
					<Button type="button" variant="ghost" aria-expanded={open} onClick={toggle} className="h-auto min-w-0 flex-1 justify-start gap-3 whitespace-normal p-0 text-left hover:bg-transparent">
						{mark}
						{label}
					</Button>
				)}
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button type="button" variant="ghost" className="h-auto shrink-0 gap-1 p-0 text-sm font-medium text-fg hover:bg-transparent" disabled={disabled} aria-label={`${title}: ${selectedTitle}`}>
							{selectedTitle}
							<ChevronDown className="h-4 w-4" />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent>
						{choices.map((choice) => (
							<DropdownMenuCheckboxItem
								key={choice.id}
								checked={choice.id === (selected?.id ?? "none")}
								onCheckedChange={(checked) => { if (checked) pick(choice.id as T | "none"); }}
							>
								<span className="font-medium text-fg">{choice.title}</span>
							</DropdownMenuCheckboxItem>
						))}
					</DropdownMenuContent>
				</DropdownMenu>
			</div>
			{/* Hidden rather than unmounted: the setup inside reports the status shown above. */}
			{selected && !inline && <div hidden={!open} className={SECTION_TILE}>{children}</div>}
			{error && <p role="alert" className={cn(SECTION_TILE, "text-danger")}>{error}</p>}
			{(open || inline) && cleanups.map((cleanup) => (
				<div key={cleanup.title} className={cn(SECTION_TILE, "flex flex-wrap items-center justify-between gap-2 text-fg-muted")}>
					<span>{t("domains.stillSetUp", { title: cleanup.title })}</span>
					<Button size="sm" variant="outline" className="bg-white" disabled={cleanup.busy || cleanup.disabled} onClick={cleanup.onClick}>
						{cleanup.busy ? t("domains.removing") : t("domains.cleanUp")}
					</Button>
				</div>
			))}
		</section>
	);
}
