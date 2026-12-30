import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import { installDom, loadComponent } from "../../../tests/helpers/dom-component.mjs";

installDom();
globalThis.CustomEvent = window.CustomEvent;
globalThis.localStorage = window.localStorage;
const { createRoot } = await import("react-dom/client");

const source = "extensions/plugin-app-drive/src/pages/(drive)";
const icons = "ArrowDown ArrowUp ChevronRight Download ExternalLink File FileArchive FileAudio FileCode FileImage FileSpreadsheet FileText FileVideo Folder FolderInput FolderPlus HardDrive Link2 Mail MoreVertical Paperclip Pencil Plus Presentation RotateCcw Server Share2 Trash2 UploadCloud UsersRound X Copy";
const stubs = {
	"@/components/icons": "const Icon = () => null; " + icons.split(" ").map((icon) => `export const ${icon} = Icon;`).join(" "),
	"@/lib/auth/client": 'export const AUTH_SESSION_CHANGED_EVENT = "auth-changed"; export const authFetch = (...args) => globalThis.driveFetch(...args);',
	"@/components/language-provider": "const t = (key) => key; export const useLanguage = () => ({ t });",
	"@/components/sidebar-state": "export const useSidebar = () => ({});",
	"@/components/sidebar-footer": "export const PoweredBy = () => null;",
	"@/components/app-toaster": "export const AppToaster = () => null;",
	"@/components/header-search": "export const HeaderSearch = () => null;",
	"@/components/ui/button": "export const Button = ({ variant, size, ...props }) => <button {...props} />;",
	"@/components/ui/checkbox": 'export const Checkbox = (props) => <input {...props} type="checkbox" />;',
	"@/components/ui/dialog": "export const Dialog = ({ open, children }) => open ? children : null; export const DialogContent = ({ children }) => children; export const DialogHeader = DialogContent; export const DialogTitle = DialogContent;",
	"@/components/ui/input": "export const Input = (props) => <input {...props} />;",
	"@/components/ui/select": "export const Select = (props) => <select {...props} />;",
	"@/components/ui/skeleton": "export const Skeleton = () => null;",
	"@/components/ui/confirm-dialog": "export const confirmDestructive = async () => true;",
	"@/lib/drive/utils": 'export const canEditDrive = (role) => ["owner", "edit"].includes(role); export const DRIVE_MAX_FILE_BYTES = Infinity; export const formatDriveSize = String;',
	"@/lib/drive-client/drive-upload": "export const uploadDriveFile = async () => {};",
	"next/link": "export default (props) => <a {...props} />;",
	"next/navigation": 'export const usePathname = () => "/drive"; export const useRouter = () => ({}); export const useSearchParams = () => new URLSearchParams(globalThis.driveSearch);',
	"react-hot-toast": "export default { error: (text) => globalThis.driveToasts.push(['error', text]), success: (text) => globalThis.driveToasts.push(['success', text]) };",
	"./drive-columns": 'export const useDriveColumns = () => ({ template: "", widths: {} }); export const ColumnResizeHandle = () => null;',
	"./drive-owner-avatar": "export const DriveOwnerAvatar = () => null;",
	"./drive-pending-uploads": "export const DrivePendingUploads = () => null;",
	"./drive-preview": "export const DrivePreviewBody = () => null;",
	"./drive-type-filter": "export const DriveTypeFilter = () => null;",
	"./drive-upload-panel": "export const DriveUploadPanel = () => null;",
};

const { DriveNav } = await loadComponent(`${source}/drive-nav.tsx`, stubs);
const { default: DrivePage } = await loadComponent(`${source}/drive/page.tsx`, {
	...stubs,
	...Object.fromEntries(Object.entries(stubs).filter(([name]) => name.startsWith("./")).map(([name, stub]) => [`.${name}`, stub])),
});
const { DriveShareDialog } = await loadComponent(`${source}/drive-share-dialog.tsx`, stubs);
const { DriveBulkActions } = await loadComponent(`${source}/drive-bulk-actions.tsx`, stubs);

const item = (id, name) => ({ id, name, kind: "file", role: "owner", contentType: "text/plain", size: 42, updatedAt: "2026-12-20T00:00:00Z" });
const listing = (...items) => ({ items, path: [], role: "owner", storageUsed: 0, storageLimit: null });

function setup(t) {
	const container = document.body.appendChild(document.createElement("div"));
	const root = createRoot(container);
	const requests = [];
	globalThis.driveSearch = "";
	globalThis.driveToasts = [];
	globalThis.driveFetch = (url, init) => {
		const { promise, resolve } = Promise.withResolvers();
		requests.push({ url, init, resolve });
		return promise;
	};
	window.localStorage.setItem("mailflare-drive-folders-open", "1");
	t.after(async () => {
		await act(() => root.unmount());
		container.remove();
		window.localStorage.clear();
		window.dispatchEvent(new Event("auth-changed"));
	});
	return {
		requests, container,
		render: (component, props) => act(() => root.render(createElement(component, props))),
		reply: (index, data, status = 200) => act(() => requests[index].resolve(Response.json(data, { status }))),
		dispatch: (name) => act(() => window.dispatchEvent(new Event(name))),
		click: (label) => act(() => {
			const button = [...container.querySelectorAll("button")].find((button) => button.textContent === label);
			assert.ok(button, `Missing button ${label}`);
			button.click();
		}),
	};
}

test("an older folder tree cannot restore a pre-rename folder name", async (t) => {
	const ui = setup(t);
	await ui.render(DriveNav);
	await ui.dispatch("mailflare:drive-folders");
	assert.deepEqual(ui.requests.map(({ url }) => url), ["/api/drive/folders", "/api/drive/folders"]);
	await ui.reply(1, { folders: [{ id: "folder", name: "New name", parentId: null }] });
	await ui.reply(0, { folders: [{ id: "folder", name: "Old name", parentId: null }] });
	assert.match(ui.container.textContent, /New name/);
	assert.doesNotMatch(ui.container.textContent, /Old name/);
});

test("an older listing of the same folder cannot restore a deleted item", async (t) => {
	const ui = setup(t);
	globalThis.driveSearch = "folder=parent";
	await ui.render(DrivePage);
	await ui.dispatch("mailflare:drive-refresh");
	assert.deepEqual(ui.requests.map(({ url }) => url), ["/api/drive/items?view=my&parent=parent", "/api/drive/items?view=my&parent=parent"]);
	await ui.reply(1, listing(item("keep", "Keep me")));
	await ui.reply(0, listing(item("gone", "Deleted file")));
	assert.match(ui.container.textContent, /Keep me/);
	assert.doesNotMatch(ui.container.textContent, /Deleted file/);
});

test("a late share read only fills fields unaffected by a successful link change", async (t) => {
	const ui = setup(t);
	let changes = 0;
	await ui.render(DriveShareDialog, { item: item("a", "Shared file"), onChanged: () => changes++ });
	await ui.click("drive.linkEnable");
	assert.deepEqual(JSON.parse(ui.requests[1].init.body), { enabled: true });
	await ui.reply(1, { linkToken: "new-link" });
	await ui.reply(0, { shares: [{ id: "person", name: "Existing guest", role: "view" }], linkToken: null });
	assert.equal(changes, 1);
	assert.match(ui.container.textContent, /Existing guest/);
	assert.match(ui.container.textContent, /drive\.linkDisable/);
	assert.equal(ui.container.querySelector('[aria-label="drive.copyLink"]').value, "https://mail.example/d/new-link");
});

test("a partial bulk failure refreshes the file listing and sidebar and leaves the failed item selected", async (t) => {
	const ui = setup(t);
	globalThis.driveSearch = "view=trash";
	await ui.render(DrivePage);
	const file = { ...item("file", "Drive file"), trashedAt: "2026-12-20T00:00:00Z" };
	const attachment = { ...item("attachment", "Mail attachment"), trashedAt: file.trashedAt, source: { canDelete: true, messageId: "message" } };
	await ui.reply(0, listing(file, attachment));
	await act(() => ui.container.querySelector('[aria-label="drive.selectAll"]').click());

	let folderRefreshes = 0;
	const refreshTree = () => folderRefreshes++;
	window.addEventListener("mailflare:drive-folders", refreshTree);
	t.after(() => window.removeEventListener("mailflare:drive-folders", refreshTree));
	await ui.click("drive.restore");
	assert.equal(ui.requests[1].url, "/api/drive/items/bulk");
	await ui.reply(1, { count: 1 });
	assert.equal(ui.requests[2].url, "/api/drive/attachments");
	await ui.reply(2, { error: "Attachment restore failed" }, 500);
	assert.deepEqual(globalThis.driveToasts, [["error", "Attachment restore failed"]]);
	assert.equal(folderRefreshes, 1);
	assert.equal(ui.requests[3]?.url, "/api/drive/items?view=trash");
	await ui.reply(3, listing(attachment));
	assert.doesNotMatch(ui.container.textContent, /Drive file/);
	assert.match(ui.container.textContent, /Mail attachment/);
	assert.ok(ui.container.querySelector('[role="listitem"] input').checked);
});

test("a failed Drive step still stops a mixed bulk action before the attachment request", async (t) => {
	const ui = setup(t);
	let refreshed = 0;
	await ui.render(DriveBulkActions, {
		selected: [item("file", "Drive file"), { ...item("attachment", "Mail attachment"), source: {} }],
		trashView: true,
		onRefresh: () => refreshed++,
		onDone: () => assert.fail("a failed action is not complete"),
	});
	await ui.click("drive.restore");
	await ui.reply(0, { error: "Drive restore failed" }, 500);
	assert.deepEqual(ui.requests.map(({ url }) => url), ["/api/drive/items/bulk"]);
	assert.equal(refreshed, 1);
});

test("a mutation that finishes after navigation refreshes the newly opened folder", async (t) => {
	const ui = setup(t);
	globalThis.driveSearch = "view=trash";
	await ui.render(DrivePage);
	await ui.reply(0, listing({ ...item("file", "Drive file"), trashedAt: "2026-12-20T00:00:00Z" }));
	await act(() => ui.container.querySelector('[aria-label="drive.selectAll"]').click());
	await ui.click("drive.restore");
	assert.equal(ui.requests[1].url, "/api/drive/items/bulk");

	globalThis.driveSearch = "folder=destination";
	await ui.render(DrivePage);
	assert.equal(ui.requests[2].url, "/api/drive/items?view=my&parent=destination");
	await ui.reply(1, { count: 1 });
	assert.equal(ui.requests[3]?.url, "/api/drive/items?view=my&parent=destination");
	await ui.reply(3, listing(item("file", "Restored file")));
	await ui.reply(2, listing());
	assert.match(ui.container.textContent, /Restored file/);
});
