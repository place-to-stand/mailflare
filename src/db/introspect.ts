import type { DatabaseDialect } from "./dialect";
import { isExternalDatabase } from "./external";

/** Schema introspection for raw `env.DB` callers (backups, setup checks), per dialect. */
export function dialectOf(db: D1Database): DatabaseDialect {
	return isExternalDatabase(db) ? db.config.dialect : "sqlite";
}

/** Names of the tables in the current schema/database. */
export async function listTableNames(db: D1Database): Promise<Set<string>> {
	const dialect = dialectOf(db);
	const sql =
		dialect === "sqlite"
			? "SELECT name FROM sqlite_master WHERE type = 'table'"
			: dialect === "postgres"
				? "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'"
				: "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = database() AND table_type = 'BASE TABLE'";
	const result = await db.prepare(sql).all<{ name?: string; NAME?: string }>();
	return new Set(result.results.map((row) => (row.name ?? row.NAME) as string));
}

/** Column names of a table, or an empty set when it does not exist. */
export async function listColumnNames(db: D1Database, table: string): Promise<Set<string>> {
	const dialect = dialectOf(db);
	if (dialect === "sqlite") {
		const result = await db.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
		return new Set(result.results.map((column) => column.name));
	}
	const schema = dialect === "postgres" ? "current_schema()" : "database()";
	const result = await db
		.prepare(`SELECT column_name AS name FROM information_schema.columns WHERE table_schema = ${schema} AND table_name = ?`)
		.bind(table)
		.all<{ name?: string; NAME?: string }>();
	return new Set(result.results.map((row) => (row.name ?? row.NAME) as string));
}

export function quoteIdentifier(dialect: DatabaseDialect, name: string): string {
	return dialect === "mysql" ? `\`${name.replaceAll("`", "``")}\`` : `"${name.replaceAll('"', '""')}"`;
}

/**
 * `listTableNames` plus, on SQLite and in the same single query, which of them are virtual tables or their shadow
 * tables (search indexes: derived data) and which have no rowid.
 */
export async function describeTables(db: D1Database): Promise<{ names: Set<string>; virtual: Set<string>; withoutRowid: Set<string> }> {
	if (dialectOf(db) !== "sqlite") return { names: await listTableNames(db), virtual: new Set(), withoutRowid: new Set() };
	const rows = (await db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table'").all<{ name: string; sql?: string | null }>()).results;
	const roots = rows.filter((row) => /^\s*CREATE\s+VIRTUAL/i.test(row.sql ?? "")).map((row) => row.name);
	return {
		names: new Set(rows.map((row) => row.name)),
		virtual: new Set(rows.map((row) => row.name).filter((name) => roots.some((root) => name === root || name.startsWith(`${root}_`)))),
		withoutRowid: new Set(rows.filter((row) => /WITHOUT\s+ROWID/i.test(row.sql ?? "")).map((row) => row.name)),
	};
}

/** `tables` reordered so that each table comes after the ones its foreign keys point at. */
export async function orderByReferences(db: D1Database, tables: string[]): Promise<string[]> {
	if (tables.length < 2) return tables;
	const dialect = dialectOf(db);
	const links: { child: string; parent: string }[] = [];
	if (dialect === "sqlite") {
		// One table at a time: D1 refuses a pragma over every table because of its own internal ones.
		for (const child of tables) for (const row of (await db.prepare(`PRAGMA foreign_key_list(${quoteIdentifier(dialect, child)})`).all<{ table: string }>()).results) links.push({ child, parent: row.table });
	} else {
		const sql = dialect === "postgres"
			? "SELECT tc.table_name AS child, ccu.table_name AS parent FROM information_schema.table_constraints tc JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_schema = tc.constraint_schema AND ccu.constraint_name = tc.constraint_name WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = current_schema()"
			: "SELECT table_name AS child, referenced_table_name AS parent FROM information_schema.key_column_usage WHERE table_schema = database() AND referenced_table_name IS NOT NULL";
		links.push(...(await db.prepare(sql).all<{ child: string; parent: string }>()).results);
	}
	const wanted = new Set(tables);
	const ordered: string[] = [];
	const seen = new Set<string>();
	const visit = (table: string) => {
		if (seen.has(table)) return;
		seen.add(table);
		for (const link of links) if (link.child === table && wanted.has(link.parent)) visit(link.parent);
		ordered.push(table);
	};
	tables.forEach(visit);
	return ordered;
}
