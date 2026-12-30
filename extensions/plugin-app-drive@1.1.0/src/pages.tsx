"use client";

import p1 from "./pages/(drive)/drive/page";
import p2 from "./pages/d/[token]/page";
import p3 from "./pages/(drive)/layout";
import p4 from "./pages/(admin)/general/page";

/** Screens and layouts by the name the thin files in src/app ask for. */
export default {
	"drive": p1,
	"d/[token]": p2,
	"layout": p3,
	"admin/general": p4,
};
