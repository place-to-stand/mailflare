import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const directory = mkdtempSync(join(root, "node_modules", "mailflare-public-booking-"));
after(() => rmSync(directory, { recursive: true, force: true }));

const mocks = {
	"@mailflare/plugin-sdk/host/db": `import { drizzle } from "drizzle-orm/d1";
		export const getDb = (env) => drizzle(env.DB);`,
	"@mailflare/plugin-sdk/host/lib/cloudflare": `export const getEnv = () => globalThis.publicBookingFixture.env;`,
	"@mailflare/plugin-sdk/host/lib/activity/record": "export const recordActivity = async () => {};",
	"@mailflare/plugin-sdk/host/lib/apps/gate": `export const appGate = (_id, handler) => handler;`,
	"@mailflare/plugin-sdk/host/lib/apps/registers": `export const getService = (_env, name) => name === "calendar.v1" ? globalThis.publicBookingFixture.calendar : null;`,
	"@mailflare/plugin-sdk/host/lib/apps/mail-app": `export const isEmailAppOn = () => true;`,
	"@mailflare/plugin-sdk/host/lib/email/send": `export const sendEmail = async (_env, message) => { globalThis.publicBookingFixture.messages.push(message); };`,
};

const entry = join(directory, "entry.mjs");
await build({
	stdin: {
		contents: `
			export { GET, POST } from "./extensions/plugin-app-booking/src/routes/public/booking/[eventId]/route.ts";
			export { createBookedCalendarEvents, hostBusyChecker } from "./extensions/plugin-app-calendar/src/system/lib/calendar/booking-service.ts";
		`,
		resolveDir: root,
	},
	outfile: entry,
	bundle: true,
	platform: "node",
	format: "esm",
	packages: "external",
	tsconfig: join(root, "tsconfig.json"),
	logLevel: "silent",
	plugins: [{
		name: "public-booking-fixtures",
		setup(builder) {
			builder.onResolve({ filter: /^next\/server$/ }, () => ({ path: "next/server.js", external: true }));
			builder.onResolve({ filter: /^@mailflare\/plugin-sdk\/host\// }, ({ path }) =>
				Object.hasOwn(mocks, path) ? { path, namespace: "mock" } : undefined);
			builder.onLoad({ filter: /.*/, namespace: "mock" }, ({ path }) => ({ contents: mocks[path], loader: "js", resolveDir: root }));
		},
	}],
});
const { GET, POST, createBookedCalendarEvents, hostBusyChecker } = await import(pathToFileURL(entry).href);

const { migrations } = JSON.parse(readFileSync(join(root, "src/lib/migrations/bundle.json"), "utf8"));
const reservationsMigration = readFileSync(join(root, "extensions/plugin-app-booking/migrations/sqlite/0001_bookings.sql"), "utf8").split("--> statement-breakpoint");
const url = "https://mail.example/api/public/booking/intro?username=host";
const context = { params: Promise.resolve({ eventId: "intro" }) };

export async function publicBookingFixture(t, { occupySlotAfterAvailability = false } = {}) {
	const runtime = new Miniflare(convertV4MiniflareOptions({
		modules: true,
		script: "export default { fetch() { return new Response() } }",
		d1Databases: ["DB"],
		host: "127.0.0.1",
		port: 0,
		cf: false,
	}));
	t.after(() => runtime.dispose());
	const DB = await runtime.getD1Database("DB");
	for (const { statements } of migrations) await DB.batch(statements.map((statement) => DB.prepare(statement)));
	await DB.batch(reservationsMigration.map((statement) => DB.prepare(statement)));
	await DB.batch([
		DB.prepare(`INSERT INTO users (id, email, name, password_hash, booking_username, calendar_enabled, created_at)
			VALUES ('host', 'host@example.com', 'Host', 'unused', 'host', 1, 1)`),
		DB.prepare(`INSERT INTO domains (id, user_id, hostname, zone_id, created_at)
			VALUES ('domain', 'host', 'example.com', 'zone', 1)`),
		DB.prepare(`INSERT INTO mailboxes (id, user_id, domain_id, local_part, type, created_at)
			VALUES ('mailbox', 'host', 'domain', 'host', 'personal', 1)`),
		DB.prepare(`INSERT INTO booking_events (id, user_id, slug, name, duration_minutes, weekdays, created_at, updated_at)
			VALUES ('event', 'host', 'intro', 'Intro', 30, '[0,1,2,3,4,5,6]', 1, 1)`),
	]);

	const messages = [];
	globalThis.publicBookingFixture = {
		env: { DB, LOGIN_RATE_LIMIT: { limit: async () => ({ success: true }) } },
		messages,
		calendar: {
			busyChecker: hostBusyChecker,
			async bookEvents(env, event, guest, startsAt, endsAt) {
				if (occupySlotAfterAvailability) {
					await DB.prepare(`INSERT INTO calendar_events (id, user_id, title, starts_at, ends_at, created_at, updated_at)
						VALUES ('meeting', 'host', 'Another meeting', ?, ?, 1, 1)`)
						.bind(Date.parse(startsAt) / 1000, Date.parse(endsAt) / 1000).run();
				}
				return createBookedCalendarEvents(env, event, guest.name, guest.email, startsAt, endsAt);
			},
		},
	};
	t.after(() => { delete globalThis.publicBookingFixture; });

	return {
		messages,
		list: () => GET(new Request(url), context),
		book: (startsAt, email = "guest@example.net") => POST(new Request(url, {
			method: "POST",
			body: JSON.stringify({ name: "Guest", email, startsAt }),
		}), context),
		rows: async (sql) => (await DB.prepare(sql).all()).results,
	};
}
