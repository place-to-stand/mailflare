import { and, eq } from "drizzle-orm";
import type { getDb } from "@mailflare/plugin-sdk/host/db";
import { domains, mailboxes } from "@mailflare/plugin-sdk/host/db/schema";

type Db = ReturnType<typeof getDb>;

export async function getSharedMailboxForAdmin(db: Db, mailboxId: string, adminUserId: string) {
	const [mailbox] = await db
		.select({ id: mailboxes.id, localPart: mailboxes.localPart, hostname: domains.hostname })
		.from(mailboxes)
		.innerJoin(domains, eq(mailboxes.domainId, domains.id))
		.where(and(eq(mailboxes.id, mailboxId), eq(mailboxes.userId, adminUserId), eq(mailboxes.type, "shared")))
		.limit(1);
	return mailbox ?? null;
}
