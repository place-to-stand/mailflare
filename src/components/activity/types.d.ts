export type ActivitySwitchItem = {
	type: string;
	label: string;
	description?: string;
	group: string;
	app?: string;
	on: boolean;
};

export type ActivitySwitchChange = Pick<ActivitySwitchItem, "type" | "on">;
