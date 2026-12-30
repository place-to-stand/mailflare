import assert from "node:assert/strict";
import test from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { loadComponent } from "../../../tests/helpers/dom-component.mjs";

const { default: BookingPage } = await loadComponent("extensions/plugin-app-booking/src/pages/booking/page.tsx", {
	"next/link": `export default function Link(props) { return <a {...props} />; }`,
	"@/components/app-toaster": `export function AppToaster() { return null; }`,
	"@/components/language-provider": `const t = (key) => key; export const useLanguage = () => ({ t });`,
	"@/components/route-loading-bar-portal": `export function RouteLoadingBarPortal() { return null; }`,
	"@/components/sidebar-state": `export const useSidebar = () => ({ minimal: false, mobile: false });`,
	"@/lib/auth/client": `export const authFetch = (...args) => globalThis.fetch(...args);`,
	"@/plugins/app-pages": `export function AppSlot() { return null; }`,
	"./bookings-list": `export function BookingsList() { return null; }`,
});

test("the public Booking header link requires a username", async (t) => {
	const header = document.createElement("div");
	header.id = "calendar-header-slot";
	const container = document.createElement("div");
	document.body.append(header, container);
	const root = createRoot(container);
	t.after(async () => {
		await act(() => root.unmount());
		header.remove();
		container.remove();
	});

	let respond;
	t.mock.method(globalThis, "fetch", () => new Promise((resolve) => { respond = resolve; }));
	await act(() => root.render(createElement(BookingPage)));
	const whileLoading = header.querySelector("a")?.getAttribute("href");

	await act(() => respond(Response.json({
		events: [],
		username: "booking-host",
		currentUser: { id: "host", email: "host@example.test", name: "Host" },
		canManageHosts: false,
	})));

	assert.equal(whileLoading, undefined);
	assert.equal(header.querySelector("a")?.getAttribute("href"), "/c/booking-host");
});
