"use client";

import p1 from "./pages/(calendar)/calendar/page";
import p2 from "./pages/(calendar)/layout";
import p3 from "./pages/(admin)/general/page";
import { UpcomingSidebar } from "./pages/(calendar)/upcoming-sidebar";

/** Screens and layouts by the name the thin files in src/app ask for. */
export default {
	"calendar": p1,
	"layout": p2,
	"admin/general": p3,
	"upcoming-sidebar": UpcomingSidebar,
};
