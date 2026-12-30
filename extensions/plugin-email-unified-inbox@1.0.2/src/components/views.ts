import {
	Archive,
	BellOff,
	CalendarClock,
	Clock,
	FileText,
	Inbox,
	Send,
	ShieldAlert,
	Star,
	Tag,
	Trash2,
} from "@mailflare/plugin-sdk/host/components/icons";
import type { TranslationKey } from "@mailflare/plugin-sdk/host/lib/i18n/types";

/** The views over all inboxes, in menu order. */
export const VIEWS = [
	{ href: "/inbox", labelKey: "navigation.inbox" as TranslationKey, icon: Inbox },
	{ href: "/promotions", labelKey: "navigation.promotions" as TranslationKey, icon: Tag },
	{ href: "/starred", labelKey: "navigation.starred" as TranslationKey, icon: Star },
	{ href: "/snoozed", labelKey: "navigation.snoozed" as TranslationKey, icon: Clock },
	{ href: "/sent", labelKey: "navigation.sent" as TranslationKey, icon: Send },
	{ href: "/scheduled", labelKey: "navigation.scheduled" as TranslationKey, icon: CalendarClock },
	{ href: "/drafts", labelKey: "navigation.drafts" as TranslationKey, icon: FileText },
	{ href: "/archived", labelKey: "navigation.archived" as TranslationKey, icon: Archive },
	{ href: "/spam", labelKey: "navigation.spam" as TranslationKey, icon: ShieldAlert },
	{ href: "/trash", labelKey: "navigation.trash" as TranslationKey, icon: Trash2 },
	{ href: "/subscriptions", labelKey: "navigation.subscriptions" as TranslationKey, icon: BellOff },
];
