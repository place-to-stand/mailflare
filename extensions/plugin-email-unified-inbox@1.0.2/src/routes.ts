import type { PluginRoute } from "@mailflare/plugin-sdk";
import { readChoice, saveChoice, type Choice } from "./choice";

const MAX_ITEMS = 500;

const isList = (value: unknown): value is string[] => Array.isArray(value) && value.length <= MAX_ITEMS && value.every((item) => typeof item === "string");

export const routes: PluginRoute[] = [
	{
		method: "GET",
		path: "choice",
		handler: async ({ user }, ctx) => Response.json(await readChoice(ctx, user!.id)),
	},
	{
		method: "PUT",
		path: "choice",
		handler: async ({ request, user }, ctx) => {
			const body = (await request.json().catch(() => null)) as { ids?: unknown; sections?: unknown } | null;
			const patch: Partial<Choice> = {};
			// Ids only narrow what the user can already read, so they need no access check.
			if (isList(body?.ids) && body.ids.length) patch.ids = body.ids;
			if (isList(body?.sections)) patch.sections = body.sections;
			if (!patch.ids && !patch.sections) return Response.json({ error: "Nothing to save" }, { status: 400 });
			return Response.json(await saveChoice(ctx, user!.id, patch));
		},
	},
];
