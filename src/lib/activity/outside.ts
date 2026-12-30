import { inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { domains, users } from "@/db/schema";
import { getEmailAddress } from "@/lib/email/address";
import { isActivityOn, recordActivity } from "./record";
import type { ActivityInput } from "./types";

const TYPE = "calendar.outside_invitation";
/** D1 takes 100 bound parameters a query. */
const CHUNK = 80;

/** How many of the addresses belong to nobody here: not an account, and not on one of this installation's domains. */
async function countOutsiders(env: CloudflareEnv, addresses: readonly string[]): Promise<number> {
	const unique = [...new Set(addresses.map((address) => getEmailAddress(address).toLowerCase()).filter((address) => address.includes("@")))];
	if (!unique.length) return 0;
	const db = getDb(env);
	const own = new Set((await db.select({ hostname: domains.hostname }).from(domains)).map((row) => row.hostname.toLowerCase()));
	const elsewhere = unique.filter((address) => !own.has(address.slice(address.lastIndexOf("@") + 1)));
	const accounts = new Set<string>();
	for (let index = 0; index < elsewhere.length; index += CHUNK) {
		const rows = await db.select({ email: users.email }).from(users).where(inArray(users.email, elsewhere.slice(index, index + CHUNK)));
		for (const row of rows) accounts.add(row.email.toLowerCase());
	}
	return elsewhere.filter((address) => !accounts.has(address)).length;
}

/**
 * Records an invitation that crosses the installation's edge: guests invited from here (`sent`), or an invitation that
 * came from outside (`received`). Looks nothing up while the switch is off. Never throws.
 */
export async function recordOutsideInvitation(env: CloudflareEnv, direction: "sent" | "received", addresses: readonly string[], input: Omit<ActivityInput, "type" | "metadata"> & { eventId: string }): Promise<void> {
	try {
		if (!addresses.length || !(await isActivityOn(env, TYPE))) return;
		const count = await countOutsiders(env, addresses);
		const { eventId, ...rest } = input;
		if (count) await recordActivity(env, { ...rest, type: TYPE, metadata: { kind: direction, count, eventId } });
	} catch (error) {
		console.error("Activity could not be recorded", error);
	}
}
