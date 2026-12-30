/** Server settings of the well-known providers, and the rules for settings typed by hand. No imports: browser safe. */
export type Security = "tls" | "starttls";
export type Endpoint = { host: string; port: number; security: Security };
export type Provider = { id: string; name: string; domains: string[]; imap: Endpoint; smtp: Endpoint; savesSent?: boolean; oauth?: "microsoft" };

const tls = (host: string, port: number): Endpoint => ({ host, port, security: "tls" });
const startTls = (host: string, port: number): Endpoint => ({ host, port, security: "starttls" });

export const PROVIDERS: Provider[] = [
	{ id: "gmail", name: "Gmail", domains: ["gmail.com", "googlemail.com"], imap: tls("imap.gmail.com", 993), smtp: tls("smtp.gmail.com", 465), savesSent: true },
	{ id: "outlook", name: "Outlook", domains: ["outlook.com", "hotmail.com", "live.com", "msn.com"], imap: tls("outlook.office365.com", 993), smtp: startTls("smtp-mail.outlook.com", 587), savesSent: true, oauth: "microsoft" },
	{ id: "yandex", name: "Yandex", domains: ["yandex.com", "yandex.ru", "ya.ru"], imap: tls("imap.yandex.com", 993), smtp: tls("smtp.yandex.com", 465) },
	{ id: "icloud", name: "iCloud", domains: ["icloud.com", "me.com", "mac.com"], imap: tls("imap.mail.me.com", 993), smtp: startTls("smtp.mail.me.com", 587) },
	{ id: "yahoo", name: "Yahoo", domains: ["yahoo.com", "ymail.com", "rocketmail.com"], imap: tls("imap.mail.yahoo.com", 993), smtp: tls("smtp.mail.yahoo.com", 465) },
	{ id: "zoho", name: "Zoho", domains: ["zoho.com", "zohomail.com"], imap: tls("imap.zoho.com", 993), smtp: tls("smtp.zoho.com", 465) },
	{ id: "fastmail", name: "Fastmail", domains: ["fastmail.com", "fastmail.fm"], imap: tls("imap.fastmail.com", 993), smtp: tls("smtp.fastmail.com", 465) },
	{ id: "aol", name: "AOL", domains: ["aol.com"], imap: tls("imap.aol.com", 993), smtp: tls("smtp.aol.com", 465) },
	{ id: "gmx", name: "GMX", domains: ["gmx.com", "gmx.net", "gmx.de"], imap: tls("imap.gmx.com", 993), smtp: startTls("mail.gmx.com", 587) },
];

export const OTHER_PROVIDER = "other";
export const INTERVALS = [5, 15, 30, 60];

export const findProvider = (id: string) => PROVIDERS.find((provider) => provider.id === id);

const PORTS = { imap: [993, 143], smtp: [465, 587, 2525] };

/**
 * A signed-in user types these, and the server connects to them: only public host names, mail ports and encryption,
 * so the form cannot be used to reach something inside the server's own network.
 */
export function checkEndpoint(kind: "imap" | "smtp", value: unknown): Endpoint {
	const label = kind === "imap" ? "Incoming" : "Outgoing";
	const input = (value ?? {}) as Partial<Endpoint>;
	const host = String(input.host ?? "").trim().toLowerCase();
	const port = Number(input.port);
	const security = input.security;
	if (!/^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) || /(^|\.)(localhost|local|internal|lan|home|arpa)$/.test(host)) {
		throw new Error(`${label} server must be a public host name such as ${kind}.example.com`);
	}
	if (!PORTS[kind].includes(port)) throw new Error(`${label} port must be one of ${PORTS[kind].join(", ")}`);
	if (security !== "tls" && security !== "starttls") throw new Error(`${label} security must be tls or starttls`);
	return { host, port, security };
}
