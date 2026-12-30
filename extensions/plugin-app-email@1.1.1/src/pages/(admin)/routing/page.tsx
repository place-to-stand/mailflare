"use client";

import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { DomainRouting } from "@mailflare/plugin-sdk/host/components/settings/domain-routing/domain-routing";
import { fetchAdminRoutingDomains } from "./utils";
import { PageHeader, Select, Skeleton } from "@mailflare/plugin-sdk/host/design-system";

export default function RoutingPage() {
	const { t } = useLanguage();
	const [domainId, setDomainId] = useState("");
	const domains = useQuery({
		queryKey: ["admin-routing-domains"],
		queryFn: fetchAdminRoutingDomains,
	});
	const availableDomains = domains.data?.domains ?? [];
	const selectedDomain = availableDomains.find((domain) => domain.id === domainId) ?? availableDomains[0];

	const header = (actions?: ReactNode) => (
		<PageHeader title={t("routingAdmin.title")} description={t("routingAdmin.description")} actions={actions} />
	);

	if (selectedDomain) {
		const picker = (
			<Select
				variant="pill"
				aria-label={t("routingAdmin.domain")}
				value={selectedDomain.id}
				onChange={(event) => setDomainId(event.target.value)}
			>
				{availableDomains.map((domain) => (
					<option key={domain.id} value={domain.id}>
						{domain.hostname}
					</option>
				))}
			</Select>
		);
		return <DomainRouting key={selectedDomain.id} domain={selectedDomain} picker={picker} renderHeader={header} />;
	}

	return (
		<div>
			{header()}
			{domains.isLoading ? (
				<Skeleton className="h-10 w-full" />
			) : domains.isError ? (
				<p role="alert" className="text-sm text-danger">{domains.error.message}</p>
			) : (
				<p className="text-sm text-fg-muted">{t("routingAdmin.addDomainFirst")}</p>
			)}
		</div>
	);
}
