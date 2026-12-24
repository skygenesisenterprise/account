import { relations } from "drizzle-orm";
import {
	boolean,
	index,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { nanoid } from "nanoid";
import { z } from "zod";
import { account, apikey, organization } from "./account";
import { ssoProvider } from "./sso";

/**
 * Core Aether Meet user.
 *
 * Identity fields are kept generic so the user can be backed by local
 * credentials today and by Aether Identity (`issuer` + `subject`) without
 * changing the schema again. Hosting/billing fields (server quotas, Stripe
 * customer IDs, bookmarked templates, onboarding flags, legacy duplicate
 * createdAt) have been removed.
 */
export const user = pgTable(
	"user",
	{
		id: text("id")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		firstName: text("firstName").notNull().default(""),
		lastName: text("lastName").notNull().default(""),
		email: text("email").notNull().unique(),
		emailVerified: boolean("email_verified").notNull(),
		image: text("image"),
		createdAt: timestamp("created_at").defaultNow(),
		updatedAt: timestamp("updated_at").notNull(),
		// Authentication & security (Better Auth)
		twoFactorEnabled: boolean("two_factor_enabled"),
		twoFactorMethod: text("two_factor_method"),
		banned: boolean("banned"),
		banReason: text("ban_reason"),
		banExpires: timestamp("ban_expires"),
		// Generic administration
		role: text("role").notNull().default("user"),
		allowImpersonation: boolean("allowImpersonation").notNull().default(false),
		trustedOrigins: text("trustedOrigins").array(),
		// Aether Identity subject mapping (nullable until provisioned externally)
		issuer: text("issuer"),
		subject: text("subject"),
	},
	(table) => [
		index("user_issuer_idx").on(table.issuer),
		uniqueIndex("user_issuer_subject_idx").on(table.issuer, table.subject),
	],
);

export const usersRelations = relations(user, ({ one, many }) => ({
	account: one(account, {
		fields: [user.id],
		references: [account.userId],
	}),
	organizations: many(organization),
	apiKeys: many(apikey),
	ssoProviders: many(ssoProvider),
}));

const createSchema = createInsertSchema(user, {
	id: z.string().min(1),
}).omit({
	role: true,
	trustedOrigins: true,
	issuer: true,
	subject: true,
});

export const apiRemoveUser = createSchema
	.pick({
		id: true,
	})
	.required();

export const apiFindOneToken = createSchema
	.pick({})
	.required()
	.extend({
		token: z.string().min(1),
	});

export const apiFindOneUser = createSchema
	.pick({
		id: true,
	})
	.required();

export const apiFindOneUserByAuth = createSchema.pick({}).required();

export const apiUpdateUser = createSchema.partial().extend({
	email: z
		.string()
		.email("Please enter a valid email address")
		.min(1, "Email is required")
		.optional(),
	password: z.string().optional(),
	currentPassword: z.string().optional(),
	firstName: z.string().optional(),
	lastName: z.string().optional(),
});
