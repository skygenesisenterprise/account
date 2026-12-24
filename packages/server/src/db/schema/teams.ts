import { relations, sql } from "drizzle-orm";
import {
	boolean,
	index,
	integer,
	jsonb,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
} from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";
import { member, organization } from "./account";
import { user } from "./user";

export const TEAM_ROLES = ["owner", "co-owner", "member", "guest"] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

export const TEAM_VISIBILITIES = ["organization", "private"] as const;
export type TeamVisibility = (typeof TEAM_VISIBILITIES)[number];

export const CHANNEL_TYPES = ["standard", "private", "shared"] as const;
export type ChannelType = (typeof CHANNEL_TYPES)[number];

export const INVITATION_STATUSES = [
	"pending",
	"accepted",
	"declined",
	"cancelled",
	"expired",
] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

/**
 * Teams: persistent collaboration spaces inside an organization.
 * A team always belongs to exactly one organization and is isolated per
 * organization; membership is stored separately in `team_members`.
 */
export const team = pgTable(
	"teams",
	{
		id: text("id")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		description: text("description").notNull().default(""),
		avatar: text("avatar"),
		visibility: text("visibility", { enum: TEAM_VISIBILITIES })
			.notNull()
			.default("organization"),
		createdById: text("created_by_id").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at").notNull().defaultNow(),
		updatedAt: timestamp("updated_at").notNull().defaultNow(),
	},
	(table) => [
		index("team_organization_idx").on(table.organizationId),
		uniqueIndex("team_organization_name_unique").on(
			table.organizationId,
			table.name,
		),
	],
);

export const teamMember = pgTable(
	"team_members",
	{
		teamId: text("team_id")
			.notNull()
			.references(() => team.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		role: text("role", { enum: TEAM_ROLES }).notNull().default("member"),
		lastReadAt: timestamp("last_read_at").notNull().defaultNow(),
		createdAt: timestamp("created_at").notNull().defaultNow(),
	},
	(table) => [
		primaryKey({ columns: [table.teamId, table.userId] }),
		index("team_member_user_idx").on(table.userId),
		index("team_member_organization_idx").on(table.organizationId),
	],
);

export const teamInvitation = pgTable(
	"team_invitations",
	{
		id: text("id")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		teamId: text("team_id")
			.notNull()
			.references(() => team.id, { onDelete: "cascade" }),
		email: text("email").notNull(),
		role: text("role", { enum: TEAM_ROLES }).notNull().default("member"),
		status: text("status", { enum: INVITATION_STATUSES })
			.notNull()
			.default("pending"),
		token: text("token").notNull().unique(),
		invitedById: text("invited_by_id").references(() => user.id, {
			onDelete: "set null",
		}),
		expiresAt: timestamp("expires_at").notNull(),
		createdAt: timestamp("created_at").notNull().defaultNow(),
		respondedAt: timestamp("responded_at"),
	},
	(table) => [
		index("team_invitation_team_idx").on(table.teamId),
		index("team_invitation_email_idx").on(table.email),
		index("team_invitation_organization_idx").on(table.organizationId),
	],
);

export const teamChannel = pgTable(
	"team_channels",
	{
		id: text("id")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		teamId: text("team_id")
			.notNull()
			.references(() => team.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		description: text("description").notNull().default(""),
		type: text("type", { enum: CHANNEL_TYPES }).notNull().default("standard"),
		isPrimary: boolean("is_primary").notNull().default(false),
		sortOrder: integer("sort_order").notNull().default(0),
		createdById: text("created_by_id").references(() => user.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at").notNull().defaultNow(),
		updatedAt: timestamp("updated_at").notNull().defaultNow(),
	},
	(table) => [
		index("team_channel_team_idx").on(table.teamId),
		index("team_channel_organization_idx").on(table.organizationId),
		uniqueIndex("team_channel_team_name_unique").on(table.teamId, table.name),
	],
);

/** Explicit membership for private/shared channels (standard channels use team membership). */
export const channelMember = pgTable(
	"channel_members",
	{
		channelId: text("channel_id")
			.notNull()
			.references(() => teamChannel.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		role: text("role", { enum: TEAM_ROLES }).notNull().default("member"),
		createdAt: timestamp("created_at").notNull().defaultNow(),
	},
	(table) => [
		primaryKey({ columns: [table.channelId, table.userId] }),
		index("channel_member_user_idx").on(table.userId),
	],
);

export const channelPost = pgTable(
	"channel_posts",
	{
		id: text("id")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		channelId: text("channel_id")
			.notNull()
			.references(() => teamChannel.id, { onDelete: "cascade" }),
		authorId: text("author_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		content: text("content").notNull(),
		mentions: jsonb("mentions").$type<string[]>().notNull().default([]),
		createdAt: timestamp("created_at").notNull().defaultNow(),
		updatedAt: timestamp("updated_at").notNull().defaultNow(),
		editedAt: timestamp("edited_at"),
	},
	(table) => [
		index("channel_post_channel_created_idx").on(
			table.channelId,
			table.createdAt,
		),
		index("channel_post_organization_idx").on(table.organizationId),
		index("channel_post_author_idx").on(table.authorId),
	],
);

export const channelReply = pgTable(
	"channel_replies",
	{
		id: text("id")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		postId: text("post_id")
			.notNull()
			.references(() => channelPost.id, { onDelete: "cascade" }),
		authorId: text("author_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		content: text("content").notNull(),
		mentions: jsonb("mentions").$type<string[]>().notNull().default([]),
		createdAt: timestamp("created_at").notNull().defaultNow(),
		updatedAt: timestamp("updated_at").notNull().defaultNow(),
		editedAt: timestamp("edited_at"),
	},
	(table) => [
		index("channel_reply_post_created_idx").on(table.postId, table.createdAt),
		index("channel_reply_organization_idx").on(table.organizationId),
	],
);

export const channelReaction = pgTable(
	"channel_reactions",
	{
		id: text("id")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		postId: text("post_id")
			.notNull()
			.references(() => channelPost.id, { onDelete: "cascade" }),
		replyId: text("reply_id").references(() => channelReply.id, {
			onDelete: "cascade",
		}),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		emoji: text("emoji").notNull(),
		createdAt: timestamp("created_at").notNull().defaultNow(),
	},
	(table) => [
		index("channel_reaction_post_idx").on(table.postId),
		index("channel_reaction_reply_idx").on(table.replyId),
		uniqueIndex("channel_reaction_post_user_emoji_unique")
			.on(table.postId, table.userId, table.emoji)
			.where(sql`reply_id is null`),
		uniqueIndex("channel_reaction_reply_user_emoji_unique")
			.on(table.replyId, table.userId, table.emoji)
			.where(sql`reply_id is not null`),
	],
);

export const teamRelations = relations(team, ({ one, many }) => ({
	organization: one(organization, {
		fields: [team.organizationId],
		references: [organization.id],
	}),
	creator: one(user, {
		fields: [team.createdById],
		references: [user.id],
	}),
	members: many(teamMember),
	channels: many(teamChannel),
	invitations: many(teamInvitation),
}));

export const teamMemberRelations = relations(teamMember, ({ one }) => ({
	team: one(team, {
		fields: [teamMember.teamId],
		references: [team.id],
	}),
	user: one(user, {
		fields: [teamMember.userId],
		references: [user.id],
	}),
	organization: one(organization, {
		fields: [teamMember.organizationId],
		references: [organization.id],
	}),
}));

export const teamInvitationRelations = relations(
	teamInvitation,
	({ one }) => ({
		team: one(team, {
			fields: [teamInvitation.teamId],
			references: [team.id],
		}),
		organization: one(organization, {
			fields: [teamInvitation.organizationId],
			references: [organization.id],
		}),
		inviter: one(user, {
			fields: [teamInvitation.invitedById],
			references: [user.id],
		}),
	}),
);

export const teamChannelRelations = relations(teamChannel, ({ one, many }) => ({
	team: one(team, {
		fields: [teamChannel.teamId],
		references: [team.id],
	}),
	organization: one(organization, {
		fields: [teamChannel.organizationId],
		references: [organization.id],
	}),
	members: many(channelMember),
	posts: many(channelPost),
}));

export const channelMemberRelations = relations(channelMember, ({ one }) => ({
	channel: one(teamChannel, {
		fields: [channelMember.channelId],
		references: [teamChannel.id],
	}),
	user: one(user, {
		fields: [channelMember.userId],
		references: [user.id],
	}),
}));

export const channelPostRelations = relations(
	channelPost,
	({ one, many }) => ({
		channel: one(teamChannel, {
			fields: [channelPost.channelId],
			references: [teamChannel.id],
		}),
		author: one(user, {
			fields: [channelPost.authorId],
			references: [user.id],
		}),
		replies: many(channelReply),
		reactions: many(channelReaction),
	}),
);

export const channelReplyRelations = relations(
	channelReply,
	({ one, many }) => ({
		post: one(channelPost, {
			fields: [channelReply.postId],
			references: [channelPost.id],
		}),
		author: one(user, {
			fields: [channelReply.authorId],
			references: [user.id],
		}),
		reactions: many(channelReaction),
	}),
);

export const channelReactionRelations = relations(
	channelReaction,
	({ one }) => ({
		post: one(channelPost, {
			fields: [channelReaction.postId],
			references: [channelPost.id],
		}),
		reply: one(channelReply, {
			fields: [channelReaction.replyId],
			references: [channelReply.id],
		}),
		user: one(user, {
			fields: [channelReaction.userId],
			references: [user.id],
		}),
	}),
);

export type Team = typeof team.$inferSelect;
export type TeamMember = typeof teamMember.$inferSelect;
export type TeamChannel = typeof teamChannel.$inferSelect;
export type ChannelPost = typeof channelPost.$inferSelect;
export type ChannelReply = typeof channelReply.$inferSelect;
export type ChannelReaction = typeof channelReaction.$inferSelect;
