const accountDateFormatter = new Intl.DateTimeFormat(undefined, {
	month: "short",
	day: "numeric",
	year: "numeric",
});

const accountDateTimeFormatter = new Intl.DateTimeFormat(undefined, {
	month: "short",
	day: "numeric",
	year: "numeric",
	hour: "numeric",
	minute: "2-digit",
});

const accountTimeFormatter = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

export function formatAccountDateTime(value: string): string {
	return accountDateTimeFormatter.format(new Date(value));
}

/** Time of day when the sign-in was today, otherwise the date. */
export function formatAccountSignIn(value: string): string {
	const date = new Date(value);
	return date.toDateString() === new Date().toDateString() ? accountTimeFormatter.format(date) : accountDateFormatter.format(date);
}
