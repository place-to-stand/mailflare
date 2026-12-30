import { getAuthActivityMetadata } from "@/lib/auth/activity";
import { createAuditLogs } from "@/lib/mailboxes/audit";
import { createPluginStorage } from "@/lib/plugins/storage";
import { readActivitySwitches } from "./settings";
import type { ActivityInput } from "./types";

/**
 * Writes the rows whose type is switched on. Only a registered type can be switched on (the settings API checks), so no
 * registry is loaded here. Never throws: the action being logged must not fail.
 */
export async function recordActivities(env: CloudflareEnv, inputs: ActivityInput[]): Promise<void> {
	try {
		if (!inputs.length) return;
		const on = await readActivitySwitches(env);
		await createAuditLogs(env, inputs.filter((input) => on.has(input.type)).map((input) => ({
			action: input.type,
			actorUserId: input.actorUserId ?? undefined,
			targetUserId: input.targetUserId ?? undefined,
			mailboxId: input.mailboxId ?? undefined,
			metadata: { ...(input.request ? getAuthActivityMetadata(input.request) : {}), ...input.metadata },
		})));
	} catch (error) {
		console.error("Activity could not be recorded", error);
	}
}

/** For a caller that would have to look something up first. Never throws. */
export async function isActivityOn(env: CloudflareEnv, ...types: string[]): Promise<boolean> {
	const on = await readActivitySwitches(env);
	return types.some((type) => on.has(type));
}

/** A signed-in account refused for lacking permission. Call it only on the refusal, so allowed requests pay nothing. */
export async function recordAccessDenied(env: CloudflareEnv, actorUserId: string, area: string, request?: Request): Promise<void> {
	await recordActivity(env, { type: "security.access_denied", actorUserId, metadata: { kind: area }, request });
}

/** Drafts that were started as a forward, so sending one can be told from sending any other draft. */
const FORWARD_DRAFTS = "forward-drafts";

export async function markForwardDraft(env: CloudflareEnv, draftId: string): Promise<void> {
	try {
		if (await isActivityOn(env, "email.forwarded")) await createPluginStorage(env, "$core").put(FORWARD_DRAFTS, draftId, {});
	} catch (error) {
		console.error("Forward draft could not be marked", error);
	}
}

/** Call after a draft was accepted for sending; records it when it was a forward. */
export async function recordForwardSent(env: CloudflareEnv, draftId: string, input: Omit<ActivityInput, "type" | "metadata">): Promise<void> {
	try {
		if (!(await isActivityOn(env, "email.forwarded"))) return;
		const store = createPluginStorage(env, "$core");
		if (!(await store.get(FORWARD_DRAFTS, draftId))) return;
		await store.delete(FORWARD_DRAFTS, draftId);
		await recordActivity(env, { ...input, type: "email.forwarded", metadata: { kind: "user" } });
	} catch (error) {
		console.error("Activity could not be recorded", error);
	}
}

/** An edit more than this long after the last one, or by somebody else, starts a new editing session. */
const EDIT_SESSION_MS = 30 * 60_000;
/** The session's last-edit time is rewritten at most this often, so autosaves stay cheap. */
const EDIT_TOUCH_MS = 60_000;

/** One line per editing session of a document, not one per save. Does nothing while the switch is off. Never throws. */
export async function recordEditSession(env: CloudflareEnv, documentId: string, input: ActivityInput & { actorUserId: string }): Promise<void> {
	try {
		if (!(await isActivityOn(env, input.type))) return;
		const store = createPluginStorage(env, "$core");
		const key = `${input.type}:${documentId}`;
		const last = (await store.get<{ userId: string; at: number }>("edit-sessions", key))?.data;
		const now = Date.now();
		const same = last?.userId === input.actorUserId && now - last.at < EDIT_SESSION_MS;
		if (same && now - last.at < EDIT_TOUCH_MS) return;
		await store.put("edit-sessions", key, { userId: input.actorUserId, at: now });
		if (!same) await recordActivity(env, input);
	} catch (error) {
		console.error("Activity could not be recorded", error);
	}
}

export async function recordActivity(env: CloudflareEnv, input: ActivityInput): Promise<void> {
	await recordActivities(env, [input]);
}
