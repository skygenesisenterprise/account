import { db } from "@aether-meet/server/db";
import { notifications } from "@aether-meet/server/db/schema";
import { redactSecrets } from "@aether-meet/server/utils/security/redact";
import { and, eq } from "drizzle-orm";
import {
	sendCustomNotification,
	sendDiscordNotification,
	sendEmailNotification,
	sendGotifyNotification,
	sendLarkNotification,
	sendMattermostNotification,
	sendNtfyNotification,
	sendPushoverNotification,
	sendResendNotification,
	sendSlackNotification,
	sendTeamsNotification,
	sendTelegramNotification,
} from "./utils";

export interface GenericNotificationEvent {
	/** Organization whose notification channels should receive the event. */
	organizationId: string;
	/** Caller-defined event name; subscriptions live in `notifications.events`. */
	event: string;
	title: string;
	message: string;
	/** Optional error text; always redacted before leaving the trust boundary. */
	errorMessage?: string;
}

/**
 * Generic, channel-agnostic notification distribution.
 *
 * Channel connections (SMTP/email, Resend, Slack, Discord, Teams, Telegram,
 * Gotify, Ntfy, Mattermost, Lark, Pushover, custom webhooks) are configured
 * per organization. A channel receives an event when it is enabled and its
 * `events` list is empty (all events) or includes the event name. No
 * deployment/build/backup/server-threshold event semantics are hard-coded.
 */
export const sendNotificationEvent = async ({
	organizationId,
	event,
	title,
	message,
	errorMessage,
}: GenericNotificationEvent): Promise<void> => {
	const safeMessage = redactSecrets(message);
	const safeError = errorMessage ? redactSecrets(errorMessage) : undefined;
	const body = safeError ? `${safeMessage}\n${safeError}` : safeMessage;

	const channels = await db.query.notifications.findMany({
		where: and(
			eq(notifications.organizationId, organizationId),
			eq(notifications.enabled, true),
		),
		with: {
			email: true,
			discord: true,
			telegram: true,
			slack: true,
			resend: true,
			gotify: true,
			ntfy: true,
			mattermost: true,
			custom: true,
			lark: true,
			pushover: true,
			teams: true,
		},
	});

	await Promise.allSettled(
		channels
			.filter(
				(channel) => !channel.events?.length || channel.events.includes(event),
			)
			.map(async (channel) => {
				const subject = `${title} [${event}]`;
				if (channel.email) {
					await sendEmailNotification(channel.email, subject, body);
				}
				if (channel.resend) {
					await sendResendNotification(channel.resend, subject, body);
				}
				if (channel.slack) {
					await sendSlackNotification(channel.slack, {
						text: `${subject}\n${body}`,
					});
				}
				if (channel.discord) {
					await sendDiscordNotification(channel.discord, {
						title: subject,
						description: body.slice(0, 4000),
					});
				}
				if (channel.telegram) {
					await sendTelegramNotification(
						channel.telegram,
						`${subject}\n${body}`,
					);
				}
				if (channel.gotify) {
					await sendGotifyNotification(channel.gotify, subject, body);
				}
				if (channel.ntfy) {
					await sendNtfyNotification(channel.ntfy, title, "", "", body);
				}
				if (channel.mattermost) {
					await sendMattermostNotification(channel.mattermost, {
						text: `${subject}\n${body}`,
					});
				}
				if (channel.custom) {
					await sendCustomNotification(channel.custom, {
						event,
						title,
						message: body,
					});
				}
				if (channel.lark) {
					await sendLarkNotification(channel.lark, {
						msg_type: "text",
						content: { text: `${subject}\n${body}` },
					});
				}
				if (channel.pushover) {
					await sendPushoverNotification(channel.pushover, subject, body);
				}
				if (channel.teams) {
					await sendTeamsNotification(channel.teams, {
						title: subject,
						facts: [{ name: event, value: body.slice(0, 500) }],
					});
				}
			}),
	);
};
