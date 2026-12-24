import {
	boolean,
	index,
	jsonb,
	pgTable,
	primaryKey,
	text,
	timestamp,
} from "drizzle-orm/pg-core";
import { organization } from "./account";
import { user } from "./user";

/**
 * Per-user navigation customization. Order, pinned apps and hidden apps are
 * stored as application ids from the central navigation registry. The server
 * applies organization policy on top of these preferences: a forced app can
 * never be hidden by a user.
 */
export const userNavigationPreference = pgTable("user_navigation_preference", {
	userId: text("user_id")
		.notNull()
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	order: jsonb("order").$type<string[]>().notNull().default([]),
	pinned: jsonb("pinned").$type<string[]>().notNull().default([]),
	hidden: jsonb("hidden").$type<string[]>().notNull().default([]),
	updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/**
 * Organization-level application policy. `enabled = false` hides an app for
 * every member of the organization. `forced = true` makes an app mandatory:
 * members see it and cannot hide it. Absence of a row means enabled and not
 * forced (the default).
 */
export const organizationAppPolicy = pgTable(
	"organization_app_policy",
	{
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		appId: text("app_id").notNull(),
		enabled: boolean("enabled").notNull().default(true),
		forced: boolean("forced").notNull().default(false),
		updatedAt: timestamp("updated_at").notNull().defaultNow(),
	},
	(table) => [
		primaryKey({ columns: [table.organizationId, table.appId] }),
		index("organization_app_policy_organization_idx").on(table.organizationId),
	],
);

export type UserNavigationPreference =
	typeof userNavigationPreference.$inferSelect;
export type OrganizationAppPolicy = typeof organizationAppPolicy.$inferSelect;
