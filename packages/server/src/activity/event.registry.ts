import {
	ACTIVITY_CATEGORIES,
	ACTIVITY_FILTERS,
	ACTIVITY_FILTER_LABELS,
	type ActivityCategory,
	type ActivityEventType,
	type ActivityFilter,
	type ActivityFilterOption,
} from "./activity.types";

export interface ActivityEventDefinition {
	category: ActivityCategory;
	/** Short label shown in the feed metadata. */
	label: string;
	/** Extra filter buckets this event belongs to (all/unread are implicit). */
	filters: readonly ActivityFilter[];
	/** False when the source domain is not implemented yet. */
	available: boolean;
}

const def = (
	category: ActivityCategory,
	label: string,
	filters: readonly ActivityFilter[],
	available: boolean,
): ActivityEventDefinition => ({ category, label, filters, available });

export const ACTIVITY_EVENT_REGISTRY: Record<
	ActivityEventType,
	ActivityEventDefinition
> = {
	"chat.message.mentioned": def("chat", "Chat mention", ["mentions"], true),
	"chat.conversation.invited": def(
		"chat",
		"Conversation invitation",
		["invitations"],
		true,
	),
	"chat.message.replied": def("chat", "Reply", ["replies"], true),
	"chat.message.reacted": def("chat", "Reaction", ["reactions"], true),
	"teams.member.added": def("teams", "Team member added", ["teams"], true),
	"teams.member.role_changed": def("teams", "Role changed", ["teams"], true),
	"teams.invitation.created": def(
		"teams",
		"Team invitation",
		["invitations", "teams"],
		true,
	),
	"channels.post.mentioned": def(
		"channels",
		"Channel mention",
		["mentions", "teams"],
		true,
	),
	"channels.post.replied": def(
		"channels",
		"Channel reply",
		["replies", "teams"],
		true,
	),
	"channels.post.reacted": def(
		"channels",
		"Channel reaction",
		["reactions", "teams"],
		true,
	),
	"meetings.invitation.created": def(
		"meetings",
		"Meeting invitation",
		["invitations", "meetings"],
		false,
	),
	"meetings.updated": def("meetings", "Meeting updated", ["meetings"], false),
	"meetings.cancelled": def("meetings", "Meeting cancelled", ["meetings"], false),
	"meetings.reminder": def("meetings", "Meeting reminder", ["meetings"], false),
	"meetings.starting_soon": def(
		"meetings",
		"Meeting starting soon",
		["meetings"],
		false,
	),
	"meetings.summary.completed": def(
		"meetings",
		"Meeting summary",
		["meetings"],
		false,
	),
	"calls.missed": def("calls", "Missed call", ["calls"], false),
	"contacts.invitation.received": def(
		"contacts",
		"Contact invitation",
		["invitations"],
		false,
	),
	"contacts.invitation.accepted": def(
		"contacts",
		"Contact invitation accepted",
		[],
		false,
	),
	"copilot.summary.completed": def(
		"copilot",
		"Copilot summary",
		["copilot"],
		false,
	),
	"copilot.document.generated": def(
		"copilot",
		"Copilot document",
		["copilot"],
		false,
	),
	"copilot.task.completed": def("copilot", "Copilot task", ["copilot"], false),
	"copilot.approval.required": def(
		"copilot",
		"Copilot approval",
		["copilot"],
		false,
	),
	"copilot.attention.required": def(
		"copilot",
		"Copilot attention",
		["copilot"],
		false,
	),
	"copilot.task.failed": def("copilot", "Copilot failure", ["copilot"], false),
};

export function isActivityEventType(value: string): value is ActivityEventType {
	return Object.prototype.hasOwnProperty.call(ACTIVITY_EVENT_REGISTRY, value);
}

export function isActivityCategory(value: string): value is ActivityCategory {
	return (ACTIVITY_CATEGORIES as readonly string[]).includes(value);
}

export function getActivityEventTypesForFilter(
	filter: ActivityFilter,
): ActivityEventType[] {
	if (filter === "all" || filter === "unread") {
		return Object.keys(ACTIVITY_EVENT_REGISTRY) as ActivityEventType[];
	}
	return (Object.keys(ACTIVITY_EVENT_REGISTRY) as ActivityEventType[]).filter(
		(type) =>
			ACTIVITY_EVENT_REGISTRY[type].available &&
			ACTIVITY_EVENT_REGISTRY[type].filters.includes(filter),
	);
}

/**
 * Filters shown by the Activity UI. All and Unread always exist; every other
 * filter is exposed only when at least one event source is available.
 */
export function getAvailableActivityFilters(): ActivityFilterOption[] {
	return ACTIVITY_FILTERS.filter((filter) => {
		if (filter === "all" || filter === "unread") return true;
		return Object.values(ACTIVITY_EVENT_REGISTRY).some(
			(definition) =>
				definition.available && definition.filters.includes(filter),
		);
	}).map((id) => ({ id, label: ACTIVITY_FILTER_LABELS[id] }));
}
