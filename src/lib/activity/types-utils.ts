/** The activity types of the system and how registered ones join them. Pure, so it runs in tests. */
import type { ActivityFilter, ActivityPlugin, ActivityType } from "./types";

/** Shown whatever the switches say. */
export const ALWAYS_SHOWN_ACTIONS = ["auth.login", "auth.logout"];

const TYPE_NAME = /^[a-z0-9_-]+(\.[a-z0-9_-]+)+$/;
const EMAIL_APP = "app-email";

function core(group: string, type: string, actions: string[] = [type], extra: Partial<ActivityType> = {}): ActivityType {
	return { type, label: `activity.type.${type}`, group, actions, ...extra };
}

/** Email's switches come in two sections: the mail itself, and the setup around it. */
const EMAIL_ADMIN_GROUP = "email_admin";
const emailGroup = (type: string) => (type.startsWith("email.mailbox_") ? EMAIL_ADMIN_GROUP : "email");
const email = (type: string, actions?: string[], extra: Partial<ActivityType> = {}) => core("email", type, actions, { app: EMAIL_APP, ...extra });

export const CORE_ACTIVITY_TYPES: readonly ActivityType[] = [
	core("signins", "signin.sso", ["auth.oidc_login"]),
	core("signins", "signin.passkey", ["auth.passkey_verified"]),
	core("signins", "signin.device", ["auth.device_login"]),
	core("signins", "signin.mfa_verified", ["auth.mfa_verified"]),
	core("signins", "signin.mfa_failed", ["auth.second_factor_failed"]),
	core("signins", "auth.wrong_password"),
	core("security", "security.password", ["auth.password_set", "auth.password_changed", "auth.password_removed", "auth.password_reset", "auth.admin_password_reset"]),
	core("security", "security.passkeys", ["auth.passkey_setup", "auth.passkey_added", "auth.passkey_removed", "auth.passkey_renamed"]),
	core("security", "security.login_email", ["auth.login_email_changed"]),
	core("security", "security.app_passwords", ["auth.app_password_created", "auth.app_password_revoked"]),
	core("security", "security.recovery", ["auth.recovery_started", "auth.recovery_completed", "auth.admin_recovery_created"]),
	core("security", "security.sso_link", ["auth.oidc_linked", "auth.oidc_unlinked"]),
	core("security", "security.two_factor_on"),
	core("security", "security.two_factor_off"),
	core("security", "security.recovery_codes"),
	core("security", "security.device_signed_out"),
	core("security", "security.access_denied", undefined, { description: "activity.describe.security.access_denied" }),
	core("accounts", "account.created"),
	core("accounts", "account.deleted"),
	core("accounts", "account.role_changed"),
	core("accounts", "account.forwarding_changed"),
	core("accounts", "account.suspended"),
	core("accounts", "account.enabled"),
	core("admin", "admin.plugins", ["plugin.*"]),
	core("admin", "admin.domain_deletion", ["domain.delete_scheduled", "domain.delete_cancelled", "domain.force_delete"]),
	core("admin", "domain.added"),
	core("admin", "domain.provider_changed"),
	core("admin", "admin.backup_restored", ["backup.restored"]),
	core("admin", "backup.downloaded"),
	core("admin", "api_key.created"),
	core("admin", "api_key.deleted"),
	core("admin", "workspace.settings_changed"),
	core("admin", "workspace.security_changed"),
	email("email.sent", ["email.send"]),
	email("email.received", undefined, { description: "activity.describe.email.received" }),
	email("email.forwarded"),
	email("email.delivery_failed"),
	email("email.deleted", ["email.delete", "email.sender_trash"], {
		// `email.delete` rows also record moves (archive, restore), and the retention job's own removals.
		match: { "email.delete": ['"permanent":true', '"status":"trash"', '"messageAction":"trash"', '"bulkAction":"trash"'] },
		exclude: ['"source":"retention"'],
	}),
	email("email.spam_reported", ["email.spam_reported", "email.spam_feedback"], { match: { "email.spam_feedback": ['"classification":"spam"'] } }),
	email("import.started"),
	email("webhook.created", undefined, { group: EMAIL_ADMIN_GROUP }),
	email("webhook.deleted", undefined, { group: EMAIL_ADMIN_GROUP }),
	email("routing_rule.created", undefined, { group: EMAIL_ADMIN_GROUP }),
	email("routing_rule.changed", undefined, { group: EMAIL_ADMIN_GROUP }),
	email("routing_rule.deleted", undefined, { group: EMAIL_ADMIN_GROUP }),
	core("assistant", "ai.email_sent"),
	core("assistant", "ai.items_deleted"),
	core("assistant", "ai.settings_changed"),
	core("assistant", "ai.agent_run"),
	core("assistant", "ai.tool_called", undefined, { description: "activity.describe.ai.tool_called" }),
	core("assistant", "ai.permission_granted"),
];

const covers = (pattern: string, action: string) => (pattern.endsWith("*") ? action.startsWith(pattern.slice(0, -1)) : pattern === action);

/** The type a stored row belongs to. */
export function typeOfAction(types: readonly ActivityType[], action: string): ActivityType | undefined {
	return types.find((entry) => entry.actions.some((pattern) => covers(pattern, action)));
}

/**
 * Core types, then those of the plugins given. A plugin cannot take a name or an action that is already claimed: the
 * first one wins.
 */
export function resolveActivityTypes(plugins: readonly ActivityPlugin[], emailAppId = EMAIL_APP): ActivityType[] {
	const types: ActivityType[] = CORE_ACTIVITY_TYPES.map((entry) => (entry.app === EMAIL_APP ? { ...entry, app: emailAppId } : entry));
	const names = new Set(types.map((entry) => entry.type));
	for (const plugin of plugins) {
		for (const entry of plugin.activities ?? []) {
			const { type, label, description } = entry ?? {};
			if (typeof type !== "string" || type.length > 100 || !TYPE_NAME.test(type) || typeof label !== "string" || !label) continue;
			if (names.has(type) || ALWAYS_SHOWN_ACTIONS.includes(type) || typeOfAction(types, type)) continue;
			names.add(type);
			types.push({ type, label, description, group: plugin.id === emailAppId ? emailGroup(type) : plugin.name, app: plugin.id, actions: [type] });
		}
	}
	return types;
}

/** Which rows the activity page shows for the switches that are on. */
export function activityFilter(types: readonly ActivityType[], on: ReadonlySet<string>): ActivityFilter {
	const filter: ActivityFilter = { actions: [...ALWAYS_SHOWN_ACTIONS], prefixes: [], matched: [] };
	for (const entry of types) {
		if (!on.has(entry.type)) continue;
		for (const action of entry.actions) {
			const match = entry.match?.[action];
			if (action.endsWith("*")) filter.prefixes.push(action.slice(0, -1));
			else if (match) filter.matched.push({ action, match, exclude: entry.exclude ?? [] });
			else filter.actions.push(action);
		}
	}
	return filter;
}
