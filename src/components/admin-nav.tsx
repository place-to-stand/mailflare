"use client";

import {
  Database,
  Home,
  Sparkles,
  Globe2,
  Activity,
  Settings,
  Palette,
  Users,
  KeyRound,
  Puzzle,
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { matchesAdminSearch } from "./admin-search-utils";
import { useLanguage } from "./language-provider";
import type { TranslationKey } from "@/lib/i18n/types";
import type { NavLink } from "./components-nav-types";
import { useCurrentUser } from "@/hooks/use-current-user";
import { maySee, useAppSettings, useGeneralSettingsApps } from "@/plugins/use-app-settings";
import { builtApps } from "@/plugins/generated-apps";
import { AdminAppNavItem } from "./admin-app-nav";
import type { AdminAppNavItemProps } from "./admin-app-nav-types";
import { adminAppItems } from "./admin-app-nav-utils";
import { useAdminPluginPages } from "@/plugins/plugin-slot";
import { NavItem } from "./components-nav";
import { NavSectionHeader, useSectionOpen } from "./nav-section-header";
import { SidebarFooter } from "./sidebar-footer";
import { SidebarHeader } from "./sidebar-header";
import { SidebarScaffold } from "./sidebar-scaffold";
import { useSidebar } from "./sidebar-state";

type AdminLinkPermission = "primary" | "domains" | "users";

type AdminNavLink = {
  href: string;
  labelKey: TranslationKey;
  icon: typeof Settings;
  permission?: AdminLinkPermission;
};

// `id` names a section for its remembered open/closed state; it is not shown.
type AdminSectionLinks = { id?: string; labelKey?: TranslationKey; links: AdminNavLink[] };

const coreSection: AdminSectionLinks = {
  // label: "Overview",
  links: [
    { href: "/admin", labelKey: "admin.nav.overview", icon: Home },
    { href: "/general", labelKey: "admin.nav.general", icon: Settings, permission: "primary" },
    { href: "/accounts", labelKey: "admin.nav.accounts", icon: Users },
    { href: "/domains", labelKey: "admin.nav.domains", icon: Globe2, permission: "domains" },
    { href: "/api-keys", labelKey: "admin.nav.apiKeys", icon: KeyRound, permission: "primary" },
  ],
};

const administrationSection: AdminSectionLinks = {
  id: "Administration",
  labelKey: "admin.nav.administration",
  links: [
    { href: "/agent", labelKey: "admin.nav.agent", icon: Sparkles, permission: "primary" },
    { href: "/updates", labelKey: "admin.nav.system", icon: Puzzle, permission: "primary" },
    { href: "/activity", labelKey: "admin.nav.activity", icon: Activity, permission: "primary" },
    { href: "/backups", labelKey: "admin.nav.backups", icon: Database, permission: "primary" },
    { href: "/branding", labelKey: "admin.nav.branding", icon: Palette, permission: "primary" },
  ],
};

function AdminSection({ id, label, links, apps = [], showDivider, minimal, searching }: { id?: string; label?: string; links: NavLink[]; apps?: AdminAppNavItemProps[]; showDivider: boolean; minimal: boolean; searching: boolean }) {
  const [open, toggle] = useSectionOpen(`mailflare:nav:admin-section-open:${id ?? ""}`);
  // Unlabelled sections have nothing to toggle; the icon rail always shows everything.
  const expanded = searching || minimal || !label || open;
  return (
    <section>
      {showDivider && <hr className="mx-6 mb-3 border-neutral-200/70" />}
      {!minimal && label && <NavSectionHeader label={label} open={open} onToggle={toggle} />}
      {expanded && (
        <div className="space-y-px">
          {links.map((link) => (
            <NavItem link={link} key={link.href} />
          ))}
          {apps.map((app) => (
            <AdminAppNavItem key={app.id} {...app} />
          ))}
        </div>
      )}
    </section>
  );
}

export function AdminNav({ className, query }: { className?: string; query: string }) {
  const { t } = useLanguage();
  const { minimal } = useSidebar();
  const user = useCurrentUser();
  const searching = query.trim() !== "";
  const appSettings = useAppSettings("admin");
  // The General screen holds nothing of its own: it is listed while an app release still has its switches there.
  const hasGeneral = useGeneralSettingsApps().length > 0;

  const pluginPages = useAdminPluginPages();

  // Each app comes below the API keys: its logo and name, with its screens and its plugins' in a list when it has more than one.
  const appItems = adminAppItems(appSettings.filter((entry) => maySee(entry, user)), user?.isPrimaryAdmin ? pluginPages : [], builtApps)
    .map((app): AdminAppNavItemProps => {
      const label = t(app.labelKey as TranslationKey);
      return {
        id: app.id,
        label,
        image: app.image,
        single: app.single,
        searching,
        links: [
          ...app.entries
            .filter((entry) => matchesAdminSearch(query, entry.target, [t(entry.label as TranslationKey), label], t, entry.search))
            .map((entry) => ({ href: entry.target, label: t(entry.label as TranslationKey) })),
          ...app.plugins
            .filter((plugin) => matchesAdminSearch(query, `/admin/plugins/${plugin.id}`, [plugin.title, label], t))
            .map((plugin) => ({ href: `/admin/plugins/${plugin.id}`, label: plugin.title })),
        ],
      };
    })
    .filter((app) => app.links.length > 0);
  const core = { ...coreSection, links: coreSection.links.filter((link) => hasGeneral || link.href !== "/general") };
  const sections = [core, administrationSection];

  const canSee = (link: AdminNavLink) => maySee({ permission: link.permission ?? "none" }, user);

  return (
    <SidebarScaffold className={className} header={<SidebarHeader href="/inbox" label={t("account.admin")} />} footer={<SidebarFooter />}>
      <div className={cn("space-y-4 md:pt-8", minimal && "space-y-2 pl-1")}>
        {sections.map((section, sectionIndex) => {
          const sectionLabel = section.labelKey ? t(section.labelKey) : undefined;
          const links = section.links
            .filter((link) => canSee(link) && matchesAdminSearch(query, link.href, [t(link.labelKey), sectionLabel ?? ""], t))
            .map(({ labelKey, permission: _permission, ...link }): NavLink => ({ ...link, label: t(labelKey) }));
          const apps = section === core ? appItems : [];
          if (links.length === 0 && apps.length === 0) return null;

          return (
            <AdminSection key={section.id ?? "core"} id={section.id} label={sectionLabel} links={links} apps={apps} showDivider={minimal && sectionIndex > 0} minimal={minimal} searching={searching} />
          );
        })}
      </div>
    </SidebarScaffold>
  );
}
