"use client";

import { ActivitySwitches } from "@mailflare/plugin-sdk/host/components/activity/activity-switches";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { PageHeader } from "@mailflare/plugin-sdk/host/design-system";

export default function BookingSettingsPage() {
	const { t } = useLanguage();
	return <div className="space-y-8">
		<PageHeader title={t("calendar.bookings")} />
		<ActivitySwitches app="app-booking" />
	</div>;
}
