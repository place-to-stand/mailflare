import { Bell, CalendarDays, HardDrive, Inbox, KeyRound, Mail, Puzzle, Route, Settings, ShieldAlert, ShieldCheck, Users, Webhook } from "@/components/icons";

/** The icon names a registered setting may use. */
const ICONS: Record<string, typeof Puzzle> = {
	bell: Bell,
	calendar: CalendarDays,
	drive: HardDrive,
	inbox: Inbox,
	key: KeyRound,
	mail: Mail,
	route: Route,
	settings: Settings,
	"shield-alert": ShieldAlert,
	"shield-check": ShieldCheck,
	users: Users,
	webhook: Webhook,
};

export function appSettingIcon(name?: string): typeof Puzzle {
	return (name && ICONS[name]) || Puzzle;
}
