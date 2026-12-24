import { db } from "@aether-meet/server/db";
import {
	activityEvents,
	notificationDeliveries,
	notificationPreferences,
	userActivities,
	userNotifications,
} from "@aether-meet/server/db/schema";
import { and, inArray } from "drizzle-orm";
import type { ActivityCategory } from "./activity.types";
import {
	ACTIVITY_EVENT_REGISTRY,
	isActivityEventType,
} from "./event.registry";
import {
	activityPayloadSchema,
	activityRecipientSchema,
	type PublishActivityEventInput,
} from "./event.schemas";

export interface PublishActivityResult {
	eventId: string | null;
	delivered: number;
	skipped: number;
}

const emptyResult = (): PublishActivityResult => ({
	eventId: null,
	delivered: 0,
	skipped: 0,
});

/**
 * Validates a domain event and writes one activity row plus one in-app
 * notification per opted-in recipient. Idempotence is enforced by unique
 * per-recipient dedupe keys and optional event dedupe keys. Failures are
 * logged and never break the originating mutation.
 */
export async function publishActivityEvent(
	input: PublishActivityEventInput,
): Promise<PublishActivityResult> {
	if (!isActivityEventType(input.eventType)) {
		console.error("[activity] Unknown event type", input.eventType);
		return emptyResult();
	}
	const eventType = input.eventType;
	const definition = ACTIVITY_EVENT_REGISTRY[eventType];
	if (!definition.available) {
		console.warn("[activity] Event source is not available yet", eventType);
		return emptyResult();
	}

	const payloadParsed = activityPayloadSchema.safeParse(input.payload);
	if (!payloadParsed.success) {
		console.error(
			"[activity] Invalid event payload",
			eventType,
			payloadParsed.error.flatten(),
		);
		return emptyResult();
	}
	const recipientsParsed = activityRecipientSchema.array().safeParse(
		input.recipients,
	);
	if (!recipientsParsed.success) {
		console.error(
			"[activity] Invalid recipients",
			eventType,
			recipientsParsed.error.flatten(),
		);
		return emptyResult();
	}

	const recipients = recipientsParsed.data.filter(
		(recipient) => recipient.userId !== input.actorId,
	);
	if (recipients.length === 0) return emptyResult();

	const payload = payloadParsed.data;
	const category: ActivityCategory = definition.category;
	const recipientIds = [...new Set(recipients.map((r) => r.userId))];

	try {
		const result = await db.transaction(async (tx) => {
			let eventId: string | null = null;

			if (input.dedupeKey) {
				const [inserted] = await tx
					.insert(activityEvents)
					.values({
						organizationId: input.organizationId,
						actorId: input.actorId,
						eventType,
						resourceType: input.resourceType,
						resourceId: input.resourceId,
						payload,
						dedupeKey: input.dedupeKey,
					})
					.onConflictDoNothing({ target: activityEvents.dedupeKey })
					.returning({ id: activityEvents.id });
				eventId = inserted?.id ?? null;
			} else {
				const [inserted] = await tx
					.insert(activityEvents)
					.values({
						organizationId: input.organizationId,
						actorId: input.actorId,
						eventType,
						resourceType: input.resourceType,
						resourceId: input.resourceId,
						payload,
					})
					.returning({ id: activityEvents.id });
				eventId = inserted?.id ?? null;
			}

			if (!eventId) {
				return { eventId: null, delivered: 0, skipped: recipients.length };
			}

			const prefRows = await tx
				.select({
					userId: notificationPreferences.userId,
					eventType: notificationPreferences.eventType,
					inAppEnabled: notificationPreferences.inAppEnabled,
				})
				.from(notificationPreferences)
				.where(
					and(
						inArray(notificationPreferences.userId, recipientIds),
						inArray(notificationPreferences.eventType, [
							eventType,
							`category:${category}`,
							"*",
						]),
					),
				);

			let delivered = 0;
			let skipped = 0;
			for (const recipient of recipients) {
				const rows = prefRows.filter(
					(row) => row.userId === recipient.userId,
				);
				const exact = rows.find((row) => row.eventType === eventType);
				const byCategory = rows.find(
					(row) => row.eventType === `category:${category}`,
				);
				const global = rows.find((row) => row.eventType === "*");
				const inAppEnabled =
					exact?.inAppEnabled ?? byCategory?.inAppEnabled ?? global?.inAppEnabled ?? true;

				if (!inAppEnabled) {
					skipped += 1;
					continue;
				}

				const [activity] = await tx
					.insert(userActivities)
					.values({
						userId: recipient.userId,
						eventId,
						organizationId: input.organizationId,
						dedupeKey: recipient.dedupeKey ?? null,
					})
					.onConflictDoNothing()
					.returning({ id: userActivities.id });

				if (!activity) {
					skipped += 1;
					continue;
				}

				const [notification] = await tx
					.insert(userNotifications)
					.values({
						userId: recipient.userId,
						eventId,
						organizationId: input.organizationId,
						deliveryStatus: "delivered",
					})
					.onConflictDoNothing()
					.returning({ id: userNotifications.id });

				if (notification) {
					await tx.insert(notificationDeliveries).values({
						notificationId: notification.id,
						channel: "in_app",
						status: "delivered",
						deliveredAt: new Date(),
					});
				}
				delivered += 1;
			}

			return { eventId, delivered, skipped };
		});

		return result;
	} catch (error) {
		console.error(`[activity] Failed to publish ${eventType}`, error);
		return emptyResult();
	}
}
