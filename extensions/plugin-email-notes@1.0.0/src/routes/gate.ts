import { NextResponse } from "next/server";
import { getEnv } from "@mailflare/plugin-sdk/host/lib/cloudflare";
import { isPluginEnabled } from "@mailflare/plugin-sdk/host/lib/plugins/host";

/** Answers 404 while the plugin is switched off. */
export const notesGate =
	<Context>(handler: (request: Request, context: Context) => Promise<Response>) =>
	async (request: Request, context: Context): Promise<Response> =>
		(await isPluginEnabled(getEnv(), "email-notes")) ? handler(request, context) : NextResponse.json({ error: "Notes are switched off" }, { status: 404 });
