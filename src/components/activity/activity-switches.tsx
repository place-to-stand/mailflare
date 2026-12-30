"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { useLanguage } from "@/components/language-provider";
import { Panel, Section, SectionGroup, SectionHeading, Skeleton, SwitchRow } from "@/design-system";
import { useCurrentUser } from "@/hooks/use-current-user";
import type { TranslationKey } from "@/lib/i18n/types";
import type { ActivitySwitchChange, ActivitySwitchItem } from "./types";
import { activityGroupName, fetchActivitySwitches, groupActivitySwitches, saveActivitySwitch } from "./utils";

const KEY = ["activity-settings"];

/**
 * Which activities are written to Admin -> Activity. With `app`, only that app's switches, as a section of its settings
 * screen; nothing when it has none. Only the primary administrator sees it.
 */
export function ActivitySwitches({ app }: { app?: string }) {
	const { t } = useLanguage();
	const user = useCurrentUser();
	const queryClient = useQueryClient();
	const allowed = !!user?.isPrimaryAdmin;
	const query = useQuery({ queryKey: KEY, queryFn: fetchActivitySwitches, enabled: allowed });
	const save = useMutation({
		mutationFn: saveActivitySwitch,
		// One after another, so quick clicks end on the last one.
		scope: { id: "activity-switches" },
		onMutate: async (change: ActivitySwitchChange) => {
			await queryClient.cancelQueries({ queryKey: KEY });
			setOn(change);
		},
		onError: (error, change) => {
			setOn({ type: change.type, on: !change.on });
			toast.error(error instanceof Error ? error.message : t("activity.switches.saveFailed"));
		},
		onSuccess: (_saved, change) => {
			const label = query.data?.find((item) => item.type === change.type)?.label ?? change.type;
			toast.success(t(change.on ? "activity.switches.turnedOn" : "activity.switches.turnedOff", { label: t(label as TranslationKey) }), { id: `activity-${change.type}` });
			return queryClient.invalidateQueries({ queryKey: ["activity"] });
		},
	});

	function setOn(change: ActivitySwitchChange) {
		queryClient.setQueryData<ActivitySwitchItem[]>(KEY, (items) => items?.map((item) => (item.type === change.type ? { ...item, on: change.on } : item)));
	}

	if (!allowed) return null;
	if (query.isError) return app ? null : <p role="alert" className="text-sm text-fg-muted">{t("activity.switches.loadFailed")}</p>;
	if (query.isLoading) return app ? null : <Skeleton className="h-24 w-full" />;
	const items = (query.data ?? []).filter((item) => !app || item.app === app);
	if (!items.length) return null;

	const rows = (list: ActivitySwitchItem[]) => (
		<div className="divide-y divide-line-subtle">
			{list.map((item) => (
				<SwitchRow
					key={item.type}
					id={`activity-${item.type}`}
					label={t(item.label as TranslationKey)}
					info={item.description ? t(item.description as TranslationKey) : undefined}
					checked={item.on}
					onCheckedChange={(on) => save.mutate({ type: item.type, on })}
				/>
			))}
		</div>
	);

	const groups = groupActivitySwitches(items);
	return (
		<div className="space-y-2">
			{app && groups.length === 1 ? (
				<section className="space-y-4">
					<SectionHeading title={t("activity.switches.title")} />
					<Panel>{rows(items)}</Panel>
				</section>
			) : (
				<SectionGroup title={app ? t("activity.switches.title") : undefined}>
					{groups.map(([group, list]) => <Section key={group} title={activityGroupName(group, t)}>{rows(list)}</Section>)}
				</SectionGroup>
			)}
			<p className="text-sm text-fg-muted">{t("activity.switches.hint")}</p>
		</div>
	);
}
