import catalogJson from "@/plugins/catalog.json";
import type { PluginCatalog } from "@/lib/plugins/list-types";
import type { BackupSection, BackupTableGroupId } from "./types";
import { listBackupTables } from "./tables";

const catalog = catalogJson as unknown as PluginCatalog;

/** Every table Mailflare itself owns. Always backed up. */
export const SYSTEM_SECTION = "system";
/** Tables no plugin in this build claims (an app that was removed or is not in the build). */
export const OTHER_SECTION = "other";

/** Group ids saved by older versions, and the sections that replace them. Ids not listed here are now always included. */
const LEGACY_GROUPS: Record<string, string[]> = { accounts: [], mail: ["app-calendar", "app-booking"], automation: [], assistant: [], drive: ["app-drive"] };

/** One section per plugin that owns tables. Email cannot be left out: other data points at its mailboxes. */
export function listAppSections(): BackupSection[] {
	const backed = new Set(listBackupTables());
	return catalog.available.flatMap((plugin) => {
		const tables = (plugin.tables ?? []).filter((table) => backed.has(table));
		return tables.length ? [{ id: plugin.id, name: plugin.name, tables, required: tables.includes("mailboxes") }] : [];
	});
}

/** The known tables a backup leaves out for these excluded sections. */
export function getExcludedBackupTables(excluded: BackupTableGroupId[]): Set<string> {
	const skipped = new Set(excluded);
	return new Set(listAppSections().filter((section) => !section.required && skipped.has(section.id)).flatMap((section) => section.tables));
}

/** Cleans a saved or submitted exclusion list, translating ids of older versions. */
export function normalizeExcludedSections(ids: unknown[]): BackupTableGroupId[] {
	const required = new Set([SYSTEM_SECTION, ...listAppSections().filter((section) => section.required).map((section) => section.id)]);
	const known = ids.flatMap((id) => (typeof id === "string" && /^[a-z0-9-]{1,100}$/.test(id) ? (LEGACY_GROUPS[id] ?? [id]) : []));
	return [...new Set(known)].filter((id) => !required.has(id));
}

export function parseExcludedBackupTableGroups(value: string): BackupTableGroupId[] {
	try {
		const parsed: unknown = JSON.parse(value);
		return Array.isArray(parsed) ? normalizeExcludedSections(parsed) : [];
	} catch {
		return [];
	}
}
