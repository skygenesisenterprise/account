import {
	boolean,
	index,
	jsonb,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
} from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";
import { organization } from "./account";
import { user } from "./user";

/**
 * Activity domain tables.
 *
 * `activity_events` stores normalized domain events, `user_activities` is the
 * per-user Activity feed (read state included) and `user_notifications` tracks
 * in-app notification delivery. Preferences, subscriptions and deliveries are
 * separate so the feed and the delivery channels stay independent concerns.
 */

export interface ActivityPayload {
	title: string;
	body?: string;
	excerpt?: string;
	link?: string;
	actorName?: string;
	actorImage?: string | null;
	teamId?: string;
	teamName?: string;
	channelId?: string;
	channelName?: string;
	postId?: string;
	replyId?: string;
	conversationId?: string;
	invitationId?: string;
	emoji?: string;
	actorType?: "user" | "agent" | "system";
}

export const activityEvents = pgTable(
	"activity_events",
	{
		id: text("id")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		organizationId: text("organization_id").references(() => organization.id, {
			onDelete: "cascade",
		}),
		actorId: text("actor_id").references(() => user.id, {
			onDelete: "set null",
		}),
		eventType: text("event_type").notNull(),
		resourceType: text("resource_type").notNull(),
		resourceId: text("resource_id").notNull(),
		payload: jsonb("payload").$type<ActivityPayload>().notNull(),
		dedupeKey: text("dedupe_key"),
		createdAt: timestamp("created_at").notNull().defaultNow(),
	},
	(table) => [
		index("activity_event_org_created_idx").on(
			table.organizationId,
			table.createdAt,
		),
		index("activity_event_type_created_idx").on(
			table.eventType,
			table.createdAt,
		),
		uniqueIndex("activity_event_dedupe_unique").on(table.dedupeKey),
	],
);

export const userActivities = pgTable(
	"user_activities",
	{
		id: text("id")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		eventId: text("event_id")
			.notNull()
			.references(() => activityEvents.id, { onDelete: "cascade" }),
		organizationId: text("organization_id").references(() => organization.id, {
			onDelete: "cascade",
		}),
		readAt: timestamp("read_at"),
		savedAt: timestamp("saved_at"),
		archivedAt: timestamp("archived_at"),
		dedupeKey: text("dedupe_key"),
		createdAt: timestamp("created_at").notNull().defaultNow(),
	},
	(table) => [
		uniqueIndex("user_activity_user_event_unique").on(
			table.userId,
			table.eventId,
		),
		uniqueIndex("user_activity_user_dedupe_unique").on(
			table.userId,
			table.dedupeKey,
		),
		index("user_activity_user_org_created_idx").on(
			table.userId,
			table.organizationId,
			table.createdAt,
		),
		index("user_activity_user_read_idx").on(table.userId, table.readAt),
		index("user_activity_user_archived_created_idx").on(
			table.userId,
			table.archivedAt,
			table.createdAt,
		),
		index("user_activity_event_idx").on(table.eventId),
	],
);

export const userNotifications = pgTable(
	"user_notifications",
	{
		id: text("id")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		eventId: text("event_id")
			.notNull()
			.references(() => activityEvents.id, { onDelete: "cascade" }),
		organizationId: text("organization_id").references(() => organization.id, {
			onDelete: "cascade",
		}),
		deliveryStatus: text("delivery_status").notNull().default("delivered"),
		deliveredAt: timestamp("delivered_at").notNull().defaultNow(),
		readAt: timestamp("read_at"),
		createdAt: timestamp("created_at").notNull().defaultNow(),
	},
	(table) => [
		uniqueIndex("user_notification_user_event_unique").on(
			table.userId,
			table.eventId,
		),
		index("user_notification_user_created_idx").on(
			table.userId,
			table.createdAt,
		),
		index("user_notification_event_idx").on(table.eventId),
	],
);

export const notificationPreferences = pgTable(
	"notification_preferences",
	{
		id: text("id")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		eventType: text("event_type").notNull(),
		inAppEnabled: boolean("in_app_enabled").notNull().default(true),
		pushEnabled: boolean("push_enabled").notNull().default(false),
		emailEnabled: boolean("email_enabled").notNull().default(false),
		soundEnabled: boolean("sound_enabled").notNull().default(false),
		updatedAt: timestamp("updated_at").notNull().defaultNow(),
	},
	(table) => [
		uniqueIndex("notification_preference_user_type_unique").on(
			table.userId,
			table.eventType,
		),
	],
);

export const activitySubscriptions = pgTable(
	"activity_subscriptions",
	{
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		resourceType: text("resource_type").notNull(),
		resourceId: text("resource_id").notNull(),
		createdAt: timestamp("created_at").notNull().defaultNow(),
	},
	(table) => [
		primaryKey({
			columns: [table.userId, table.resourceType, table.resourceId],
		}),
		index("activity_subscription_resource_idx").on(
			table.resourceType,
			table.resourceId,
		),
	],
);

export const notificationDeliveries = pgTable(
	"notification_deliveries",
	{
		id: text("id")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		notificationId: text("notification_id")
			.notNull()
			.references(() => userNotifications.id, { onDelete: "cascade" }),
		channel: text("channel").notNull(),
		status: text("status").notNull(),
		attemptedAt: timestamp("attempted_at").notNull().defaultNow(),
		deliveredAt: timestamp("delivered_at"),
		error: text("error"),
		createdAt: timestamp("created_at").notNull().defaultNow(),
	},
	(table) => [
		index("notification_delivery_notification_idx").on(table.notificationId),
	],
);

export type ActivityEvent = typeof activityEvents.$inferSelect;
export type UserActivity = typeof userActivities.$inferSelect;
export type UserNotification = typeof userNotifications.$inferSelect;
export type NotificationPreference = typeof notificationPreferences.$inferSelect;
