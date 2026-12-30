"use client";

import { useState, type ReactNode } from "react";
import { Button, cn, Label, Panel, Switch } from "@mailflare/plugin-sdk/ui";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { useSelectedMailbox } from "@mailflare/plugin-sdk/host/components/mailbox-provider";
import { useChoice } from "./use-choice";
import { VIEWS } from "./views";

function Toggle({ id, label, detail, checked, disabled, onChange }: { id: string; label: ReactNode; detail?: string; checked: boolean; disabled: boolean; onChange: (next: boolean) => void }) {
	return (
		<div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
			<div className="min-w-0">
				<Label htmlFor={id}>{label}</Label>
				{detail && <p className="truncate text-xs text-fg-muted">{detail}</p>}
			</div>
			<Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
		</div>
	);
}

const PAGES = [
	{ id: "sections", title: "Unified sections" },
	{ id: "inboxes", title: "Inboxes" },
] as const;

export function UnifiedSettings() {
	const [pageId, setPageId] = useState<(typeof PAGES)[number]["id"]>("sections");
	const page = PAGES.find((item) => item.id === pageId) ?? PAGES[0];
	const { t } = useLanguage();
	const { mailboxes } = useSelectedMailbox();
	const { shown, sections, ready, save, failed } = useChoice(mailboxes);
	const inboxes = shown?.map((mailbox) => mailbox.id) ?? [];
	const views = sections ?? VIEWS.map((view) => view.href);

	return (
		<div className="flex flex-col gap-4 md:flex-row-reverse md:items-start">
			<nav aria-label="Unified inbox settings" className="flex gap-px md:sticky md:top-13 md:-mr-2 md:w-44 md:shrink-0 md:flex-col">
				{PAGES.map((item) => (
					<Button
						key={item.id}
						type="button"
						variant="ghost"
						aria-current={item.id === page.id ? "page" : undefined}
						onClick={() => setPageId(item.id)}
						className={cn("justify-start rounded-full", item.id === page.id && "bg-accent-selected")}
					>
						{item.title}
					</Button>
				))}
			</nav>
			<Panel padding="lg" className="min-w-0 flex-1">
				<div className="divide-y divide-line">
						{page.id === "sections" && VIEWS.map((view) => (
							<Toggle
								key={view.href}
								id={`unified-view-${view.href.slice(1)}`}
								label={t(view.labelKey)}
								checked={views.includes(view.href)}
								disabled={!ready}
								onChange={(next) => void save({ sections: next ? [...views, view.href] : views.filter((item) => item !== view.href) })}
							/>
						))}
						{page.id === "inboxes" && mailboxes.map((mailbox) => {
							const checked = inboxes.includes(mailbox.id);
							return (
								<Toggle
									key={mailbox.id}
									id={`unified-inbox-${mailbox.id}`}
									label={mailbox.displayName ?? mailbox.localPart}
									detail={`${mailbox.localPart}@${mailbox.hostname}`}
									checked={checked}
									// At least one stays on.
									disabled={!shown || (checked && inboxes.length === 1)}
									onChange={(next) => void save({ ids: next ? [...inboxes, mailbox.id] : inboxes.filter((item) => item !== mailbox.id) })}
								/>
							);
						})}
					</div>
			{failed && <p role="alert" className="pt-4 text-sm text-danger">Could not save. Try again.</p>}
			</Panel>
		</div>
	);
}
