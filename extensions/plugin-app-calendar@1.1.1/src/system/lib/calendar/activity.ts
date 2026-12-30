import { recordOutsideInvitation } from "@mailflare/plugin-sdk/host/lib/activity/outside";
import { recordActivities, recordActivity } from "@mailflare/plugin-sdk/host/lib/activity/record";
import { readStoredAttendees } from "./stored-attendees";

type Attendees = Parameters<typeof readStoredAttendees>[0];

/** Logs deleted events, one line each: with guests under their own type. Never their titles or who the guests were. */
export async function recordEventsDeleted(env: CloudflareEnv, userId: string, events: { id: string; attendees: Attendees }[], request?: Request): Promise<void> {
	await recordActivities(env, events.map((event) => {
		const count = readStoredAttendees(event.attendees).length;
		return { type: count ? "calendar.event_with_guests_deleted" : "calendar.event_deleted", actorUserId: userId, metadata: { eventId: event.id }, request };
	}));
}

/** Logs an event that was created (`previous` is null) or changed, and guests from outside that it newly invites. */
export async function recordEventSaved(env: CloudflareEnv, userId: string, eventId: string, previous: { attendees: Attendees } | null, attendees: Attendees, request?: Request): Promise<void> {
	await recordActivity(env, { type: previous ? "calendar.event_updated" : "calendar.event_created", actorUserId: userId, metadata: { eventId }, request });
	const before = new Set(previous ? readStoredAttendees(previous.attendees).map((address) => address.toLowerCase()) : []);
	const added = readStoredAttendees(attendees).filter((address) => !before.has(address.toLowerCase()));
	await recordOutsideInvitation(env, "sent", added, { eventId, actorUserId: userId, request });
}
