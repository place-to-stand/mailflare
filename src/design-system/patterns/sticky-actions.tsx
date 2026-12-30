"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { StickyContext } from "../primitives/sticky-context";
import type { StickyActionsProps } from "./types";

/**
 * Controls at the right of the page title that stay at the top while the page scrolls, on the same line as
 * `StickyPageTitle`. A `Select variant="pill"` inside gets shorter once stuck. Put it before the `PageHeader`,
 * inside a `relative` element that holds the whole page. On phones it is a normal row.
 *
 * @example
 * <div className="relative"><StickyActions><Select variant="pill">…</Select></StickyActions><PageHeader title="Sending" />…</div>
 */
export function StickyActions({ children, className }: StickyActionsProps) {
	const [stuck, setStuck] = useState(false);
	const [marker, setMarker] = useState<HTMLSpanElement | null>(null);

	// The marker leaving the screen is the moment the controls start sticking.
	useEffect(() => {
		if (!marker) return;
		const observer = new IntersectionObserver(([entry]) => setStuck(!entry.isIntersecting));
		observer.observe(marker);
		return () => observer.disconnect();
	}, [marker]);

	return (
		<StickyContext.Provider value={stuck}>
			<span ref={setMarker} aria-hidden="true" className="pointer-events-none absolute top-5 h-px w-px" />
			<div className="sticky top-1 z-30 mt-6 h-0 max-md:static max-md:h-auto">
				<div className={cn("absolute right-0 top-0 flex gap-2 max-md:static max-md:flex-wrap max-md:justify-end", className)}>{children}</div>
			</div>
		</StickyContext.Provider>
	);
}
