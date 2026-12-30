import type { ReactNode } from "react";
import { AlertTriangle, Check, CheckCircle2 } from "@/components/icons";
import { cn } from "@/lib/utils";

/** A domain section: its header and body are separate tiles, the outer corners large and the inner ones small. */
export const SECTION = "flex flex-col gap-1 overflow-clip rounded-3xl";
export const SECTION_TILE = "rounded-lg bg-surface p-6 text-sm [&_*]:text-sm! [&_[data-section-label]]:text-[15px]! [&_[data-hint]]:text-xs! [&_[data-status-row]~[data-status-row]]:border-t [&_[data-status-row]~[data-status-row]]:border-line [&_[data-status-row]~[data-status-row]]:pt-3";

/** The pass/fail mark, sized like the label beside it. Also part of the plugin SDK. */
export function StatusBadge({ ok, tone = "red", circle = false }: { ok: boolean; tone?: "red" | "neutral"; /** The larger, solid mark of a section's header. */ circle?: boolean }) {
	const Tick = circle ? CheckCircle2 : Check;
	// A section's header mark is larger and solid.
	const size = circle ? "h-5 w-5" : "h-3.5 w-3.5";
	const weight = circle ? "fill" : undefined;
	// Neutral marks an optional setting: an outlined triangle, never a solid one.
	const missingWeight = tone === "neutral" ? "bold" : weight;
	return ok
		? <Tick weight={weight} className={cn(size, "shrink-0 text-green-600")} />
		: <AlertTriangle weight={missingWeight} className={cn(size, "shrink-0", tone === "red" ? "text-amber-500" : "text-fg-muted")} />;
}

/**
 * A status line of a domain's setup: mark and label left, value and action right. Also part of the plugin SDK,
 * so `hint`, `badge` and `surface` stay for released plugins; Mailflare's own rows pass none of them.
 */
export function StatusRow({ ok, title, hint, hintTone, children, action, className, badge, surface }: { ok: boolean; title: ReactNode; hint?: string; hintTone?: "warning"; children?: ReactNode; action?: ReactNode; className?: string; /** Replace the pass/fail mark, for rows that are not simply right or wrong. */ badge?: ReactNode; /** Draw the row as its own card, for a row outside a section. */ surface?: string }) {
	return (
		<li data-status-row="" className={cn("flex list-none flex-wrap items-center justify-between gap-3 py-1 text-sm", surface && cn("rounded-xl px-4 py-3", surface), className)}>
			<span className="flex min-w-0 items-start gap-3">
				<span className="flex h-5 w-5 shrink-0 items-center justify-center">{badge ?? <StatusBadge ok={ok} />}</span>
				<span className="min-w-0">
					<span className="block font-medium text-fg">{title}</span>
					{hint && <span data-hint="" className={cn("block text-xs", hintTone === "warning" ? "text-warning" : "text-fg-muted")}>{hint}</span>}
				</span>
			</span>
			<span className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2 text-right">
				<span className="min-w-0 break-words font-medium text-fg-muted">{children}</span>
				{action}
			</span>
		</li>
	);
}
