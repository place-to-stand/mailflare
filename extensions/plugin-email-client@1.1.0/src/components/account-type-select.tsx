"use client";

import type { ReactNode } from "react";
import { Select, type SelectProps } from "@mailflare/plugin-sdk/ui";
import { useText } from "./api";

/** Full width and as tall as the inputs under it: the label inside on the left, the chosen type on the right. */
export function AccountTypeSelect({ children, ...props }: Pick<SelectProps, "id" | "value" | "onChange"> & { children: ReactNode }) {
	const t = useText();
	return (
		<Select
			{...props}
			containerClassName="flex h-10 w-full rounded-md shadow-sm shadow-neutral-200/50"
			className="text-sm [&>span:first-child]:flex [&>span:first-child]:justify-between [&>span:first-child]:gap-3"
			valuePrefix={<span className="text-fg-muted">{t("provider")}</span>}
		>
			{children}
		</Select>
	);
}
