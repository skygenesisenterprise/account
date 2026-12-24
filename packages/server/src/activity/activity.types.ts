export const ACTIVITY_CATEGORIES = [
	"chat",
	"teams",
	"channels",
	"meetings",
	"calls",
	"contacts",
	"copilot",
] as const;
export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number];

export const ACTIVITY_CATEGORY_LABELS: Record<ActivityCategory, string> = {
	chat: "Chat",
	teams: "Teams",
	channels: "Channels",
	meetings: "Meetings",
	calls: "Calls",
	contacts: "Contacts",
	copilot: "Copilot",
};

export const ACTIVITY_FILTERS = [
	"all",
	"unread",
	"mentions",
	"replies",
	"reactions",
	"teams",
	"meetings",
	"invitations",
	"calls",
	"copilot",
] as const;
export type ActivityFilter = (typeof ACTIVITY_FILTERS)[number];

export const ACTIVITY_FILTER_LABELS: Record<ActivityFilter, string> = {
	all: "All",
	unread: "Unread",
	mentions: "Mentions",
	replies: "Replies",
	reactions: "Reactions",
	teams: "Teams",
	meetings: "Meetings",
	invitations: "Invitations",
	calls: "Calls",
	copilot: "Copilot",
};

export interface ActivityFilterOption {
	id: ActivityFilter;
	label: string;
}

export const ACTIVITY_EVENT_TYPES = {
	chatMessageMentioned: "chat.message.mentioned",
	chatConversationInvited: "chat.conversation.invited",
	chatMessageReplied: "chat.message.replied",
	chatMessageReacted: "chat.message.reacted",
	teamsMemberAdded: "teams.member.added",
	teamsMemberRoleChanged: "teams.member.role_changed",
	teamsInvitationCreated: "teams.invitation.created",
	channelsPostMentioned: "channels.post.mentioned",
	channelsPostReplied: "channels.post.replied",
	channelsPostReacted: "channels.post.reacted",
	meetingsInvitationCreated: "meetings.invitation.created",
	meetingsUpdated: "meetings.updated",
	meetingsCancelled: "meetings.cancelled",
	meetingsReminder: "meetings.reminder",
	meetingsStartingSoon: "meetings.starting_soon",
	meetingsSummaryCompleted: "meetings.summary.completed",
	callsMissed: "calls.missed",
	contactsInvitationReceived: "contacts.invitation.received",
	contactsInvitationAccepted: "contacts.invitation.accepted",
	copilotSummaryCompleted: "copilot.summary.completed",
	copilotDocumentGenerated: "copilot.document.generated",
	copilotTaskCompleted: "copilot.task.completed",
	copilotApprovalRequired: "copilot.approval.required",
	copilotAttentionRequired: "copilot.attention.required",
	copilotTaskFailed: "copilot.task.failed",
} as const;

export type ActivityEventType =
	(typeof ACTIVITY_EVENT_TYPES)[keyof typeof ACTIVITY_EVENT_TYPES];

export interface ActivityFeedItem {
	id: string;
	eventId: string;
	readAt: Date | null;
	createdAt: Date;
	eventType: ActivityEventType;
	category: ActivityCategory;
	resourceType: string;
	resourceId: string;
	title: string;
	body: string | null;
	excerpt: string | null;
	link: string | null;
	emoji: string | null;
	categoryLabel: string;
	eventLabel: string;
	savedAt: Date | null;
	actor: {
		id: string;
		name: string;
		email: string;
		image: string | null;
		type: "user" | "agent" | "system";
	} | null;
	teamId: string | null;
	channelId: string | null;
	postId: string | null;
	replyId: string | null;
	conversationId: string | null;
	invitationId: string | null;
}

export interface ActivityFeedResult {
	items: ActivityFeedItem[];
	nextCursor: string | null;
	unreadCount: number;
}
