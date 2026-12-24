import type { ActivityFilter } from "@account/server/activity";
import type { NextRouter } from "next/router";

/** Query parameter that opens the Activity notification settings dialog. */
export const ACTIVITY_SETTINGS_PARAM = "settings";

export function activityFilterHref(filter: ActivityFilter): string {
	return filter === "all"
		? "/meet/activity"
		: `/meet/activity?filter=${filter}`;
}

/**
 * Updates Activity query parameters without dropping the active category or
 * other view state. Used by the sidebar, header and settings dialog so the
 * notification settings dialog can be opened from both shell panes.
 */
export function updateActivityQuery(
	router: Pick<NextRouter, "query" | "push">,
	patch: Record<string, string | null>,
): void {
	const query: Record<string, string> = {};
	for (const [key, value] of Object.entries(router.query)) {
		if (typeof value === "string") query[key] = value;
	}
	for (const [key, value] of Object.entries(patch)) {
		if (value === null) delete query[key];
		else query[key] = value;
	}
	void router.push({ pathname: "/meet/activity", query }, undefined, {
		shallow: true,
		scroll: false,
	});
}

export function openActivityNotificationSettings(
	router: Pick<NextRouter, "query" | "push">,
): void {
	updateActivityQuery(router, { [ACTIVITY_SETTINGS_PARAM]: "notifications" });
}

export function closeActivityNotificationSettings(
	router: Pick<NextRouter, "query" | "push">,
): void {
	updateActivityQuery(router, { [ACTIVITY_SETTINGS_PARAM]: null });
}
