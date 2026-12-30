import type { Imap } from "./imap";

export type Role = "inbox" | "sent" | "drafts" | "spam" | "trash" | "archive" | "custom" | "all";
export type RemoteFolder = { path: string; name: string; role: Role };

/** Special-use flags (RFC 6154), then the names servers without them commonly use. */
const BY_FLAG: Record<string, Role> = { "\\sent": "sent", "\\drafts": "drafts", "\\junk": "spam", "\\trash": "trash", "\\archive": "archive", "\\all": "all" };
const BY_NAME: Record<string, Role> = {
	sent: "sent", "sent items": "sent", "sent messages": "sent", "sent mail": "sent", drafts: "drafts", draft: "drafts",
	junk: "spam", spam: "spam", "junk e-mail": "spam", "junk email": "spam", trash: "trash", "deleted items": "trash", "deleted messages": "trash",
	bin: "trash", archive: "archive", archives: "archive",
};
/** Views that only repeat mail kept in another folder, and names that hold no mail. */
const SKIPPED = ["\\flagged", "\\important", "\\noselect", "\\nonexistent"];

/** Folder names arrive in IMAP's modified UTF-7: `&` starts base64 UTF-16, with `,` for `/`. */
export function decodeFolderName(value: string): string {
	return value.replace(/&([^-]*)-/g, (_match, encoded: string) => {
		if (!encoded) return "&";
		const bytes = atob(encoded.replace(/,/g, "/"));
		let text = "";
		for (let index = 0; index + 1 < bytes.length; index += 2) text += String.fromCharCode((bytes.charCodeAt(index) << 8) | bytes.charCodeAt(index + 1));
		return text;
	});
}

const unquote = (value: string) => (value.startsWith('"') ? value.slice(1, -1).replace(/\\(["\\])/g, "$1") : value);

/** Every folder of the account. `all` (Gmail's All Mail) is where archived mail goes; it is never read as a folder. */
export async function listFolders(session: Imap): Promise<RemoteFolder[]> {
	const { items } = await session.command('LIST "" "*"');
	const folders: RemoteFolder[] = [];
	for (const item of items) {
		const match = item.text.match(/^\* LIST \(([^)]*)\) (?:"(?:\\.|[^"])*"|NIL) (.*)$/i);
		if (!match) continue;
		const flags = match[1].toLowerCase().split(/\s+/);
		const path = item.bytes ? new TextDecoder().decode(item.bytes) : unquote(match[2]);
		// Longer paths do not fit the database index on every database; such a folder is left alone.
		if (!path || path.length > 191 || flags.some((flag) => SKIPPED.includes(flag))) continue;
		const name = decodeFolderName(path);
		const role = path.toUpperCase() === "INBOX" ? "inbox" : flags.map((flag) => BY_FLAG[flag]).find(Boolean) ?? BY_NAME[name.toLowerCase()] ?? "custom";
		folders.push({ path, name, role });
	}
	return folders.sort((a, b) => Number(b.role === "inbox") - Number(a.role === "inbox"));
}
