"use client";

import p1 from "./pages/booking/page";
import p2 from "./pages/book/[userId]/page";
import p3 from "./pages/book/[userId]/[eventId]/page";
import p4 from "./pages/(admin)/general/page";

/** Screens and layouts by the name the thin files in src/app ask for. */
export default {
	"booking": p1,
	"book/[userId]": p2,
	"book/[userId]/[eventId]": p3,
	"admin/general": p4,
};
