import { build } from "esbuild";

// Bundle the self-hosted entrypoint (server/index.ts) and the app modules it
// pulls in. Next, native modules and network libraries stay external and are
// resolved from node_modules at runtime.
await build({
	entryPoints: ["server/index.ts"],
	outfile: "dist/server.mjs",
	bundle: true,
	// Node resolves an external ESM import literally, and Next has no "exports" map: it needs the file name.
	plugins: [{ name: "next-headers", setup: (builder) => builder.onResolve({ filter: /^next\/headers$/ }, () => ({ path: "next/headers.js", external: true })) }],
	platform: "node",
	format: "esm",
	target: "node22",
	sourcemap: true,
	tsconfig: "tsconfig.json",
	external: [
		"next", "better-sqlite3", "nodemailer", "smtp-server", "mailauth", "ws", "react", "react-dom",
		// Database drivers, loaded only when DATABASE_URL selects them.
		"pg", "postgres", "mysql2", "@libsql/client", "@neondatabase/serverless", "@planetscale/database", "@electric-sql/pglite",
	],
	alias: { "cloudflare:workers": "./server/runtime/cloudflare-workers.ts" },
	// The first import runs before any other: `next/headers` needs this global, which Next only sets once it loads.
	banner: { js: "import \"data:text/javascript,import{AsyncLocalStorage}from'node:async_hooks';globalThis.AsyncLocalStorage??=AsyncLocalStorage\"; import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
	define: { "process.env.MAILFLARE_RUNTIME": '"node"' },
	logLevel: "info",
});
