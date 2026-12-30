"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import toast from "react-hot-toast";
import { EyeOff, RefreshCw } from "@/components/icons";
import { useLanguage } from "@/components/language-provider";
import { SectionRowSkeleton } from "@/components/page-skeletons";
import { Button, EmptyState, alertDialog } from "@/design-system";
import { cn } from "@/lib/utils";
import { requestJson } from "../api";
import DomainDnsDetails from "../DomainDnsDetails";
import DomainDnsSkeleton from "../DomainDnsSkeleton";
import DomainFavicon from "../DomainFavicon";
import { defaultPlatform } from "../platform-utils";
import type { DnsStatusSummary, Domain, DomainPlatform } from "../types";
import { useDomainChecks } from "../use-domain-checks";
import { useDomainDns } from "../use-domain-dns";
import { useDomainList } from "../use-domain-list";

function DomainTitle({ hostname, actions }: { hostname: string; actions?: ReactNode }) {
	return (
		<div className="mb-8 mt-6 flex min-w-0 flex-wrap items-center gap-3">
			<DomainFavicon hostname={hostname} className="h-8 w-8" />
			<h1 className="min-w-0 flex-1 truncate text-2xl font-medium text-fg md:text-3xl">{hostname}</h1>
			{actions}
		</div>
	);
}

export default function DomainPage() {
	const { t } = useLanguage();
	const params = useParams<{ domain: string }>();
	const hostname = decodeURIComponent(params.domain);
	const { data, isLoading } = useDomainList();
	const domain = data?.domains.find((item) => item.hostname === hostname);

	return (
		<div>
			{!domain && <DomainTitle hostname={hostname} />}
			{isLoading && <SectionRowSkeleton />}
			{data && !domain && <EmptyState>{t("domains.none")}</EmptyState>}
			{domain && <DomainSetup key={domain.id} domain={domain} summary={data?.dns?.[domain.id]} platform={data?.platform ?? defaultPlatform} />}
		</div>
	);
}

function DomainSetup({ domain, summary, platform }: { domain: Domain; summary?: DnsStatusSummary; platform: DomainPlatform }) {
	const { t } = useLanguage();
	const queryClient = useQueryClient();
	const { mailOff, incomplete } = useDomainChecks(domain, summary, platform);
	const dns = useDomainDns(domain.id);
	const ignored = !!domain.dnsCheckIgnored;
	const ignoreCheck = useMutation({
		mutationFn: (next: boolean) => requestJson(`/api/domains/${domain.id}`, "PATCH", { dnsCheckIgnored: next }),
		onSuccess: (_, next) => toast.success(t(next ? "domains.checkIgnored" : "domains.checkNotIgnored")),
		onSettled: () => queryClient.invalidateQueries({ queryKey: ["domains"] }),
		onError: (error) => void alertDialog(error.message),
	});

	return (
		<div>
			<DomainTitle hostname={domain.hostname} actions={<div className="flex flex-wrap justify-end gap-2">
				{!domain.pendingDeletion && (incomplete || ignored) && (
					<Button variant="outline" size="sm" className="rounded-full bg-surface px-3 text-sm" disabled={ignoreCheck.isPending} onClick={() => ignoreCheck.mutate(!ignored)}>
						<EyeOff className="h-4 w-4" />
						{ignored ? t("domains.stopIgnoringCheck") : t("domains.ignoreCheck")}
					</Button>
				)}
				<Button variant="outline" size="sm" className="rounded-full bg-surface px-3 text-sm" disabled={dns.recheck.isPending} onClick={() => dns.recheck.mutate(domain.id)}>
					<RefreshCw className={cn("h-4 w-4", dns.recheck.isPending && "animate-spin")} />
					{dns.recheck.isPending ? t("domains.checking") : t("domains.recheckDns")}
				</Button>
			</div>} />
			{dns.view.data ? (
				<DomainDnsDetails
					domain={domain}
					dns={dns.view.data.dns}
					mailOff={mailOff}
					platform={platform}
					onRecheck={() => dns.recheck.mutateAsync(domain.id)}
					recheckVersion={dns.recheckVersion}
					onSendingProviderChange={dns.changeSendingProvider}
					sendingProviderBusy={dns.sendingBusy}
					sendingProviderMessage={dns.sendingMessage}
					onReceivingProviderChange={dns.changeReceivingProvider}
					receivingProviderBusy={dns.receivingBusy}
					receivingProviderMessage={dns.receivingMessage}
					onDnsChanged={dns.refreshDns}
					onSetup={dns.setupDns}
					setupRecord={dns.setupRecord}
					setupMessage={dns.setupMessage}
				/>
			) : dns.view.error ? (
				<p role="alert" className="text-sm text-danger">{dns.view.error.message}</p>
			) : (
				<DomainDnsSkeleton />
			)}
		</div>
	);
}
