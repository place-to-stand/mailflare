import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** The folder of a downloaded release: `plugin-<id>@<version>`. */
export const downloadFolder = (id, version) => `plugin-${id}@${version}`;

/**
 * The plugin folders of `extensions/` that can be built. `extensions/plugin-<id>` is either your own development folder
 * or a link to the downloaded release in use, so the versioned folders (any name with `@`) are left out: several
 * versions may lie side by side. `checkout` is true for a Git checkout, which is a development folder.
 */
export function pluginFolders(root) {
	const parent = join(root, "extensions");
	return (existsSync(parent) ? readdirSync(parent).sort() : []).filter((name) => !name.includes("@")).flatMap((name) => {
		const directory = join(parent, name);
		const manifest = join(directory, "package.json");
		if (!existsSync(manifest)) return [];
		return [{ name, directory, manifest: JSON.parse(readFileSync(manifest, "utf8")), checkout: !lstatSync(directory).isSymbolicLink() && existsSync(join(directory, ".git")) }];
	});
}

/** The folder of every plugin in `extensions/`, by plugin id. */
export function pluginDirectories(root) {
	return new Map(pluginFolders(root).filter(({ manifest }) => manifest.mailflare?.id).map(({ manifest, directory }) => [manifest.mailflare.id, directory]));
}
