import { sendNotificationEvent } from "@aether-meet/server/utils/notifications/dispatch";

/**
 * Team and channel event names. They reuse the existing generic notification
 * dispatcher (`sendNotificationEvent`) so organization notification channels
 * subscribed to these event names receive them without a parallel transport.
 */
export const TEAM_EVENTS = {
	teamCreated: "team.created",
	teamUpdated: "team.updated",
	teamDeleted: "team.deleted",
	teamMemberAdded: "team.member.added",
	teamMemberRemoved: "team.member.removed",
	teamInvitationCreated: "team.invitation.created",
	channelCreated: "channel.created",
	channelUpdated: "channel.updated",
	channelDeleted: "channel.deleted",
	channelPostCreated: "channel.post.created",
	channelPostUpdated: "channel.post.updated",
	channelPostDeleted: "channel.post.deleted",
	channelReplyCreated: "channel.reply.created",
	channelReactionCreated: "channel.reaction.created",
} as const;

export type TeamEventName = (typeof TEAM_EVENTS)[keyof typeof TEAM_EVENTS];

export interface TeamEventInput {
	organizationId: string;
	event: TeamEventName;
	title: string;
	message: string;
	/** Extra context kept in the log line; never sent as secrets. */
	metadata?: Record<string, string | undefined>;
}

/**
 * Best-effort event publication. Delivery follows the organization's enabled
 * notification destinations; failures never break the main mutation. Realtime
 * WebSocket subscriptions are not wired on the API server yet, so the UI uses
 * polling like the existing conversation workspace.
 */
export const emitTeamEvent = async ({
	organizationId,
	event,
	title,
	message,
	metadata,
}: TeamEventInput): Promise<void> => {
	try {
		await sendNotificationEvent({ organizationId, event, title, message });
	} catch (error) {
		console.error(
			`[team-events] Failed to publish ${event}`,
			metadata ?? {},
			error,
		);
	}
};
