"use client";

import accounts from "./components/accounts-page";
import inboxSync from "./components/inbox-sync";
import providerPicker from "./components/provider-picker";

/** Screens, and the two pieces the system places elsewhere (the inbox and the sign-in page). */
export default {
	"accounts": accounts,
	"inbox-sync": inboxSync,
	"provider-picker": providerPicker,
};
