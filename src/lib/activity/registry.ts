import { activePlugins } from "@/lib/apps/registers";
import { resolveAlias } from "@/lib/plugins/alias";
import { buildPlugins } from "@/lib/plugins/host";
import type { PluginDefinition } from "@mailflare/plugin-sdk";
import type { ActivityType } from "./types";
import { resolveActivityTypes } from "./types-utils";

const resolve = (plugins: PluginDefinition[]) => resolveActivityTypes(
	plugins.map((plugin) => ({ id: plugin.id, name: plugin.name, activities: plugin.registers?.activities })),
	resolveAlias("app-email"),
);

/** The types that can be switched on and recorded now: the system's and those of plugins that are on. */
export async function activeActivityTypes(env: CloudflareEnv): Promise<ActivityType[]> {
	return resolve(await activePlugins(env, (plugin) => !!plugin.registers?.activities));
}

/** Every type of the build, so rows of an app that was switched off later still show. */
export function builtActivityTypes(): ActivityType[] {
	return resolve(buildPlugins().filter((plugin) => !!plugin.registers?.activities));
}
