/**
 * BACKWARD COMPATIBILITY ONLY. What apps had on the admin and settings screens before they registered it themselves
 * (`mailflare.app.settings`). Installs pin their app versions, so a release that registers nothing (Email up to 1.0.4,
 * Calendar, Drive and Contacts likewise) gets these entries and core's own screens. An app that declares `settings`,
 * even an empty list, never reads this. Nothing new belongs here.
 */
import type { LegacyAppSettings } from "./app-settings-types";

export const legacyAppSettings: Record<string, LegacyAppSettings> = {
	"app-email": {
		general: true,
		settings: [
			{ scope: "admin", page: "admin/mailboxes", address: "/mailboxes", label: "admin.nav.mailboxes", group: "admin.nav.email", icon: "mail", permission: "none", description: "admin.section.mailboxes", search: ["mailboxes.", "mailbox."] },
			{ scope: "admin", page: "admin/deliverability", address: "/deliverability", label: "admin.nav.deliverability", group: "admin.nav.email", icon: "shield-alert", permission: "domains", search: ["deliverability.", "dmarc.", "mtasts.", "tls."] },
			{ scope: "admin", page: "admin/routing", address: "/routing", label: "admin.nav.routing", group: "admin.nav.email", icon: "route", permission: "domains", search: ["routingAdmin."] },
			{ scope: "admin", page: "admin/webhooks", address: "/webhooks", label: "admin.nav.webhooks", group: "admin.nav.email", icon: "webhook", permission: "primary", search: ["webhooks."] },
			{ scope: "admin", page: "admin/spam-filter", address: "/spam-filter", label: "admin.nav.spamFilter", group: "admin.nav.email", icon: "shield-check", permission: "primary", search: ["spamFilter."] },
			{ scope: "user", page: "settings/inbox", address: "inbox", label: "settings.nav.inbox", slot: "general", icon: "inbox", mainPage: true, search: ["settingsPage.inbox.", "settings.recipient.", "settings.compose.", "settings.shortcuts.", "settings.spam.", "settings.promotions.", "settings.remoteContent.", "settings.trash.", "settings.autoReply.", "rules.", "routing."], children: [{ id: "subscriptions", label: "navigation.subscriptions" }, { id: "rules", label: "settings.nav.rules" }, { id: "send-as", label: "settingsPage.inbox.sendAs", when: "send-as" }] },
			{ scope: "user", page: "admin/mailboxes", address: "mailboxes", label: "admin.nav.mailboxes", slot: "mailbox", icon: "mail", permission: "mailboxes", search: ["mailboxes.", "mailbox.", "aliases."] },
		],
	},
	"app-calendar": { general: true, settings: [] },
	"app-drive": { general: true, settings: [] },
	"app-contacts": { general: true, settings: [] },
};
