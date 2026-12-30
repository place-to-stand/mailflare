import assert from "node:assert/strict";
import test from "node:test";
import { publicBookingFixture } from "./public-booking-fixture.mjs";

test("#605: an offered D1 slot stays booked when the calendar insert also writes the CalDAV change log", async (t) => {
	const fixture = await publicBookingFixture(t);
	const listing = await fixture.list();
	assert.equal(listing.status, 200);
	const [slot] = (await listing.json()).slots;
	assert.ok(slot, "the public booking page offers a free slot");

	const booked = await fixture.book(slot.startsAt);
	const result = await booked.json();
	const reservations = await fixture.rows("SELECT host_id, guest_email, status FROM bookings");
	const calendarChanges = await fixture.rows(`SELECT calendar_events.title, dav_changes.change_type
		FROM calendar_events JOIN dav_changes ON dav_changes.object_key = calendar_events.id`);
	assert.equal(booked.status, 200, JSON.stringify({ result, reservations, calendarChanges }));
	assert.deepEqual(result, { booked: true, startsAt: slot.startsAt, endsAt: slot.endsAt });
	assert.deepEqual(reservations, [
		{ host_id: "host", guest_email: "guest@example.net", status: "confirmed" },
	]);
	assert.deepEqual(calendarChanges, [
		{ title: "Intro with Guest", change_type: "created" },
	]);
	assert.deepEqual(fixture.messages.map(({ to }) => to).sort(), ["guest@example.net", "host@example.com"]);

	const duplicate = await fixture.book(slot.startsAt, "another@example.net");
	assert.equal(duplicate.status, 409);
	assert.deepEqual(await fixture.rows("SELECT guest_email FROM bookings"), [{ guest_email: "guest@example.net" }]);
	assert.deepEqual(await fixture.rows("SELECT title FROM calendar_events"), [{ title: "Intro with Guest" }]);
	assert.equal(fixture.messages.length, 2);
});

test("#605: a real conflict after availability releases the reservation and preserves the other meeting", async (t) => {
	const fixture = await publicBookingFixture(t, { occupySlotAfterAvailability: true });
	const listing = await fixture.list();
	assert.equal(listing.status, 200);
	const [slot] = (await listing.json()).slots;
	assert.ok(slot, "the slot was free when it was offered");

	const rejected = await fixture.book(slot.startsAt);
	assert.equal(rejected.status, 409);
	assert.deepEqual(await rejected.json(), { error: "That time is no longer available." });
	assert.deepEqual(await fixture.rows("SELECT id FROM bookings"), []);
	assert.deepEqual(await fixture.rows("SELECT id FROM calendar_events"), [{ id: "meeting" }]);
	assert.deepEqual(fixture.messages, []);
});
