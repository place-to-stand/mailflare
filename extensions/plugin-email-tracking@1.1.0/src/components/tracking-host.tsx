import { useEffect, useState } from "react";
import * as sdk from "@mailflare/plugin-sdk/ui";
import { Button, CredentialRow, IconButton, Info, StatusBadge, StatusRow, Tooltip, type PluginSlotProps } from "@mailflare/plugin-sdk/ui";
import { attachTrackingHost, probeTrackingHost, requestTrackingHost, type TrackingHostResponse } from "./tracking-host-utils";
import { useStrings } from "./use-strings";

/** Missing on an older Mailflare, where the remove button stays a text button. */
const TrashIcon = (sdk as Partial<typeof sdk>).Trash2;

/** The hostname that serves this domain's read-receipt pixels, so they match the sender domain. */
export function TrackingHostSection({ domain, runtime }: PluginSlotProps["domains.detail"]) {
	const { t } = useStrings();
	const [saved, setSaved] = useState<TrackingHostResponse | null>(null);
	const [value, setValue] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [probe, setProbe] = useState<{ hostname: string; ok: boolean } | null>(null);
	const [attached, setAttached] = useState(false);

	useEffect(() => {
		let active = true;
		requestTrackingHost(domain.id)
			.then((data) => {
				if (!active) return;
				setSaved(data);
				setValue(data.hostname ?? "");
			})
			.catch(() => { if (active) setSaved({ hostname: null, available: false }); });
		return () => { active = false; };
	}, [domain.id]);

	useEffect(() => {
		const hostname = saved?.hostname;
		if (!hostname) return;
		let active = true;
		void probeTrackingHost(hostname).then((ok) => { if (active) setProbe({ hostname, ok }); });
		return () => { active = false; };
	}, [saved?.hostname]);

	async function save(hostname: string | null) {
		setBusy(true);
		setError("");
		try {
			const data = await requestTrackingHost(domain.id, { hostname });
			setSaved(data);
			setAttached(false);
			setValue(data.hostname ?? "");
		} catch (err) {
			setError(err instanceof Error ? err.message : t("domains.tracking.requestFailed"));
		} finally {
			setBusy(false);
		}
	}

	async function setUp() {
		setBusy(true);
		setError("");
		try {
			await attachTrackingHost(domain.id);
			setAttached(true);
		} catch (err) {
			setError(err instanceof Error ? err.message : t("domains.tracking.requestFailed"));
		} finally {
			setBusy(false);
		}
	}

	if (!saved) return null;
	const reachable = !saved.hostname ? null : probe?.hostname !== saved.hostname ? "checking" : probe.ok ? "ok" : "failed";
	const ok = !!saved.hostname && reachable === "ok";
	const failed = !!saved.hostname && reachable === "failed";
	// Nothing to report until an address is saved.
	const status = !saved.hostname
		? null
		: attached && reachable === "failed"
			? t("domains.tracking.setupStarted")
		: reachable === "ok"
			? t("domains.tracking.reachable", { host: saved.hostname })
			: reachable === "failed"
				? t(runtime === "cloudflare" ? "domains.tracking.unreachable" : "domains.tracking.unreachableServer", { host: saved.hostname })
				: t("domains.tracking.checking");

	// What it is, then how to set the address up.
	const about = `${t("domains.tracking.about")} ${t(runtime === "cloudflare" ? "domains.tracking.hostHint" : "domains.tracking.hostHintServer")}`;
	const info = (
		<Tooltip label={about}>
			<span tabIndex={0} aria-label={about} className="inline-flex text-fg-subtle"><Info className="h-3.5 w-3.5" /></span>
		</Tooltip>
	);

	// Optional, so anything short of reachable is a grey mark, never a warning.
	const mark = <StatusBadge ok={ok} tone="neutral" circle />;

	return (
		<section className="flex flex-col gap-1 overflow-clip rounded-3xl">
			{/* Buttons and the input get negative margins so the tile is as tall as the other section headers. */}
			<ul className="rounded-lg bg-surface p-6 text-sm [&_*]:text-sm! [&_[data-status-row]]:py-0 [&_[data-status-row]_.block.font-medium]:text-[15px]! [&_button]:-my-2 [&_input]:-my-2">
				{saved.available ? (
					<CredentialRow
						ok={ok}
						badge={mark}
						label={t("domains.tracking.host")}
						inputLabel={t("domains.tracking.hostLabel")}
						info={info}
						value={value}
						resetValue={saved.hostname ?? ""}
						savedText={saved.hostname ?? ""}
						showEmpty
						placeholder={`mail.${domain.hostname}`}
						editing={!!value.trim() && value.trim().toLowerCase() !== saved.hostname}
						busy={busy}
						onChange={setValue}
						onSave={() => void save(value)}
						note={status && <p className={failed ? "mt-1 text-warning" : "mt-1 text-fg-muted"}>{status}</p>}
						extra={saved.hostname ? (
							<>
								{failed && saved.canAttach && !attached && (
									<Button type="button" size="sm" variant="outline" className="bg-surface px-5" disabled={busy} onClick={() => void setUp()}>
										{t("domains.tracking.setup")}
									</Button>
								)}
								{TrashIcon ? (
									<IconButton aria-label={t("domains.tracking.remove")} title={t("domains.tracking.remove")} disabled={busy} onClick={() => void save(null)}>
										<TrashIcon className="h-3.5 w-3.5" />
									</IconButton>
								) : (
									<Button type="button" size="sm" variant="outline" className="bg-surface" disabled={busy} onClick={() => void save(null)}>
										{t("domains.tracking.remove")}
									</Button>
								)}
							</>
						) : undefined}
					/>
				) : (
					<StatusRow ok={false} badge={mark} title={t("domains.tracking.host")}>
						{t("domains.tracking.migrationRequired")}
					</StatusRow>
				)}
			</ul>
			{error && <p role="alert" className="rounded-lg bg-surface p-6 text-sm [&_*]:text-sm! text-danger">{error}</p>}
		</section>
	);
}
