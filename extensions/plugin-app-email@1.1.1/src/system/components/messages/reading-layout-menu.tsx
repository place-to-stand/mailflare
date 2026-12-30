"use client";

import clsx from "clsx";
import { createContext, useContext, type ReactNode } from "react";
import { Info, MoreVerticalOutline } from "@mailflare/plugin-sdk/host/components/icons";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { Tooltip } from "@mailflare/plugin-sdk/host/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, Preview, Switch, ToolbarButton } from "@mailflare/plugin-sdk/host/design-system";
import { useReadingLayout } from "@mailflare/plugin-sdk/host/components/messages/use-two-column-reading";
import { setPreviewMode, usePreviewMode } from "./preview-mode";

/** What the reader's header shows after its last button. Null keeps it in the list's header. */
export const ReaderHeaderEndContext = createContext<ReactNode>(null);

export function useReaderHeaderEnd() {
	return useContext(ReaderHeaderEndContext);
}

export function ReadingLayoutMenu() {
	const { t } = useLanguage();
	const [readingLayout, setReadingLayout] = useReadingLayout();
	const previewMode = usePreviewMode();
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<ToolbarButton label={t("common.quickSettings")} icon={<MoreVerticalOutline size={16} weight="fill" />} />
			</DropdownMenuTrigger>
			<DropdownMenuContent variant="raised" align="end">
				<DropdownMenuLabel>{t("settings.reading.title")}</DropdownMenuLabel>
				<div className="flex gap-1">
					{(["rows", "columns", "split"] as const).map((layout) => {
						const current = readingLayout === layout;
						return (
							<Tooltip key={layout} label={t(`settings.reading.${layout}`)}>
								<DropdownMenuItem onSelect={() => setReadingLayout(layout)} aria-label={t(`settings.reading.${layout}`)} aria-current={current} className="p-1">
									<span aria-hidden="true" className={clsx("block h-12 w-18 overflow-hidden rounded-lg border-2", current ? "border-accent" : "border-transparent")}>
										<Preview layout={layout} />
									</span>
								</DropdownMenuItem>
							</Tooltip>
						);
					})}
				</div>
				<DropdownMenuSeparator />
				{/* The whole row toggles and the menu stays open; the switch only shows the state. */}
				<DropdownMenuItem
					role="menuitemcheckbox"
					aria-checked={previewMode}
					aria-description={t("list.previewModeHint")}
					onSelect={(event) => { event.preventDefault(); setPreviewMode(!previewMode); }}
				>
					<span>{t("list.previewMode")}</span>
					<Tooltip label={t("list.previewModeHint")}>
						<span className="flex text-fg-muted"><Info size={16} aria-hidden="true" /></span>
					</Tooltip>
					<Switch size="sm" checked={previewMode} onCheckedChange={() => undefined} tabIndex={-1} aria-hidden="true" className="pointer-events-none ml-auto" />
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
