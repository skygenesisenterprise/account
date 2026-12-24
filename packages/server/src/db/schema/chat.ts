import { relations } from "drizzle-orm";
import {
	type AnyPgColumn,
	boolean,
	index,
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
 * Aether Meet conversations.
 *
 * A conversation belongs to the active organization context (or to no
 * organization for personal chats). Access is always derived from
 * `conversation_member`; the server never trusts a client-supplied membership.
 */
export const conversation = pgTable(
	"conversation",
	{
		id: text("id")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		organizationId: text("organization_id").references(() => organization.id, {
			onDelete: "cascade",
		}),
		title: text("title"),
		kind: text("kind", { enum: ["chat", "group"] })
			.notNull()
			.default("chat"),
		createdById: text("created_by_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		createdAt: timestamp("created_at").notNull().defaultNow(),
		updatedAt: timestamp("updated_at").notNull().defaultNow(),
	},
	(table) => [
		index("conversation_organization_idx").on(table.organizationId),
		index("conversation_updated_idx").on(table.updatedAt),
	],
);

export const conversationMember = pgTable(
	"conversation_member",
	{
		conversationId: text("conversation_id")
			.notNull()
			.references(() => conversation.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		favorite: boolean("favorite").notNull().default(false),
		lastReadAt: timestamp("last_read_at").notNull().defaultNow(),
		createdAt: timestamp("created_at").notNull().defaultNow(),
	},
	(table) => [
		primaryKey({ columns: [table.conversationId, table.userId] }),
		index("conversation_member_user_idx").on(table.userId),
	],
);

export const message = pgTable(
	"message",
	{
		id: text("id")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		conversationId: text("conversation_id")
			.notNull()
			.references(() => conversation.id, { onDelete: "cascade" }),
		authorId: text("author_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		content: text("content").notNull(),
		parentId: text("parent_id").references((): AnyPgColumn => message.id, {
			onDelete: "set null",
		}),
		editedAt: timestamp("edited_at"),
		deletedAt: timestamp("deleted_at"),
		createdAt: timestamp("created_at").notNull().defaultNow(),
	},
	(table) => [
		index("message_conversation_created_idx").on(
			table.conversationId,
			table.createdAt,
		),
		index("message_parent_idx").on(table.parentId),
	],
);

/**
 * Per-user saved messages. Saving is private to the user who saved a message
 * and never changes the message for other conversation members.
 */
export const messageSaved = pgTable(
	"message_saved",
	{
		id: text("id")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		messageId: text("message_id")
			.notNull()
			.references(() => message.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		createdAt: timestamp("created_at").notNull().defaultNow(),
	},
	(table) => [
		uniqueIndex("message_saved_message_user_unique").on(
			table.messageId,
			table.userId,
		),
		index("message_saved_user_idx").on(table.userId),
	],
);

export const conversationRelations = relations(conversation, ({ many }) => ({
	members: many(conversationMember),
	messages: many(message),
}));

export const conversationMemberRelations = relations(
	conversationMember,
	({ one }) => ({
		conversation: one(conversation, {
			fields: [conversationMember.conversationId],
			references: [conversation.id],
		}),
		user: one(user, {
			fields: [conversationMember.userId],
			references: [user.id],
		}),
	}),
);

export const messageReaction = pgTable(
	"message_reactions",
	{
		id: text("id")
			.notNull()
			.primaryKey()
			.$defaultFn(() => nanoid()),
		messageId: text("message_id")
			.notNull()
			.references(() => message.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		emoji: text("emoji").notNull(),
		createdAt: timestamp("created_at").notNull().defaultNow(),
	},
	(table) => [
		index("message_reaction_message_idx").on(table.messageId),
		uniqueIndex("message_reaction_message_user_emoji_unique").on(
			table.messageId,
			table.userId,
			table.emoji,
		),
	],
);

export const messageRelations = relations(message, ({ one, many }) => ({
	conversation: one(conversation, {
		fields: [message.conversationId],
		references: [conversation.id],
	}),
	author: one(user, {
		fields: [message.authorId],
		references: [user.id],
	}),
	reactions: many(messageReaction),
	savedBy: many(messageSaved),
}));

export const messageReactionRelations = relations(
	messageReaction,
	({ one }) => ({
		message: one(message, {
			fields: [messageReaction.messageId],
			references: [message.id],
		}),
		user: one(user, {
			fields: [messageReaction.userId],
			references: [user.id],
		}),
	}),
);

export const messageSavedRelations = relations(messageSaved, ({ one }) => ({
	message: one(message, {
		fields: [messageSaved.messageId],
		references: [message.id],
	}),
	user: one(user, {
		fields: [messageSaved.userId],
		references: [user.id],
	}),
}));

export type MessageReaction = typeof messageReaction.$inferSelect;
export type MessageSaved = typeof messageSaved.$inferSelect;
