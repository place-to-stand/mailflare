import { Fragment } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ListRow } from "@/components/ui/list";
import { TableAction } from "@/design-system";
import { cn } from "@/lib/utils";
import { AlertTriangle, Check, ChevronRight, Star, Trash2 } from "@/components/icons";
import DomainFavicon from "./DomainFavicon";
import type { DomainItemCardProps } from "./types";
import { defaultReceivingCopy } from "./platform-utils";
import { useDomainChecks } from "./use-domain-checks";
import { providerName, useMailProviders } from "./use-mail-providers";

/** Badge colour for a provider status; neutral while it is unknown. */
function statusVariant(ready: boolean | null) {
  return ready === null ? "secondary" : ready ? "success" : "warning";
}

function StatusIcon({ ok, className }: { ok: boolean; className?: string }) {
  if (ok) return <Check className={cn(className, "text-green-600")} />;
  return <AlertTriangle className={cn(className, "text-amber-500")} />;
}

export default function DomainItemCard({
  item,
  dns,
  platform,
  removing,
  onRemove,
  onKeep,
  canSetPrimary = false,
  onSetPrimary,
  settingPrimary = false,
}: DomainItemCardProps) {
  const { t } = useLanguage();
  const { provider, mailOff, routingOk, checks } = useDomainChecks(item, dns, platform);
  const providers = useMailProviders();
  // Resend and SES have their own readiness checks; any other connector plugin is named by its connector.
  const viaConnector = !["none", "cloudflare", "smtp", "resend", "ses"].includes(item.sendingProvider);
  const nameOf = (id: string) => (id === "ses" ? "Amazon SES" : id === "resend" ? "Resend" : providerName(providers, id));

  return (
    <ListRow className="group relative items-start gap-4 max-md:rounded-none max-md:border-b max-md:border-neutral-100 max-md:px-0 max-md:py-4 max-md:last:border-b-0">
      {/* Covers the row, so a click anywhere opens the domain; the buttons sit above it. */}
      <Link href={`/domains/${encodeURIComponent(item.hostname)}`} aria-label={item.hostname} className="absolute inset-0 rounded-[inherit]" />
      <DomainFavicon hostname={item.hostname} />

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 truncate text-sm font-semibold text-neutral-900">
            {item.hostname}
          </span>
          {item.isPrimary && <Badge variant="outline" className="shrink-0 px-1.5 py-0">{t("domains.badge.primary")}</Badge>}
          {item.sendAs && <Badge variant="secondary" className="shrink-0 px-1.5 py-0">{t("domains.badge.sendAs")}</Badge>}
        </div>

          {item.pendingDeletion && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="warning">{t("domains.badge.pendingDelete")}</Badge>
              <span className="text-xs text-fg-muted">
                {item.pendingDeletion.started
                  ? t("domains.removalRunning")
                  : t("domains.removalDate", { date: new Date(item.pendingDeletion.deleteAfter).toLocaleDateString() })}
              </span>
              {(!item.pendingDeletion.started || item.pendingDeletion.error) && (
                <Button type="button" variant="outline" size="sm" className="relative z-10" disabled={removing} onClick={() => onKeep(item)}>
                  {t("domains.keepDomain")}
                </Button>
              )}
              {item.pendingDeletion.error && <p className="w-full text-xs text-danger">{item.pendingDeletion.error}</p>}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Badge
              variant={item.status === "active" ? "success" : "warning"}
              className="gap-1"
            >
              <StatusIcon ok={item.status === "active"} className="h-3 w-3" />
              {item.status === "active" ? t("dns.status.active") : item.status === "pending" ? t("dns.status.pending") : item.status}
            </Badge>
            {mailOff ? null : item.receivingProvider === "cloudflare" ? (
              <Badge
                variant={routingOk ? "success" : "warning"}
                className="gap-1"
              >
                <StatusIcon ok={routingOk} className="h-3 w-3" />
                {platform.runtime === "cloudflare" ? t("domains.badge.routing") : t("domains.badge.receivingVia", { provider: t(defaultReceivingCopy(platform).titleKey) })}
              </Badge>
            ) : item.receivingProvider === "none" ? (
              <Badge variant="secondary" className="gap-1 opacity-50">
                {t("domains.badge.sendingOnly")}
              </Badge>
            ) : (
              <Badge variant={statusVariant(provider.receivingReady)} className="gap-1">
                {provider.receivingReady !== null && <StatusIcon ok={provider.receivingReady} className="h-3 w-3" />}
                {t("domains.badge.receivingVia", { provider: nameOf(item.receivingProvider) })}
              </Badge>
            )}
            {mailOff ? null : item.sendingProvider === "resend" || item.sendingProvider === "ses" || viaConnector ? (
              <Badge variant={statusVariant(provider.sendingReady)} className="gap-1">
                {provider.sendingReady !== null && <StatusIcon ok={provider.sendingReady} className="h-3 w-3" />}
                {t("domains.badge.sendingVia", { provider: nameOf(item.sendingProvider) })}
              </Badge>
            ) : item.sendingProvider === "none" ? (
              <Badge variant="secondary" className="gap-1 opacity-50">
                {t("domains.badge.receivingOnly")}
              </Badge>
            ) : (
              <Badge
                variant={item.sendingEnabled ? "success" : "warning"}
                className="gap-1"
              >
                <StatusIcon ok={item.sendingEnabled} className="h-3 w-3" />
                {t("domains.badge.sending")}
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {(mailOff ? [] : checks).map((check, index) => (
              <Fragment key={check.id}>
                {index > 0 && <span className="text-neutral-300">|</span>}
                <span className="flex items-center gap-1 text-neutral-500" title={check.title}>
                  <span>{check.label}</span>
                  <StatusIcon ok={check.ok} className="h-3.5 w-3.5" />
                </span>
              </Fragment>
            ))}
          </div>
      </div>

      <div className="flex shrink-0 items-center gap-1 self-center">
        {!item.pendingDeletion && (
          <div className="relative z-10 flex items-center gap-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100">
            {canSetPrimary && (
              <TableAction label={t("domains.setPrimary")} name={item.hostname} disabled={item.isPrimary || settingPrimary} className="disabled:opacity-40" onClick={() => onSetPrimary(item)}>
                <Star className="h-4 w-4" />
              </TableAction>
            )}
            <TableAction label={t("domains.removeDomain")} name={item.hostname} disabled={removing} onClick={() => onRemove(item)}>
              <Trash2 className="h-4 w-4" />
            </TableAction>
          </div>
        )}
        <ChevronRight aria-hidden="true" className="h-4 w-4 text-fg-muted" />
      </div>
    </ListRow>
  );
}
