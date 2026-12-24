export type ActivityDateGroupKey =
	| "today"
	| "yesterday"
	| "this_week"
	| "earlier";

export const ACTIVITY_DATE_GROUP_LABELS: Record<ActivityDateGroupKey, string> = {
	today: "Today",
	yesterday: "Yesterday",
	this_week: "This week",
	earlier: "Earlier",
};

/** View scopes shown in the horizontal Activity filter bar. */
export const ACTIVITY_VIEW_FILTERS = [
	"all",
	"unread",
	"saved",
	"today",
	"this_week",
	"earlier",
] as const;
export type ActivityViewFilter = (typeof ACTIVITY_VIEW_FILTERS)[number];

export const ACTIVITY_VIEW_LABELS: Record<ActivityViewFilter, string> = {
	all: "All",
	unread: "Unread",
	saved: "Saved",
	today: "Today",
	this_week: "This week",
	earlier: "Earlier",
};

const DAY_MS = 24 * 60 * 60 * 1000;

function toDate(value: Date | string): Date {
	return value instanceof Date ? value : new Date(value);
}

function startOfLocalDay(date: Date): Date {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Buckets an activity timestamp into the timeline sections. */
export function getActivityDateGroup(
	value: Date | string,
	now: Date = new Date(),
): ActivityDateGroupKey {
	const date = toDate(value);
	const diffDays = Math.round(
		(startOfLocalDay(now).getTime() - startOfLocalDay(date).getTime()) / DAY_MS,
	);
	if (diffDays <= 0) return "today";
	if (diffDays === 1) return "yesterday";
	if (diffDays <= 7) return "this_week";
	return "earlier";
}

export interface ActivityDateGroup<T> {
	key: ActivityDateGroupKey;
	label: string;
	items: T[];
}

/** Groups activities in display order: Today, Yesterday, This week, Earlier. */
export function groupActivitiesByDate<
	T extends { id: string; createdAt: Date | string },
>(items: readonly T[], now: Date = new Date()): ActivityDateGroup<T>[] {
	const groups: ActivityDateGroup<T>[] = [
		{ key: "today", label: ACTIVITY_DATE_GROUP_LABELS.today, items: [] },
		{
			key: "yesterday",
			label: ACTIVITY_DATE_GROUP_LABELS.yesterday,
			items: [],
		},
		{ key: "this_week", label: ACTIVITY_DATE_GROUP_LABELS.this_week, items: [] },
		{ key: "earlier", label: ACTIVITY_DATE_GROUP_LABELS.earlier, items: [] },
	];
	const byKey = new Map(groups.map((group) => [group.key, group]));
	for (const item of items) {
		const group = byKey.get(getActivityDateGroup(item.createdAt, now));
		group?.items.push(item);
	}
	return groups.filter((group) => group.items.length > 0);
}

/**
 * Matches an item against a horizontal view filter. Uses the same local day
 * buckets as the timeline so the selected view and its section headers agree.
 */
export function matchesActivityView(
	item: {
		readAt: Date | string | null;
		savedAt: Date | string | null;
		createdAt: Date | string;
	},
	view: ActivityViewFilter,
	now: Date = new Date(),
): boolean {
	switch (view) {
		case "all":
			return true;
		case "unread":
			return item.readAt === null;
		case "saved":
			return item.savedAt !== null;
		case "today":
			return getActivityDateGroup(item.createdAt, now) === "today";
		case "this_week": {
			const group = getActivityDateGroup(item.createdAt, now);
			return (
				group === "today" || group === "yesterday" || group === "this_week"
			);
		}
		case "earlier":
			return getActivityDateGroup(item.createdAt, now) === "earlier";
	}
}

/**
 * Derives whether an activity category currently has connected event publishers
 * from the server-provided available filters. Categories without a matching
 * filter are shown as "not connected" rather than offering fake controls.
 */
export function hasConnectedActivityEvents(
	category: string,
	availableFilters: readonly string[],
): boolean {
	const filters = new Set(availableFilters);
	switch (category) {
		case "chat":
			return (
				filters.has("mentions") ||
				filters.has("replies") ||
				filters.has("reactions") ||
				filters.has("invitations")
			);
		case "teams":
			return filters.has("teams") || filters.has("invitations");
		case "channels":
			return (
				filters.has("mentions") ||
				filters.has("replies") ||
				filters.has("reactions")
			);
		default:
			return filters.has(category);
	}
}

/** Compact relative timestamp used in activity rows. */
export function formatRelativeActivityTime(
	value: Date | string,
	now: Date = new Date(),
): string {
	const date = toDate(value);
	const diffMs = Math.max(0, now.getTime() - date.getTime());
	if (diffMs < 60_000) return "Just now";
	const minutes = Math.floor(diffMs / 60_000);
	if (minutes < 60) return `${minutes}m ago`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours}h ago`;
	const group = getActivityDateGroup(date, now);
	if (group === "yesterday") return "Yesterday";
	return new Intl.DateTimeFormat("en-US", {
		month: "short",
		day: "numeric",
		year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
	}).format(date);
}

/** Full local timestamp for the title attribute of activity times. */
export function formatActivityTimestamp(value: Date | string): string {
	return new Intl.DateTimeFormat("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
	}).format(toDate(value));
}
