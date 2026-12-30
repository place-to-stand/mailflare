"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "@/components/icons";
import { AppIcon, Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger, Tooltip } from "@/design-system";
import { cn } from "@/lib/utils";
import type { AdminAppNavItemProps } from "./admin-app-nav-types";
import { NavItem } from "./components-nav";
import { useSectionOpen } from "./nav-section-header";
import { useSidebar } from "./sidebar-state";

/** An app in the admin menu: its logo and name, opening its only settings screen or unfolding the list of them. */
export function AdminAppNavItem({ id, label, image, links, single, searching }: AdminAppNavItemProps) {
	const pathname = usePathname();
	const { minimal } = useSidebar();
	const [open, toggle] = useSectionOpen(`mailflare:nav:admin-section-open:${id}`);
	const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
	const containsActive = links.some((link) => isActive(link.href));

	if (single) return <NavItem link={{ href: links[0].href, label, image }} />;

	// The icon rail has no room for a list, so the logo opens it as a menu.
	if (minimal) {
		return (
			<DropdownMenu modal={false}>
				<Tooltip label={label} placement="right" className="mx-auto">
					<DropdownMenuTrigger asChild>
						<Button variant="ghost" size="icon" aria-label={label} className={cn("mx-auto h-8 w-10 rounded-full hover:bg-line/60 max-md:min-h-11", containsActive && "bg-accent-selected hover:bg-accent-selected")}>
							<AppIcon src={image} className="size-5 md:size-4.5" />
						</Button>
					</DropdownMenuTrigger>
				</Tooltip>
				<DropdownMenuContent side="right" align="start">
					<DropdownMenuLabel>{label}</DropdownMenuLabel>
					{links.map((link) => (
						<DropdownMenuItem key={link.href} asChild>
							<Link href={link.href} aria-current={isActive(link.href) ? "page" : undefined} className={cn(isActive(link.href) && "font-semibold")}>{link.label}</Link>
						</DropdownMenuItem>
					))}
				</DropdownMenuContent>
			</DropdownMenu>
		);
	}

	const expanded = searching || open;
	return (
		<div>
			<Button
				variant="ghost"
				size="icon"
				onClick={toggle}
				aria-expanded={expanded}
				className={cn("h-8 w-full justify-start gap-4 rounded-l-none rounded-r-full pl-7 pr-3 text-sm font-normal text-fg-body hover:bg-line/60 max-md:min-h-11 max-md:text-base", containsActive && "font-semibold")}
			>
				<AppIcon src={image} className="size-5 shrink-0 md:size-4.5" />
				<span className="min-w-0 flex-1 truncate text-left">{label}</span>
				<ChevronDown aria-hidden="true" className={cn("size-3.5 shrink-0 text-fg-muted transition-transform", expanded && "rotate-180")} />
			</Button>
			{expanded && (
				<ul>
					{links.map((link, index) => {
						const active = isActive(link.href);
						return (
							<li key={link.href} className="relative">
								<Link
									href={link.href}
									prefetch={true}
									aria-current={active ? "page" : undefined}
									className={cn("flex h-8 items-center rounded-r-full pl-16 pr-3 text-sm transition-colors max-md:min-h-11 max-md:text-base md:pl-15.5", active ? "bg-accent-selected font-semibold text-fg-body dark:text-on-fill" : "text-fg-secondary hover:bg-line/60")}
								>
									<span className="truncate">{link.label}</span>
								</Link>
								{/* The line runs from the first dot to the last, under the middle of the logo. */}
								{links.length > 1 && <span aria-hidden="true" className={cn("pointer-events-none absolute left-9.5 w-px -translate-x-1/2 bg-line-strong md:left-9.25", index === 0 ? "top-1/2" : "top-0", index === links.length - 1 ? "bottom-1/2" : "bottom-0")} />}
								<span aria-hidden="true" className={cn("pointer-events-none absolute left-9.5 top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full md:left-9.25", active ? "bg-accent" : "bg-line-strong")} />
							</li>
						);
					})}
				</ul>
			)}
		</div>
	);
}
