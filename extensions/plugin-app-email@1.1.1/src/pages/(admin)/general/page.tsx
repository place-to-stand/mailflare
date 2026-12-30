"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { Switch } from "@mailflare/plugin-sdk/host/components/ui/switch";
import { PageHeader, Section, SectionGroup, SettingRow, Skeleton } from "@mailflare/plugin-sdk/host/design-system";
import { loadSettings, saveSettings } from "./api";
import { DEFAULT_SHARED_LINK_DAYS } from "@mailflare/plugin-sdk/host/lib/email/shared-file-notice";
import { UnitInput } from "./unit-input";
import { BrandsSection } from "./brands-section";
import { ActivitySwitches } from "@mailflare/plugin-sdk/host/components/activity/activity-switches";

/** Many mail servers refuse messages above this size, so a higher direct-attach limit gets a warning. */
const SAFE_DIRECT_ATTACH_MB = 20;

export default function EmailGeneralSettingsPage() {
	const { t } = useLanguage();
	const [maxText, setMaxText] = useState("100");
	const [ceilingMb, setCeilingMb] = useState(100);
	const [directText, setDirectText] = useState("20");
	const [linkDaysText, setLinkDaysText] = useState(String(DEFAULT_SHARED_LINK_DAYS));
	const [neverExpire, setNeverExpire] = useState(false);
	const [sendAsEnabled, setSendAsEnabled] = useState(false);
	const [loaded, setLoaded] = useState(false);
	const [loadFailed, setLoadFailed] = useState(false);
	const savedKey = useRef("");
	const saveChain = useRef<Promise<void>>(Promise.resolve());
	const lastToast = useRef("");

	useEffect(() => {
		let active = true;
		void loadSettings().then((settings) => {
			if (!active) return;
			savedKey.current = JSON.stringify({
				outboundAttachmentMaxMb: settings.outboundAttachmentMaxMb,
				outboundDirectAttachMb: settings.outboundDirectAttachMb,
				sharedFilesLinkDays: settings.sharedFilesLinkDays,
			});
			setMaxText(String(settings.outboundAttachmentMaxMb));
			setCeilingMb(settings.outboundAttachmentCeilingMb);
			setDirectText(String(settings.outboundDirectAttachMb));
			setNeverExpire(settings.sharedFilesLinkDays === 0);
			setLinkDaysText(String(settings.sharedFilesLinkDays || DEFAULT_SHARED_LINK_DAYS));
			setSendAsEnabled(settings.sendAs.enabled);
			setLoaded(true);
		}).catch((error) => { if (!active) return; setLoadFailed(true); toast.error(error instanceof Error ? error.message : t("general.loadFailed")); });
		return () => { active = false; };
	}, [t]);

	// A switch saves as soon as it changes; a number box saves when it loses focus.
	const toNumber = (text: string) => (text.trim() === "" ? Number.NaN : Number(text));
	const maxMb = toNumber(maxText);
	const directMb = toNumber(directText);
	/** A box left empty becomes 0 when it loses focus, never while typing; returns the value to save. */
	function fillEmpty(text: string, setText: (value: string) => void) {
		if (text.trim() === "") setText("0");
		return text.trim() === "" ? 0 : Number(text);
	}
	const linkDays = neverExpire ? 0 : linkDaysText.trim() === "" ? Number.NaN : Number(linkDaysText);
	const current = {
		outboundAttachmentMaxMb: maxMb,
		outboundDirectAttachMb: directMb,
		sharedFilesLinkDays: linkDays,
	};

	function persist(overrides: Partial<typeof current> = {}) {
		const next = { ...current, ...overrides };
		const key = JSON.stringify(next);
		if (!loaded || key === savedKey.current) return;
		// Only what changed is sent, so a value edited on another screen is never written back from here.
		const saved = JSON.parse(savedKey.current) as Record<string, unknown>;
		const changes = Object.fromEntries(Object.entries(next).filter(([name, value]) => JSON.stringify(value) !== JSON.stringify(saved[name]))) as Partial<typeof current>;
		const valid = (changes.outboundAttachmentMaxMb === undefined || (Number.isInteger(next.outboundAttachmentMaxMb) && next.outboundAttachmentMaxMb >= 1 && next.outboundAttachmentMaxMb <= ceilingMb))
			&& (changes.outboundDirectAttachMb === undefined || (Number.isInteger(next.outboundDirectAttachMb) && next.outboundDirectAttachMb >= 1 && next.outboundDirectAttachMb <= 25))
			&& (changes.sharedFilesLinkDays === undefined || (Number.isInteger(next.sharedFilesLinkDays) && next.sharedFilesLinkDays >= 0 && next.sharedFilesLinkDays <= 365));
		if (!valid) return;
		// `savedKey` is what the server will hold once every queued save lands, so flipping back at once still saves.
		const previous = savedKey.current;
		savedKey.current = key;
		// Saves run one after another so an older response can never overwrite a newer change.
		saveChain.current = saveChain.current.then(() => saveSettings(changes)).then(() => {
			toast.dismiss(lastToast.current);
			lastToast.current = toast.success(t("general.saved"));
		}).catch((error) => {
			if (savedKey.current === key) savedKey.current = previous;
			toast.dismiss(lastToast.current);
			lastToast.current = toast.error(error instanceof Error ? error.message : t("general.saveFailed"));
		});
	}

	/** Send as saves on its own, apart from the numbers above, and puts the switch back when the server refuses. */
	function persistSendAs(changes: { sendAsEnabled: boolean }, undo: () => void) {
		saveChain.current = saveChain.current.then(() => saveSettings(changes)).then(() => {
			toast.dismiss(lastToast.current);
			lastToast.current = toast.success(t("general.saved"));
		}).catch((error) => {
			undo();
			toast.dismiss(lastToast.current);
			lastToast.current = toast.error(error instanceof Error ? error.message : t("general.saveFailed"));
		});
	}

	// A control shows a placeholder until its saved value arrives.
	const pending = !loaded && !loadFailed;
	const value = (control: ReactNode) => (pending ? <Skeleton className="h-8 w-24" /> : control);

	return <div className="space-y-8">
		<PageHeader title={t("apps.email")} />
		<SectionGroup>
				<Section title={t("general.attachments")} description={t("general.attachmentsDescribe")}>
					<div className="divide-y divide-line-subtle">
						<SettingRow label={t("general.maxAttachments")} htmlFor="attachment-limit" description={t("general.appliesToMax")}>{value(<UnitInput id="attachment-limit" unit={t("general.unitMb")} min="1" max={ceilingMb} step="1" value={maxText} onChange={(event) => setMaxText(event.target.value)} onBlur={() => persist({ outboundAttachmentMaxMb: fillEmpty(maxText, setMaxText) })} disabled={!loaded} required />)}</SettingRow>
						<SettingRow label={t("general.directAttach")} htmlFor="direct-attach-limit" description={t("general.directAttachHint")}>{value(<UnitInput id="direct-attach-limit" unit={t("general.unitMb")} warning={directMb > SAFE_DIRECT_ATTACH_MB ? t("general.directAttachWarning") : undefined} min="1" max="25" step="1" value={directText} onChange={(event) => setDirectText(event.target.value)} onBlur={() => persist({ outboundDirectAttachMb: fillEmpty(directText, setDirectText) })} disabled={!loaded} required />)}</SettingRow>
						<SettingRow label={t("general.linksExpire")} htmlFor="shared-link-days" description={t("general.linksExpireHint")}>{value(neverExpire ? <Switch id="shared-link-days" checked={false} onCheckedChange={() => { setNeverExpire(false); setLinkDaysText(String(DEFAULT_SHARED_LINK_DAYS)); persist({ sharedFilesLinkDays: DEFAULT_SHARED_LINK_DAYS }); }} disabled={!loaded} /> : <UnitInput id="shared-link-days" unit={t("general.unitDays")} min="0" max="365" step="1" value={linkDaysText} onChange={(event) => setLinkDaysText(event.target.value)} onBlur={() => { const days = fillEmpty(linkDaysText, setLinkDaysText); if (days === 0) setNeverExpire(true); persist({ sharedFilesLinkDays: days }); }} disabled={!loaded} required />)}</SettingRow>
					</div>
				</Section>
				<Section title={t("general.sendAs")} description={t("general.sendAsHint")}>
					<div className="divide-y divide-line-subtle">
						<SettingRow label={t("general.sendAsEnabled")} htmlFor="send-as-enabled">{value(<Switch id="send-as-enabled" checked={sendAsEnabled} onCheckedChange={(checked) => { setSendAsEnabled(checked); persistSendAs({ sendAsEnabled: checked }, () => setSendAsEnabled(!checked)); }} disabled={!loaded} />)}</SettingRow>
					</div>
				</Section>
				<BrandsSection />
		</SectionGroup>
		<ActivitySwitches app="app-email" />
	</div>;
}
