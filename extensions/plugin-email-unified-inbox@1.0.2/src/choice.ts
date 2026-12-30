import type { PluginContext } from "@mailflare/plugin-sdk";

const COLLECTION = "inboxes";

/** `null`: never chosen (only the main inbox, and every section). */
export type Choice = { ids: string[] | null; sections: string[] | null };

export async function readChoice(ctx: PluginContext, userId: string): Promise<Choice> {
	const record = await ctx.storage!.get<Partial<Choice>>(COLLECTION, userId);
	return { ids: record?.data.ids?.length ? record.data.ids : null, sections: record?.data.sections ?? null };
}

export async function saveChoice(ctx: PluginContext, userId: string, patch: Partial<Choice>): Promise<Choice> {
	const choice = { ...(await readChoice(ctx, userId)), ...patch };
	await ctx.storage!.put(COLLECTION, userId, choice);
	return choice;
}
