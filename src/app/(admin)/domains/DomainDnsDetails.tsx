import { useCallback, useState } from "react";
import { useLanguage } from "@/components/language-provider";
import { domainSetupRecords } from "./utils";
import DnsRecordsSection from "./DnsRecordsSection";
import { auditTableRecords, mergeDnsRecords, toDnsTableRecord } from "./dns-record-utils";
import { DnsRecordsContext } from "./dns-records-context";
import { SetupSnapshotContext } from "./setup-snapshot-context";
import CloudflareReceivingConfig from "./CloudflareReceivingConfig";
import ReceivingSetupSection from "./ReceivingSetupSection";
import SendingSetupSection from "./SendingSetupSection";
import { PluginSlot } from "@/plugins/plugin-slot";
import { sendsThroughCloudflare } from "./platform-utils";
import type { DnsAuthRecord, DnsRecordsPublisher, DnsTableRecord, DomainDnsDetailsProps } from "./types";

export default function DomainDnsDetails({
	mailOff = false,
	domain,
	dns,
	onSetup,
	setupRecord,
	setupMessage,
	onSendingProviderChange,
	sendingProviderBusy,
	sendingProviderMessage,
	onReceivingProviderChange,
	receivingProviderBusy,
	receivingProviderMessage,
	onDnsChanged,
	platform,
	onRecheck,
	recheckVersion,
}: DomainDnsDetailsProps) {
	const { t } = useLanguage();
	const audit = dns.audit;
	const [rechecking, setRechecking] = useState(false);
	const [published, setPublished] = useState<Record<string, DnsTableRecord[]>>({});
	const publish = useCallback<DnsRecordsPublisher>((source, records) => setPublished((current) => ({ ...current, [source]: records })), []);
	async function recheck() {
		setRechecking(true);
		// The page reports a failed recheck itself.
		try { await onRecheck(); } catch { /* reported */ } finally { setRechecking(false); }
	}
	const manual = domain.zoneId === "manual" && !domain.dnsSkipped;
	// Nothing can create records for these, so list them instead of offering a setup button.
	const byHand = domain.zoneId === "manual" && (!domain.dnsSkipped || !platform.managesDns);
	const setupRecords = domainSetupRecords(domain);
	const manualRecords = domain.zoneId === "manual"
		? dns.routing.missing.filter((record) => record.type === "MX" ? setupRecords.includes("mx") : !record.content?.startsWith("v=spf1") || setupRecords.includes("spf"))
		: [];
	const viaCloudflare = sendsThroughCloudflare(platform);
	const subdomain = dns.sendingSubdomain;
	const sendingOk = platform.mailer === "smtp" || (platform.mailer !== "none" && (subdomain ? dns.sendingEnabled : manual && domain.sendingEnabled));
	const sendingLabel = subdomain
		? t("domains.sendingFor", { name: subdomain.name, state: dns.sendingEnabled ? t("domains.enabled") : t("domains.disabled") })
		: manual
			? domain.sendingEnabled
				? t("domains.sendingConfigured")
				: t("domains.sendingNotConfigured")
			: t("domains.sendingNotSet");
	// A manual zone has no routing records to read, so the published MX decides.
	const byMx = domain.zoneId === "manual";
	const routingOk = byMx ? audit?.mx.status === "ok" : dns.routing.missing.length === 0 && (dns.routing.records.length > 0 || domain.routingEnabled);
	const routingLabel = byMx
		? t(audit?.mx.status === "ok" ? "dns.found" : audit?.mx.status === "missing" ? "dns.missing" : "dns.notVerified")
		: routingOk
			? t("domains.routingConfigured")
			: dns.routing.missing.length > 0
				? t("domains.recordsMissing", { count: dns.routing.missing.length })
				: t("domains.noRoutingRecords");

	// DKIM belongs to Cloudflare's sending subdomain, which only a managed zone has.
	const needsDkim = viaCloudflare && !byMx;

	const cloudflareConfig = <span>{viaCloudflare ? sendingLabel : t(platform.mailer === "smtp" ? "domains.sendingConfigured" : "domains.sendingNotConfigured")}</span>;


	const expected = [...manualRecords, ...dns.routing.missing, ...dns.routing.records, ...dns.sending];
	const audited: DnsAuthRecord[] = needsDkim ? [...setupRecords, "dkim"] : setupRecords;
	const auditRecords = audit
		? audited.flatMap((record) => {
			const item = audit[record];
			const setup = item.status === "ok" || byHand ? undefined : {
				label: setupRecord === record ? t("domains.settingUp") : t("domains.setup"),
				title: t("domains.createRecord", { label: item.label }),
				busy: setupRecord === record,
				run: () => onSetup?.(record),
			};
			return auditTableRecords(item, expected, domain.hostname).map((row) => ({ ...row, setup }));
		})
		: [];
	const missing = audit ? audited.filter((record) => audit[record].status !== "ok") : [];
	const [settingUpAll, setSettingUpAll] = useState(false);
	async function setUpAll() {
		setSettingUpAll(true);
		try {
			// One at a time, stopping at a failure so its message stays on screen.
			for (const record of missing) if (await onSetup?.(record) === false) break;
		} finally { setSettingUpAll(false); }
	}
	// Records can only be written for a Cloudflare zone, from the Worker that holds its credentials.
	const automatic = platform.runtime === "cloudflare" && platform.managesDns && !byHand
		? { missing: missing.length, busy: settingUpAll || !!setupRecord, run: () => void setUpAll() }
		: undefined;
	const tableRecords = mergeDnsRecords(
		[...auditRecords, ...Object.values(published).flat(), ...manualRecords.map(toDnsTableRecord)],
		domain.hostname,
	);

	const cloudflareReceiving = (
		<CloudflareReceivingConfig
			domainId={domain.id}
			routingOk={routingOk}
			routingLabel={routingLabel}
			manual={byHand}
			onChanged={onDnsChanged}
		/>
	);

	if (mailOff) {
		return (
			<div className="rounded-3xl bg-surface p-6 text-sm text-fg-muted">
				{t("domains.mailOff")}
			</div>
		);
	}

	return (
		<SetupSnapshotContext.Provider value={dns.setup}>
		<DnsRecordsContext.Provider value={publish}>
		<div className="space-y-3">
			{(byHand && audit) || setupMessage ? (
				<div className="rounded-3xl bg-surface p-6 text-sm">
					{byHand && audit && <p className="text-fg-muted">{t("domains.manualDnsNote")}</p>}
					{setupMessage && <p role="alert" className="text-danger">{setupMessage}</p>}
				</div>
			) : null}
			{/* A send-as domain only sends: its mail still arrives wherever its MX points, so nothing here touches receiving. */}
			{!domain.sendAs && <ReceivingSetupSection
				key={`receiving-${recheckVersion}`}
				domain={domain}
				platform={platform}
				onChange={onReceivingProviderChange}
				busy={receivingProviderBusy}
				message={receivingProviderMessage}
				cloudflareConfig={cloudflareReceiving}
				cloudflareOk={routingOk}
			/>}
			<SendingSetupSection
				key={`sending-${recheckVersion}`}
				domain={domain}
				platform={platform}
				onChange={onSendingProviderChange}
				busy={sendingProviderBusy}
				message={sendingProviderMessage}
				cloudflareConfig={cloudflareConfig}
				cloudflareOk={!!sendingOk && (!needsDkim || audit?.dkim.status === "ok")}
			/>
			{tableRecords.length > 0 && <DnsRecordsSection key={domain.id} automatic={automatic} recheck={{ busy: rechecking, run: () => void recheck() }} storageKey={`${domain.id}:records`} hostname={domain.hostname} records={tableRecords} />}
			<PluginSlot name="domains.detail" domain={domain} runtime={platform.runtime} />
		</div>
		</DnsRecordsContext.Provider>
		</SetupSnapshotContext.Provider>
	);
}
