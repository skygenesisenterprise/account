import { db } from "@aether-meet/server/db";
import {
	activityEvents,
	member,
	user,
	userActivities,
	userNotifications,
} from "@aether-meet/server/db/schema";
import { TRPCError } from "@trpc/server";
import {
	and,
	count,
	desc,
	eq,
	gte,
	isNull,
	lt,
	or,
	sql,
	type SQL,
} from "drizzle-orm";
import {
	ACTIVITY_CATEGORY_LABELS,
	type ActivityCategory,
	type ActivityFeedItem,
	type ActivityFeedResult,
	type ActivityFilter,
} from "./activity.types";
import {
	ACTIVITY_EVENT_REGISTRY,
	getActivityEventTypesForFilter,
} from "./event.registry";

export interface ActivityCtx {
	user: { id: string; email: string };
	session: { activeOrganizationId: string };
}

interface ListFeedInput {
	filter?: ActivityFilter;
	search?: string;
	cursor?: string | null;
	limit?: number;
	period?: "all" | "today" | "week" | "month";
}

async function resolveOrganizationId(ctx: ActivityCtx): Promise<string | null> {
	const organizationId = ctx.session.activeOrganizationId?.trim() || null;
	if (!organizationId) return null;
	const membership = await db.query.member.findFirst({
		where: and(
			eq(member.organizationId, organizationId),
			eq(member.userId, ctx.user.id),
		),
	});
	if (!membership) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "You are not a member of this organization.",
		});
	}
	return organizationId;
}

/**
 * Scope conditions enforce user ownership, organization isolation and access
 * to the source resource (team membership and conversation membership).
 */
function buildScopeConditions(
	ctx: ActivityCtx,
	organizationId: string | null,
): SQL[] {
	const orgCondition = organizationId
		? eq(userActivities.organizationId, organizationId)
		: isNull(userActivities.organizationId);

	const teamAccess = sql`(
		${activityEvents.payload}->>'teamId' is null
		or ${activityEvents.eventType} = 'teams.invitation.created'
		or exists (
			select 1 from team_members tm
			where tm.team_id = ${activityEvents.payload}->>'teamId'
			and tm.user_id = ${ctx.user.id}
		)
	)`;

	const conversationAccess = sql`(
		${activityEvents.payload}->>'conversationId' is null
		or exists (
			select 1 from conversation_member cm
			where cm.conversation_id = ${activityEvents.payload}->>'conversationId'
			and cm.user_id = ${ctx.user.id}
		)
	)`;

	return [
		eq(userActivities.userId, ctx.user.id),
		orgCondition,
		isNull(userActivities.archivedAt),
		teamAccess,
		conversationAccess,
	];
}

function buildFilterConditions(
	input: ListFeedInput,
): SQL[] {
	const conditions: SQL[] = [];
	const filter = input.filter ?? "all";

	if (filter === "unread") {
		conditions.push(isNull(userActivities.readAt));
	} else if (filter !== "all") {
		const eventTypes = getActivityEventTypesForFilter(filter);
		if (eventTypes.length === 0) {
			conditions.push(sql`false`);
		} else {
			conditions.push(
				sql`${activityEvents.eventType} in (${sql.join(
					eventTypes.map((type) => sql`${type}`),
					sql`, `,
				)})`,
			);
		}
	}

	const search = input.search?.trim();
	if (search) {
		const pattern = `%${search.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
		conditions.push(sql`(
			coalesce(${activityEvents.payload}->>'title', '') ilike ${pattern} escape '\\'
			or coalesce(${activityEvents.payload}->>'body', '') ilike ${pattern} escape '\\'
			or coalesce(${activityEvents.payload}->>'excerpt', '') ilike ${pattern} escape '\\'
			or coalesce(${activityEvents.eventType}, '') ilike ${pattern} escape '\\'
		)`);
	}

	const period = input.period ?? "all";
	if (period !== "all") {
		const now = new Date();
		const start = new Date(now);
		if (period === "today") start.setUTCHours(0, 0, 0, 0);
		else if (period === "week") start.setUTCDate(start.getUTCDate() - 7);
		else start.setUTCDate(start.getUTCDate() - 30);
		conditions.push(gte(userActivities.createdAt, start));
	}

	return conditions;
}

export async function listActivityFeed(
	ctx: ActivityCtx,
	input: ListFeedInput = {},
): Promise<ActivityFeedResult> {
	const organizationId = await resolveOrganizationId(ctx);
	const scope = buildScopeConditions(ctx, organizationId);
	const limit = Math.min(Math.max(input.limit ?? 30, 1), 100);

	const conditions = [...scope, ...buildFilterConditions(input)];

	if (input.cursor) {
		const [cursorRow] = await db
			.select({
				id: userActivities.id,
				createdAt: userActivities.createdAt,
			})
			.from(userActivities)
			.innerJoin(
				activityEvents,
				eq(userActivities.eventId, activityEvents.id),
			)
			.where(and(...scope, eq(userActivities.id, input.cursor)))
			.limit(1);
		if (cursorRow) {
			conditions.push(
				or(
					lt(userActivities.createdAt, cursorRow.createdAt),
					and(
						eq(userActivities.createdAt, cursorRow.createdAt),
						lt(userActivities.id, cursorRow.id),
					),
				) as SQL,
			);
		}
	}

	const rows = await db
		.select({
			id: userActivities.id,
			eventId: userActivities.eventId,
			readAt: userActivities.readAt,
			savedAt: userActivities.savedAt,
			createdAt: userActivities.createdAt,
			eventType: activityEvents.eventType,
			resourceType: activityEvents.resourceType,
			resourceId: activityEvents.resourceId,
			payload: activityEvents.payload,
			actorId: activityEvents.actorId,
			actorFirstName: user.firstName,
			actorLastName: user.lastName,
			actorEmail: user.email,
			actorImage: user.image,
		})
		.from(userActivities)
		.innerJoin(activityEvents, eq(userActivities.eventId, activityEvents.id))
		.leftJoin(user, eq(activityEvents.actorId, user.id))
		.where(and(...conditions))
		.orderBy(desc(userActivities.createdAt), desc(userActivities.id))
		.limit(limit + 1);

	const hasMore = rows.length > limit;
	const page = hasMore ? rows.slice(0, limit) : rows;
	const nextCursor = hasMore ? (page[page.length - 1]?.id ?? null) : null;

	const items: ActivityFeedItem[] = page.map((row) => {
		const definition = ACTIVITY_EVENT_REGISTRY[row.eventType as keyof typeof ACTIVITY_EVENT_REGISTRY];
		const eventType = (definition ? row.eventType : "chat.message.mentioned") as ActivityFeedItem["eventType"];
		const category: ActivityCategory = definition?.category ?? "chat";
		const payload = row.payload ?? { title: "Activity" };
		const actorName =
			`${row.actorFirstName ?? ""} ${row.actorLastName ?? ""}`.trim() ||
			row.actorEmail ||
			payload.actorName ||
			"";
		const actorType =
			payload.actorType ?? (row.actorId ? "user" : "system");
		return {
			id: row.id,
			eventId: row.eventId,
			readAt: row.readAt,
			savedAt: row.savedAt,
			createdAt: row.createdAt,
			eventType,
			category,
			categoryLabel: ACTIVITY_CATEGORY_LABELS[category],
			eventLabel: definition?.label ?? "Activity",
			resourceType: row.resourceType,
			resourceId: row.resourceId,
			title: payload.title || ACTIVITY_CATEGORY_LABELS[category],
			body: payload.body ?? null,
			excerpt: payload.excerpt ?? null,
			link: payload.link ?? null,
			emoji: payload.emoji ?? null,
			actor:
				row.actorId || actorName || payload.actorType
					? {
							id: row.actorId ?? "",
							name:
								actorName ||
								(actorType === "agent"
									? "Copilot"
									: "Aether Meet"),
							email: row.actorEmail ?? "",
							image: row.actorImage ?? payload.actorImage ?? null,
							type: actorType,
						}
					: null,
			teamId: payload.teamId ?? null,
			channelId: payload.channelId ?? null,
			postId: payload.postId ?? null,
			replyId: payload.replyId ?? null,
			conversationId: payload.conversationId ?? null,
			invitationId: payload.invitationId ?? null,
		};
	});

	const [unreadRow] = await db
		.select({ value: count() })
		.from(userActivities)
		.innerJoin(activityEvents, eq(userActivities.eventId, activityEvents.id))
		.where(and(...scope, isNull(userActivities.readAt)));

	return {
		items,
		nextCursor,
		unreadCount: Number(unreadRow?.value ?? 0),
	};
}

export async function getUnreadActivityCount(
	ctx: ActivityCtx,
): Promise<number> {
	const organizationId = await resolveOrganizationId(ctx);
	const scope = buildScopeConditions(ctx, organizationId);
	const [row] = await db
		.select({ value: count() })
		.from(userActivities)
		.innerJoin(activityEvents, eq(userActivities.eventId, activityEvents.id))
		.where(and(...scope, isNull(userActivities.readAt)));
	return Number(row?.value ?? 0);
}

export async function markActivityRead(
	ctx: ActivityCtx,
	activityId: string,
	read: boolean,
) {
	const organizationId = await resolveOrganizationId(ctx);
	const orgCondition = organizationId
		? eq(userActivities.organizationId, organizationId)
		: isNull(userActivities.organizationId);

	const [updated] = await db
		.update(userActivities)
		.set({ readAt: read ? new Date() : null })
		.where(
			and(
				eq(userActivities.id, activityId),
				eq(userActivities.userId, ctx.user.id),
				orgCondition,
			),
		)
		.returning({
			id: userActivities.id,
			eventId: userActivities.eventId,
			readAt: userActivities.readAt,
		});

	if (!updated) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Activity not found." });
	}

	await db
		.update(userNotifications)
		.set({ readAt: read ? updated.readAt : null })
		.where(
			and(
				eq(userNotifications.userId, ctx.user.id),
				eq(userNotifications.eventId, updated.eventId),
				organizationId
					? eq(userNotifications.organizationId, organizationId)
					: isNull(userNotifications.organizationId),
			),
		);

	return { success: true, readAt: updated.readAt };
}

export async function markAllActivitiesRead(ctx: ActivityCtx) {
	const organizationId = await resolveOrganizationId(ctx);
	const orgCondition = organizationId
		? eq(userActivities.organizationId, organizationId)
		: isNull(userActivities.organizationId);
	const now = new Date();

	const updated = await db
		.update(userActivities)
		.set({ readAt: now })
		.where(
			and(
				eq(userActivities.userId, ctx.user.id),
				orgCondition,
				isNull(userActivities.archivedAt),
				isNull(userActivities.readAt),
			),
		)
		.returning({ id: userActivities.id });

	await db
		.update(userNotifications)
		.set({ readAt: now })
		.where(
			and(
				eq(userNotifications.userId, ctx.user.id),
				organizationId
					? eq(userNotifications.organizationId, organizationId)
					: isNull(userNotifications.organizationId),
				isNull(userNotifications.readAt),
			),
		);

	return { count: updated.length };
}

export async function setActivitySaved(
	ctx: ActivityCtx,
	activityId: string,
	saved: boolean,
) {
	const organizationId = await resolveOrganizationId(ctx);
	const orgCondition = organizationId
		? eq(userActivities.organizationId, organizationId)
		: isNull(userActivities.organizationId);

	const [updated] = await db
		.update(userActivities)
		.set({ savedAt: saved ? new Date() : null })
		.where(
			and(
				eq(userActivities.id, activityId),
				eq(userActivities.userId, ctx.user.id),
				orgCondition,
				isNull(userActivities.archivedAt),
			),
		)
		.returning({ id: userActivities.id, savedAt: userActivities.savedAt });

	if (!updated) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Activity not found." });
	}

	return { success: true, savedAt: updated.savedAt };
}

export async function setActivityArchived(
	ctx: ActivityCtx,
	activityId: string,
	archived: boolean,
) {
	const organizationId = await resolveOrganizationId(ctx);
	const orgCondition = organizationId
		? eq(userActivities.organizationId, organizationId)
		: isNull(userActivities.organizationId);

	const [existing] = await db
		.select({
			id: userActivities.id,
			eventId: userActivities.eventId,
			readAt: userActivities.readAt,
		})
		.from(userActivities)
		.where(
			and(
				eq(userActivities.id, activityId),
				eq(userActivities.userId, ctx.user.id),
				orgCondition,
			),
		)
		.limit(1);

	if (!existing) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Activity not found." });
	}

	const now = new Date();
	const nextReadAt = archived
		? (existing.readAt ?? now)
		: existing.readAt;

	const [updated] = await db
		.update(userActivities)
		.set({ archivedAt: archived ? now : null, readAt: nextReadAt })
		.where(eq(userActivities.id, existing.id))
		.returning({ id: userActivities.id, archivedAt: userActivities.archivedAt });

	if (archived) {
		await db
			.update(userNotifications)
			.set({ readAt: nextReadAt })
			.where(
				and(
					eq(userNotifications.userId, ctx.user.id),
					eq(userNotifications.eventId, existing.eventId),
					organizationId
						? eq(userNotifications.organizationId, organizationId)
						: isNull(userNotifications.organizationId),
				),
			);
	}

	return {
		success: true,
		archivedAt: updated?.archivedAt ?? null,
	};
}
