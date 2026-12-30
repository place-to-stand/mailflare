import type { DnsAuthCheck, DnsRecord, DnsTableRecord } from "./types";

export function isRootName(name: string, hostname: string): boolean {
	const value = name.replace(/\.$/, "").toLowerCase();
	return value === "" || value === "@" || value === hostname.toLowerCase();
}

/** The name as a DNS editor takes it: "@" for the root, otherwise without the domain. */
export function relativeRecordName(name: string, hostname: string): string {
	if (isRootName(name, hostname)) return "@";
	const value = name.replace(/\.$/, "");
	const suffix = `.${hostname}`.toLowerCase();
	return value.toLowerCase().endsWith(suffix) ? value.slice(0, -suffix.length) : value;
}

/** By type, then name, with the root first. */
export function sortDnsRecords(records: DnsTableRecord[], hostname: string): DnsTableRecord[] {
	const key = (name: string) => (isRootName(name, hostname) ? "" : name);
	return [...records].sort((a, b) => a.type.localeCompare(b.type) || key(a.name).localeCompare(key(b.name)));
}

/** Splits an MX content such as "10 mail.example.com" into its priority and host. */
export function toDnsTableRecord(record: { type?: string; name?: string; content?: string; priority?: number }): DnsTableRecord {
	const content = record.content ?? "";
	const match = record.type === "MX" ? /^(\d+)\s+(.+)$/.exec(content) : null;
	return {
		type: record.type ?? "",
		name: record.name ?? "",
		value: match ? match[2] : content,
		priority: record.priority ?? (match ? Number(match[1]) : null),
	};
}

/** One record written in any of the ways a provider or DNS answer spells it. */
function recordKey(record: DnsTableRecord, hostname: string): string {
	const host = hostname.toLowerCase();
	let name = record.name.replace(/\.$/, "").toLowerCase();
	if (isRootName(name, host)) name = host;
	else if (name !== host && !name.endsWith(`.${host}`)) name = `${name}.${host}`;
	const value = record.value.replace(/^"|"$/g, "").replace(/\.$/, "").toLowerCase();
	return `${record.type.toUpperCase()}|${name}|${value}`;
}

const AUDIT_TYPES = { mx: "MX", spf: "TXT", dkim: "TXT", dmarc: "TXT" } as const;

/** The rows for one audited record: what was found, or what should be there when it is missing. */
export function auditTableRecords(check: DnsAuthCheck, expected: DnsRecord[], hostname: string): DnsTableRecord[] {
	const type = AUDIT_TYPES[check.record];
	if (check.status === "ok" && check.found.length > 0) {
		return check.found.map((content) => ({ ...toDnsTableRecord({ type, name: check.name, content }), status: "verified" }));
	}
	const status = check.status === "ok" ? "verified" : check.status === "missing" ? "missing" : "unknown";
	const pattern = { mx: null, spf: /v=spf1/i, dkim: /(^|;)\s*(k|p)=/i, dmarc: /v=DMARC1/i }[check.record];
	const wanted = recordKey({ type, name: check.name, value: "" }, hostname);
	const matches = expected
		.map(toDnsTableRecord)
		.filter((record) => recordKey({ ...record, value: "" }, hostname) === wanted && (!pattern || pattern.test(record.value)));
	if (matches.length === 0) return [{ type, name: check.name, value: "", status }];
	return matches.map((record) => ({ ...record, status }));
}

/** Keeps the first of each record, filling in a value or priority a later copy knows. */
export function mergeDnsRecords(records: DnsTableRecord[], hostname: string): DnsTableRecord[] {
	const merged = new Map<string, DnsTableRecord>();
	for (const record of records) {
		const key = recordKey(record, hostname);
		const blank = record.value ? recordKey({ ...record, value: "" }, hostname) : "";
		const empty = blank ? merged.get(blank) : undefined;
		if (empty) {
			merged.delete(blank);
			merged.set(key, { ...empty, value: record.value, priority: record.priority ?? empty.priority });
			continue;
		}
		const known = merged.get(key);
		if (!known) merged.set(key, record);
		else if (known.priority == null) merged.set(key, { ...known, priority: record.priority });
	}
	return [...merged.values()];
}
