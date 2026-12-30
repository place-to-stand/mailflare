import type { MouseEvent } from "react";
import { cn } from "@/lib/utils";
import { Label } from "../primitives/label";
import { Switch } from "../primitives/switch";
import { InfoHint } from "./info-hint";
import type { FieldProps, SettingRowProps, SwitchRowProps } from "./types";

/**
 * Label, control and optional hint, stacked.
 *
 * @example
 * <Field label="Title" htmlFor="template-title"><Input id="template-title" /></Field>
 */
export function Field({ label, htmlFor, hint, spacing = "sm", children, className }: FieldProps) {
	return (
		<div className={cn(spacing === "sm" ? "space-y-1.5" : "space-y-2", className)}>
			<Label htmlFor={htmlFor}>{label}</Label>
			{children}
			{hint && <p className="text-sm text-fg-muted">{hint}</p>}
		</div>
	);
}

/**
 * One setting as two columns: label and description on the left, the control on the right, both top-aligned.
 * Stacks on small screens. Rows in a column are separated by a divider.
 *
 * @example
 * <SettingRow label="Link lifetime" htmlFor="days" description="Days a link works."><Input id="days" /></SettingRow>
 */
export function SettingRow({ label, htmlFor, description, info, wide = false, children, className }: SettingRowProps) {
	return (
		<div data-setting-block="" data-setting-row="" className={cn("grid items-start gap-x-8 gap-y-2 py-4 first:pt-0 last:pb-0 md:grid-cols-2", className)}>
			<div className="space-y-1">
				<div className="flex items-center gap-1">
					<Label htmlFor={htmlFor}>{label}</Label>
					{info && <InfoHint text={info} />}
				</div>
				{description && <p className="text-sm text-fg-muted">{description}</p>}
			</div>
			<div className={cn("flex md:justify-end [&>:not([role=switch])]:w-full", !wide && "[&>:not([role=switch])]:max-w-64")}>{children}</div>
		</div>
	);
}

/**
 * One on/off setting on a single line: label left, small switch right, centred. The whole row dims on hover and a click
 * anywhere on it flips the switch; the info icon only shows its text.
 *
 * @example
 * <SwitchRow id="log-sent" label="Email sent" info="Logs every email sent." checked={on} onCheckedChange={setOn} />
 */
export function SwitchRow({ id, label, info, checked, onCheckedChange, disabled, className }: SwitchRowProps) {
	const flip = (event: MouseEvent<HTMLDivElement>) => {
		const target = event.target as Element;
		// The switch, its label and the info icon handle their own clicks; a tooltip's clicks arrive from outside the row.
		if (disabled || !event.currentTarget.contains(target) || target.closest("button, label")) return;
		onCheckedChange(!checked);
	};
	return (
		<div data-setting-block="" data-setting-row="" onClick={flip} className={cn("flex items-center justify-between gap-4 py-3 transition-opacity first:pt-0 last:pb-0", !disabled && "cursor-pointer hover:opacity-60", className)}>
			<div className="flex min-w-0 items-center gap-1">
				<Label htmlFor={id} className={disabled ? undefined : "cursor-pointer"}>{label}</Label>
				{info && <InfoHint text={info} />}
			</div>
			<Switch id={id} size="sm" checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} />
		</div>
	);
}
