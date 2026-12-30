import { definePlugin } from "@mailflare/plugin-sdk";

/**
 * The Booking app. Its screens, routes and data still live in core and are reached through the app registry;
 * this package is what puts the app in a build, lets an admin turn it on or off, and states what it depends on.
 */
export default definePlugin({
	id: "app-booking",
	version: "1.1.0",
	mailflare: ">=0.5.0",
	name: "Booking",
	description: "Public booking pages and availability.",
	capabilities: [],
	registers: {
		// Off until the administrator switches one on. Never the page's title or anything about a guest.
		activities: [
			{ type: "booking.page_created", label: "Booking page created" },
			{ type: "booking.page_changed", label: "Booking page changed" },
			{ type: "booking.page_deleted", label: "Booking page deleted" },
			{ type: "booking.created", label: "Booking made" },
			{ type: "booking.cancelled", label: "Booking cancelled" },
		],
		"app.badge": async (ctx) => (await import("./system/lib/booking/badge")).upcomingBookingCount(ctx),
	},
});
