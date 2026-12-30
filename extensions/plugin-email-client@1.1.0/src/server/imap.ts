import type { MailSocket } from "@mailflare/plugin-sdk/mail";
import type { Endpoint } from "./providers";

const TIMEOUT_MS = 60_000;
const MAX_LINE = 1024 * 1024;
export const MAX_MESSAGE_BYTES = 25 * 1024 * 1024;

export type Connect = (options: { hostname: string; port: number; tls: "on" | "starttls" | "off" }) => Promise<MailSocket>;

/** One response line; `bytes` is the `{n}` block it announced, and `text` then also holds what followed the block. */
export type ImapItem = { text: string; bytes?: Uint8Array };
export type ImapReply = { items: ImapItem[]; status: string };

/** A password, or the short-lived token of a browser sign-in (XOAUTH2). */
export type Credential = string | { accessToken: string };

export const xoauth2 = (username: string, accessToken: string) =>
	btoa(String.fromCharCode(...new TextEncoder().encode(`user=${username}\x01auth=Bearer ${accessToken}\x01\x01`)));

export const quote = (value: string) => `"${value.replace(/[\r\n]+/g, "").replace(/(["\\])/g, "\\$1")}"`;

export class Imap {
	private reader: ReadableStreamDefaultReader<Uint8Array>;
	private writer: WritableStreamDefaultWriter<Uint8Array>;
	private buffer = new Uint8Array(0);
	private tag = 0;
	private encoder = new TextEncoder();
	private decoder = new TextDecoder();
	private selected = "";
	capabilities = "";

	private constructor(private socket: MailSocket) {
		this.reader = socket.readable.getReader();
		this.writer = socket.writable.getWriter();
	}

	static async open(connect: Connect, endpoint: Endpoint, username: string, credential: Credential): Promise<Imap> {
		const socket = await connect({ hostname: endpoint.host, port: endpoint.port, tls: endpoint.security === "tls" ? "on" : "starttls" });
		const session = new Imap(socket);
		try {
			if (!(await session.readLine()).startsWith("* OK")) throw new Error("The mail server did not greet us");
			if (endpoint.security === "starttls") {
				await session.command("STARTTLS");
				session.upgrade();
			}
			await session.command(typeof credential === "string"
				? `LOGIN ${quote(username)} ${quote(credential)}`
				: `AUTHENTICATE XOAUTH2 ${xoauth2(username, credential.accessToken)}`);
			session.capabilities = (await session.command("CAPABILITY")).items.map((item) => item.text).join(" ").toUpperCase();
			return session;
		} catch (error) {
			await session.close();
			throw error;
		}
	}

	private upgrade(): void {
		this.reader.releaseLock();
		this.writer.releaseLock();
		this.socket = this.socket.startTls();
		this.reader = this.socket.readable.getReader();
		this.writer = this.socket.writable.getWriter();
		this.buffer = new Uint8Array(0);
	}

	async close(): Promise<void> {
		await this.write("Z99 LOGOUT\r\n").catch(() => undefined);
		await this.socket.close();
	}

	private async fill(): Promise<void> {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const result = await Promise.race([
			this.reader.read(),
			new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("The mail server did not answer in time")), TIMEOUT_MS); }),
		]).finally(() => clearTimeout(timer));
		if (result.done) throw new Error("The mail server closed the connection");
		const joined = new Uint8Array(this.buffer.length + result.value.length);
		joined.set(this.buffer);
		joined.set(result.value, this.buffer.length);
		this.buffer = joined;
	}

	private async readLine(): Promise<string> {
		let from = 0;
		while (true) {
			for (let index = from; index < this.buffer.length - 1; index += 1) {
				if (this.buffer[index] === 13 && this.buffer[index + 1] === 10) {
					const line = this.decoder.decode(this.buffer.subarray(0, index));
					this.buffer = this.buffer.subarray(index + 2);
					return line;
				}
			}
			from = Math.max(0, this.buffer.length - 1);
			if (this.buffer.length > MAX_LINE) throw new Error("The mail server sent a line that is too long");
			await this.fill();
		}
	}

	private async readBytes(length: number): Promise<Uint8Array> {
		if (length > MAX_MESSAGE_BYTES) throw new Error("The mail server sent a message that is too large");
		while (this.buffer.length < length) await this.fill();
		const bytes = this.buffer.slice(0, length);
		this.buffer = this.buffer.subarray(length);
		return bytes;
	}

	private async write(text: string): Promise<void> {
		await this.writer.write(this.encoder.encode(text));
	}

	/** `literal` is sent when the server asks for it (APPEND, non-ASCII search); `tail` follows it on the same command. */
	async command(text: string, literal?: Uint8Array, tail = ""): Promise<ImapReply> {
		const tag = `A${++this.tag}`;
		// Only the verb goes into errors: a LOGIN line holds the password.
		const verb = text.startsWith("UID ") ? text.split(" ").slice(0, 2).join(" ") : text.split(" ")[0];
		await this.write(`${tag} ${text}${literal ? ` {${literal.length}}` : ""}\r\n`);
		const items: ImapItem[] = [];
		let waiting = !!literal;
		while (true) {
			const line = await this.readLine();
			if (line.startsWith(`${tag} `)) {
				const status = line.slice(tag.length + 1);
				if (!/^OK\b/i.test(status)) throw new Error(`Mail server refused ${verb}: ${status.slice(0, 200)}`);
				return { items, status };
			}
			if (waiting && line.startsWith("+")) {
				await this.writer.write(literal!);
				await this.write(`${tail}\r\n`);
				waiting = false;
				continue;
			}
			// A refused token is explained in a challenge; an empty answer gets the final NO.
			if (text.startsWith("AUTHENTICATE") && line.startsWith("+")) {
				await this.write("\r\n");
				continue;
			}
			const size = line.match(/\{(\d+)\}$/);
			if (size) {
				const bytes = await this.readBytes(Number(size[1]));
				items.push({ text: `${line} ${await this.readLine()}`, bytes });
			} else items.push({ text: line });
		}
	}

	/** Opens a folder for reading and writing, and says where it ends. */
	async select(path: string): Promise<{ uidValidity: number; uidNext: number }> {
		const reply = await this.command(`SELECT ${quote(path)}`);
		this.selected = path;
		const text = [...reply.items.map((item) => item.text), reply.status].join("\n");
		const read = (name: string) => Number(text.match(new RegExp(`\\[${name} (\\d+)\\]`, "i"))?.[1] ?? 0);
		return { uidValidity: read("UIDVALIDITY"), uidNext: read("UIDNEXT") };
	}

	async ensureSelected(path: string): Promise<void> {
		if (this.selected !== path) await this.select(path);
	}

	/** UIDs in the open folder that match, ascending. */
	async search(criteria: string, literal?: Uint8Array): Promise<number[]> {
		const reply = await this.command(`UID SEARCH ${criteria}`, literal);
		return reply.items
			.flatMap((item) => (item.text.startsWith("* SEARCH") ? item.text.slice(8).trim().split(/\s+/) : []))
			.map(Number)
			.filter((uid) => Number.isInteger(uid) && uid > 0)
			.sort((a, b) => a - b);
	}
}
