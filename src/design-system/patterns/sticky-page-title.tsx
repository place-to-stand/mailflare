"use client";

import { useEffect, useState } from "react";

/**
 * Small title that sticks to the top of the scroll container `root` once the page's `h1` has scrolled out of it.
 * Render it as the first child of `root`. Hidden on phones, where the top bar already names the page.
 *
 * @example
 * <main ref={setMain}><StickyPageTitle root={main} />{children}</main>
 */
export function StickyPageTitle({ root }: { root: HTMLElement | null }) {
	const [title, setTitle] = useState("");

	useEffect(() => {
		if (!root) return;
		function update() {
			const heading = root!.querySelector("h1");
			const passed = heading && heading.getBoundingClientRect().bottom <= root!.getBoundingClientRect().top;
			setTitle(passed ? (heading.textContent ?? "") : "");
		}
		update();
		root.addEventListener("scroll", update, { passive: true });
		// A new page replaces the heading without a scroll event.
		const observer = new MutationObserver(update);
		observer.observe(root, { childList: true, subtree: true });
		return () => {
			root.removeEventListener("scroll", update);
			observer.disconnect();
		};
	}, [root]);

	return (
		<div aria-hidden="true" className="sticky top-0 z-20 h-0 max-md:hidden">
			{title && (<div className="mx-auto max-w-admin relative">
				<div className=" bg-background pb-3 pt-1 relative z-10">
					<p className="truncate text-base font-medium text-fg">{title}</p>
				</div>

				<div className="pointer-events-none absolute inset-x-0 top-full h-4 bg-linear-to-b from-background to-transparent" />
			</div>
			)}
		</div>
	);
}
