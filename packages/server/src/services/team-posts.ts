import {
	ACTIVITY_EVENT_TYPES,
	publishActivityEvent,
} from "@aether-meet/server/activity";
import { db } from "@aether-meet/server/db";
import {
	channelPost,
	channelReaction,
	channelReply,
	teamMember,
	user,
} from "@aether-meet/server/db/schema";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNull, lt, or } from "drizzle-orm";
import { TEAM_EVENTS, emitTeamEvent } from "./team-events";
import { canModerateChannel, parseMentions } from "./team-policy";
import { getChannelContext, type TeamCtx } from "./teams";

type ReactionRow = {
	postId: string;
	replyId: string | null;
	userId: string;
	emoji: string;
};

const summarizeReactions = (
	rows: readonly ReactionRow[],
	currentUserId: string,
) => {
	const map = new Map<
		string,
		{ emoji: string; count: number; reactedByMe: boolean }
	>();
	for (const row of rows) {
		const entry = map.get(row.emoji) ?? {
			emoji: row.emoji,
			count: 0,
			reactedByMe: false,
		};
		entry.count += 1;
		if (row.userId === currentUserId) entry.reactedByMe = true;
		map.set(row.emoji, entry);
	}
	return [...map.values()];
};

async function getMentionCandidates(teamId: string) {
	const rows = await db
		.select({
			id: user.id,
			firstName: user.firstName,
			lastName: user.lastName,
			email: user.email,
		})
		.from(teamMember)
		.innerJoin(user, eq(teamMember.userId, user.id))
		.where(eq(teamMember.teamId, teamId));
	return rows;
}

const authorFrom = (row: {
	authorId: string;
	firstName: string | null;
	lastName: string | null;
	email: string;
	image: string | null;
}) => {
	const full = `${row.firstName ?? ""} ${row.lastName ?? ""}`.trim();
	return {
		id: row.authorId,
		name: full || row.email || "Unknown user",
		email: row.email,
		image: row.image,
	};
};

export async function listChannelPosts(
	ctx: TeamCtx,
	input: { channelId: string; limit?: number; cursor?: string | null },
) {
	const { channel, organizationId, teamRole, team } = await getChannelContext(
		ctx,
		input.channelId,
	);
	const limit = Math.min(Math.max(input.limit ?? 30, 1), 100);

	let cursorClause;
	if (input.cursor) {
		const [cursorPost] = await db
			.select({ createdAt: channelPost.createdAt, id: channelPost.id })
			.from(channelPost)
			.where(
				and(
					eq(channelPost.id, input.cursor),
					eq(channelPost.channelId, input.channelId),
					eq(channelPost.organizationId, organizationId),
				),
			)
			.limit(1);
		if (cursorPost) {
			cursorClause = or(
				lt(channelPost.createdAt, cursorPost.createdAt),
				and(
					eq(channelPost.createdAt, cursorPost.createdAt),
					lt(channelPost.id, cursorPost.id),
				),
			);
		}
	}

	const rows = await db
		.select({
			id: channelPost.id,
			channelId: channelPost.channelId,
			content: channelPost.content,
			mentions: channelPost.mentions,
			createdAt: channelPost.createdAt,
			updatedAt: channelPost.updatedAt,
			editedAt: channelPost.editedAt,
			authorId: channelPost.authorId,
			firstName: user.firstName,
			lastName: user.lastName,
			email: user.email,
			image: user.image,
		})
		.from(channelPost)
		.innerJoin(user, eq(channelPost.authorId, user.id))
		.where(
			and(
				eq(channelPost.channelId, input.channelId),
				eq(channelPost.organizationId, organizationId),
				cursorClause,
			),
		)
		.orderBy(desc(channelPost.createdAt), desc(channelPost.id))
		.limit(limit);

	const nextCursor = rows.length === limit ? (rows[rows.length - 1]?.id ?? null) : null;
	const postIds = rows.map((row) => row.id);

	if (postIds.length === 0) {
		return {
			items: [],
			nextCursor: null,
			channel,
			team,
			teamRole,
		};
	}

	const [replyRows, reactionRows] = await Promise.all([
		db
			.select({
				id: channelReply.id,
				postId: channelReply.postId,
				content: channelReply.content,
				mentions: channelReply.mentions,
				createdAt: channelReply.createdAt,
				updatedAt: channelReply.updatedAt,
				editedAt: channelReply.editedAt,
				authorId: channelReply.authorId,
				firstName: user.firstName,
				lastName: user.lastName,
				email: user.email,
				image: user.image,
			})
			.from(channelReply)
			.innerJoin(user, eq(channelReply.authorId, user.id))
			.where(inArray(channelReply.postId, postIds))
			.orderBy(asc(channelReply.createdAt), asc(channelReply.id)),
		db
			.select({
				postId: channelReaction.postId,
				replyId: channelReaction.replyId,
				userId: channelReaction.userId,
				emoji: channelReaction.emoji,
			})
			.from(channelReaction)
			.where(inArray(channelReaction.postId, postIds)),
	]);

	const items = [...rows].reverse().map((row) => {
		const replies = replyRows
			.filter((reply) => reply.postId === row.id)
			.map((reply) => ({
				id: reply.id,
				postId: reply.postId,
				content: reply.content,
				mentions: reply.mentions,
				createdAt: reply.createdAt,
				updatedAt: reply.updatedAt,
				editedAt: reply.editedAt,
				author: authorFrom(reply),
				reactions: summarizeReactions(
					reactionRows.filter((reaction) => reaction.replyId === reply.id),
					ctx.user.id,
				),
			}));
		return {
			id: row.id,
			channelId: row.channelId,
			content: row.content,
			mentions: row.mentions,
			createdAt: row.createdAt,
			updatedAt: row.updatedAt,
			editedAt: row.editedAt,
			author: authorFrom(row),
			reactions: summarizeReactions(
				reactionRows.filter(
					(reaction) => reaction.postId === row.id && reaction.replyId === null,
				),
				ctx.user.id,
			),
			replies,
			replyCount: replies.length,
		};
	});

	return {
		items,
		nextCursor,
		channel,
		team,
		teamRole,
	};
}

async function requirePostContext(ctx: TeamCtx, postId: string) {
	const post = await db.query.channelPost.findFirst({
		where: eq(channelPost.id, postId),
	});
	const organizationId = ctx.session.activeOrganizationId;
	if (!post || !organizationId || post.organizationId !== organizationId) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Post not found" });
	}
	const channelContext = await getChannelContext(ctx, post.channelId);
	return { post, ...channelContext };
}

export async function createPost(
	ctx: TeamCtx,
	input: { channelId: string; content: string },
) {
	const { channel, organizationId } = await getChannelContext(
		ctx,
		input.channelId,
	);
	const content = input.content.trim();
	if (content.length === 0 || content.length > 4000) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "A post must contain between 1 and 4000 characters.",
		});
	}
	const candidates = await getMentionCandidates(channel.teamId);
	const mentions = parseMentions(content, candidates);
	const [created] = await db
		.insert(channelPost)
		.values({
			organizationId,
			channelId: input.channelId,
			authorId: ctx.user.id,
			content,
			mentions,
		})
		.returning();
	if (!created) {
		throw new TRPCError({
			code: "INTERNAL_SERVER_ERROR",
			message: "Could not create the post.",
		});
	}
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.channelPostCreated,
		title: `New post in #${channel.name}`,
		message: `${ctx.user.email} posted in #${channel.name}.`,
		metadata: { teamId: channel.teamId, channelId: channel.id, postId: created.id },
	});
	const mentionRecipients = mentions.filter((userId) => userId !== ctx.user.id);
	if (mentionRecipients.length > 0) {
		await publishActivityEvent({
			organizationId,
			actorId: ctx.user.id,
			eventType: ACTIVITY_EVENT_TYPES.channelsPostMentioned,
			resourceType: "channel_post",
			resourceId: created.id,
			payload: {
				title: `You were mentioned in #${channel.name}`,
				body: `You were mentioned in #${channel.name}.`,
				excerpt: content.slice(0, 280),
				link: `/meet/teams/${channel.teamId}/channels/${channel.id}#post-${created.id}`,
				teamId: channel.teamId,
				channelId: channel.id,
				channelName: channel.name,
				postId: created.id,
			},
			dedupeKey: `channels.post.mentioned:${created.id}`,
			recipients: mentionRecipients.map((userId) => ({
				userId,
				dedupeKey: `channels.post.mentioned:${created.id}:${userId}`,
			})),
		});
	}
	return { id: created.id };
}

export async function updatePost(
	ctx: TeamCtx,
	input: { postId: string; content: string },
) {
	const { post, channel, organizationId, teamRole } = await requirePostContext(
		ctx,
		input.postId,
	);
	if (post.authorId !== ctx.user.id && !canModerateChannel(teamRole)) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Only the author or a team manager can edit this post.",
		});
	}
	const content = input.content.trim();
	if (content.length === 0 || content.length > 4000) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "A post must contain between 1 and 4000 characters.",
		});
	}
	const candidates = await getMentionCandidates(channel.teamId);
	const mentions = parseMentions(content, candidates);
	const now = new Date();
	await db
		.update(channelPost)
		.set({ content, mentions, editedAt: now, updatedAt: now })
		.where(eq(channelPost.id, post.id));
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.channelPostUpdated,
		title: `Post updated in #${channel.name}`,
		message: `${ctx.user.email} updated a post in #${channel.name}.`,
		metadata: { teamId: channel.teamId, channelId: channel.id, postId: post.id },
	});
	return { success: true };
}

export async function deletePost(ctx: TeamCtx, postId: string) {
	const { post, channel, organizationId, teamRole } = await requirePostContext(
		ctx,
		postId,
	);
	if (post.authorId !== ctx.user.id && !canModerateChannel(teamRole)) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Only the author or a team manager can delete this post.",
		});
	}
	await db.delete(channelPost).where(eq(channelPost.id, post.id));
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.channelPostDeleted,
		title: `Post deleted in #${channel.name}`,
		message: `${ctx.user.email} deleted a post in #${channel.name}.`,
		metadata: { teamId: channel.teamId, channelId: channel.id, postId: post.id },
	});
	return { success: true };
}

export async function createReply(
	ctx: TeamCtx,
	input: { postId: string; content: string },
) {
	const { post, channel, organizationId } = await requirePostContext(
		ctx,
		input.postId,
	);
	const content = input.content.trim();
	if (content.length === 0 || content.length > 4000) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "A reply must contain between 1 and 4000 characters.",
		});
	}
	const candidates = await getMentionCandidates(channel.teamId);
	const mentions = parseMentions(content, candidates);
	const previousReplyAuthors = await db
		.selectDistinct({ authorId: channelReply.authorId })
		.from(channelReply)
		.where(eq(channelReply.postId, post.id));
	const [created] = await db
		.insert(channelReply)
		.values({
			organizationId,
			postId: post.id,
			authorId: ctx.user.id,
			content,
			mentions,
		})
		.returning();
	if (!created) {
		throw new TRPCError({
			code: "INTERNAL_SERVER_ERROR",
			message: "Could not create the reply.",
		});
	}
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.channelReplyCreated,
		title: `New reply in #${channel.name}`,
		message: `${ctx.user.email} replied to a post in #${channel.name}.`,
		metadata: {
			teamId: channel.teamId,
			channelId: channel.id,
			postId: post.id,
			replyId: created.id,
		},
	});

	const replyRecipients = new Set<string>();
	if (post.authorId !== ctx.user.id) replyRecipients.add(post.authorId);
	for (const row of previousReplyAuthors) {
		if (
			row.authorId !== ctx.user.id &&
			row.authorId !== post.authorId
		) {
			replyRecipients.add(row.authorId);
		}
	}
	if (replyRecipients.size > 0) {
		await publishActivityEvent({
			organizationId,
			actorId: ctx.user.id,
			eventType: ACTIVITY_EVENT_TYPES.channelsPostReplied,
			resourceType: "channel_post",
			resourceId: post.id,
			payload: {
				title: `New reply in #${channel.name}`,
				body: `You have a new reply in #${channel.name}.`,
				excerpt: content.slice(0, 280),
				link: `/meet/teams/${channel.teamId}/channels/${channel.id}#post-${post.id}`,
				teamId: channel.teamId,
				channelId: channel.id,
				channelName: channel.name,
				postId: post.id,
				replyId: created.id,
			},
			dedupeKey: `channels.post.replied:${created.id}`,
			recipients: [...replyRecipients].map((userId) => ({
				userId,
				dedupeKey: `channels.post.replied:${created.id}:${userId}`,
			})),
		});
	}

	const replyMentionRecipients = mentions.filter(
		(userId) => userId !== ctx.user.id && !replyRecipients.has(userId),
	);
	if (replyMentionRecipients.length > 0) {
		await publishActivityEvent({
			organizationId,
			actorId: ctx.user.id,
			eventType: ACTIVITY_EVENT_TYPES.channelsPostMentioned,
			resourceType: "channel_reply",
			resourceId: created.id,
			payload: {
				title: `You were mentioned in #${channel.name}`,
				body: `You were mentioned in #${channel.name}.`,
				excerpt: content.slice(0, 280),
				link: `/meet/teams/${channel.teamId}/channels/${channel.id}#post-${post.id}`,
				teamId: channel.teamId,
				channelId: channel.id,
				channelName: channel.name,
				postId: post.id,
				replyId: created.id,
			},
			dedupeKey: `channels.reply.mentioned:${created.id}`,
			recipients: replyMentionRecipients.map((userId) => ({
				userId,
				dedupeKey: `channels.reply.mentioned:${created.id}:${userId}`,
			})),
		});
	}
	return { id: created.id };
}

async function requireReplyContext(ctx: TeamCtx, replyId: string) {
	const reply = await db.query.channelReply.findFirst({
		where: eq(channelReply.id, replyId),
	});
	const organizationId = ctx.session.activeOrganizationId;
	if (!reply || !organizationId || reply.organizationId !== organizationId) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Reply not found" });
	}
	const postContext = await requirePostContext(ctx, reply.postId);
	return { reply, ...postContext };
}

export async function updateReply(
	ctx: TeamCtx,
	input: { replyId: string; content: string },
) {
	const { reply, channel, organizationId, teamRole } = await requireReplyContext(
		ctx,
		input.replyId,
	);
	if (reply.authorId !== ctx.user.id && !canModerateChannel(teamRole)) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Only the author or a team manager can edit this reply.",
		});
	}
	const content = input.content.trim();
	if (content.length === 0 || content.length > 4000) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "A reply must contain between 1 and 4000 characters.",
		});
	}
	const candidates = await getMentionCandidates(channel.teamId);
	const now = new Date();
	await db
		.update(channelReply)
		.set({
			content,
			mentions: parseMentions(content, candidates),
			editedAt: now,
			updatedAt: now,
		})
		.where(eq(channelReply.id, reply.id));
	return { success: true };
}

export async function deleteReply(ctx: TeamCtx, replyId: string) {
	const { reply, channel, organizationId, teamRole } = await requireReplyContext(
		ctx,
		replyId,
	);
	if (reply.authorId !== ctx.user.id && !canModerateChannel(teamRole)) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Only the author or a team manager can delete this reply.",
		});
	}
	await db.delete(channelReply).where(eq(channelReply.id, reply.id));
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.channelPostUpdated,
		title: `Reply deleted in #${channel.name}`,
		message: `${ctx.user.email} deleted a reply in #${channel.name}.`,
		metadata: { teamId: channel.teamId, channelId: channel.id },
	});
	return { success: true };
}

export async function toggleReaction(
	ctx: TeamCtx,
	input: { postId: string; replyId?: string | null; emoji: string },
) {
	const { post, channel, organizationId } = await requirePostContext(
		ctx,
		input.postId,
	);
	const emoji = input.emoji.trim();
	if (emoji.length === 0 || emoji.length > 16) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Choose a valid reaction.",
		});
	}
	const replyId = input.replyId ?? null;
	let replyAuthorId: string | null = null;
	let replyContent = "";
	if (replyId) {
		const reply = await db.query.channelReply.findFirst({
			where: and(
				eq(channelReply.id, replyId),
				eq(channelReply.postId, post.id),
			),
		});
		if (!reply) {
			throw new TRPCError({ code: "NOT_FOUND", message: "Reply not found" });
		}
		replyAuthorId = reply.authorId;
		replyContent = reply.content;
	}
	const existing = await db.query.channelReaction.findFirst({
		where: and(
			eq(channelReaction.postId, post.id),
			eq(channelReaction.userId, ctx.user.id),
			eq(channelReaction.emoji, emoji),
			replyId
				? eq(channelReaction.replyId, replyId)
				: isNull(channelReaction.replyId),
		),
	});
	if (existing) {
		await db
			.delete(channelReaction)
			.where(eq(channelReaction.id, existing.id));
		return { active: false };
	}
	await db.insert(channelReaction).values({
		organizationId,
		postId: post.id,
		replyId,
		userId: ctx.user.id,
		emoji,
	});
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.channelReactionCreated,
		title: `New reaction in #${channel.name}`,
		message: `${ctx.user.email} reacted ${emoji} in #${channel.name}.`,
		metadata: {
			teamId: channel.teamId,
			channelId: channel.id,
			postId: post.id,
			replyId: replyId ?? undefined,
		},
	});
	const reactionTargetId = replyId ? replyAuthorId : post.authorId;
	if (reactionTargetId && reactionTargetId !== ctx.user.id) {
		await publishActivityEvent({
			organizationId,
			actorId: ctx.user.id,
			eventType: ACTIVITY_EVENT_TYPES.channelsPostReacted,
			resourceType: "channel_post",
			resourceId: post.id,
			payload: {
				title: `New reaction in #${channel.name}`,
				body: `You received a ${emoji} reaction on your ${replyId ? "reply" : "post"} in #${channel.name}.`,
				excerpt: (replyId ? replyContent : post.content).slice(0, 280),
				emoji,
				link: `/meet/teams/${channel.teamId}/channels/${channel.id}#post-${post.id}`,
				teamId: channel.teamId,
				channelId: channel.id,
				channelName: channel.name,
				postId: post.id,
				replyId: replyId ?? undefined,
			},
			recipients: [
				{
					userId: reactionTargetId,
					dedupeKey: `channels.post.reacted:${post.id}:${replyId ?? "post"}:${reactionTargetId}`,
				},
			],
		});
	}
	return { active: true };
}
