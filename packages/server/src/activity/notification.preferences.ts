import { db } from "@aether-meet/server/db";
import {
	notificationPreferences,
	type NotificationPreference,
} from "@aether-meet/server/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import {
	ACTIVITY_CATEGORIES,
	ACTIVITY_CATEGORY_LABELS,
	type ActivityCategory,
} from "./activity.types";
import { NOTIFICATION_CHANNELS } from "./notification.channels";

type PreferenceCtx = { user: { id: string } };

export interface CategoryPreference {
	category: ActivityCategory;
	label: string;
	inAppEnabled: boolean;
	pushEnabled: boolean;
	emailEnabled: boolean;
	soundEnabled: boolean;
}

const preferenceKey = (category: ActivityCategory) => `category:${category}`;

export async function resolveInAppEnabled(
	userId: string,
	eventType: string,
	category: ActivityCategory,
): Promise<boolean> {
	const rows = await db
		.select({
			eventType: notificationPreferences.eventType,
			inAppEnabled: notificationPreferences.inAppEnabled,
		})
		.from(notificationPreferences)
		.where(
			and(
				eq(notificationPreferences.userId, userId),
				inArray(notificationPreferences.eventType, [
					eventType,
					preferenceKey(category),
					"*",
				]),
			),
		);
	const exact = rows.find((row) => row.eventType === eventType);
	if (exact) return exact.inAppEnabled;
	const byCategory = rows.find(
		(row) => row.eventType === preferenceKey(category),
	);
	if (byCategory) return byCategory.inAppEnabled;
	const global = rows.find((row) => row.eventType === "*");
	return global?.inAppEnabled ?? true;
}

export async function getNotificationPreferences(ctx: PreferenceCtx) {
	const rows = await db
		.select()
		.from(notificationPreferences)
		.where(eq(notificationPreferences.userId, ctx.user.id));

	const findRow = (key: string): NotificationPreference | undefined =>
		rows.find((row) => row.eventType === key);
	const global = findRow("*");

	const categories: CategoryPreference[] = ACTIVITY_CATEGORIES.map(
		(category) => {
			const row = findRow(preferenceKey(category));
			return {
				category,
				label: ACTIVITY_CATEGORY_LABELS[category],
				inAppEnabled:
					row?.inAppEnabled ?? global?.inAppEnabled ?? true,
				pushEnabled: row?.pushEnabled ?? false,
				emailEnabled: row?.emailEnabled ?? false,
				soundEnabled: row?.soundEnabled ?? false,
			};
		},
	);

	return {
		categories,
		channels: NOTIFICATION_CHANNELS.map((channel) => ({ ...channel })),
	};
}

export async function updateNotificationPreferences(
	ctx: PreferenceCtx,
	input: {
		categories: Array<{
			category: ActivityCategory;
			inAppEnabled?: boolean;
			pushEnabled?: boolean;
			emailEnabled?: boolean;
			soundEnabled?: boolean;
		}>;
	},
) {
	const now = new Date();
	for (const update of input.categories) {
		const key = preferenceKey(update.category);
		const existing = await db.query.notificationPreferences.findFirst({
			where: and(
				eq(notificationPreferences.userId, ctx.user.id),
				eq(notificationPreferences.eventType, key),
			),
		});
		if (existing) {
			await db
				.update(notificationPreferences)
				.set({
					inAppEnabled: update.inAppEnabled ?? existing.inAppEnabled,
					pushEnabled: false,
					emailEnabled: false,
					soundEnabled: update.soundEnabled ?? existing.soundEnabled,
					updatedAt: now,
				})
				.where(eq(notificationPreferences.id, existing.id));
		} else {
			await db.insert(notificationPreferences).values({
				userId: ctx.user.id,
				eventType: key,
				inAppEnabled: update.inAppEnabled ?? true,
				pushEnabled: false,
				emailEnabled: false,
				soundEnabled: update.soundEnabled ?? false,
				updatedAt: now,
			});
		}
	}
	return getNotificationPreferences(ctx);
}
