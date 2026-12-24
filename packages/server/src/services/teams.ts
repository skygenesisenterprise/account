import {
	ACTIVITY_EVENT_TYPES,
	publishActivityEvent,
} from "@aether-meet/server/activity";
import { db } from "@aether-meet/server/db";
import {
	channelMember,
	channelPost,
	member,
	team,
	teamChannel,
	teamInvitation,
	teamMember,
	user,
	type ChannelType,
	type TeamRole,
	type TeamVisibility,
} from "@aether-meet/server/db/schema";
import { TRPCError } from "@trpc/server";
import {
	and,
	asc,
	count,
	desc,
	eq,
	gt,
	inArray,
	max,
	ne,
	sql,
} from "drizzle-orm";
import { nanoid } from "nanoid";
import { TEAM_EVENTS, emitTeamEvent } from "./team-events";
import {
	ROLE_RANK,
	canAccessChannel,
	canAssignTeamRole,
	canDeleteTeam,
	canManageTeam,
	canRemoveTeamMember,
} from "./team-policy";

export interface TeamCtx {
	user: { id: string; email: string };
	session: { activeOrganizationId: string };
}

interface TeamMemberRow {
	name: string;
	email: string;
	image: string | null;
}

const displayName = (person: {
	firstName?: string | null;
	lastName?: string | null;
	email?: string | null;
}) => {
	const full = `${person.firstName ?? ""} ${person.lastName ?? ""}`.trim();
	return full || person.email || "Unknown user";
};

const toPerson = (row: {
	id: string;
	firstName: string | null;
	lastName: string | null;
	email: string;
	image: string | null;
}) => ({
	id: row.id,
	name: displayName(row),
	email: row.email,
	image: row.image,
});

export const requireOrganization = (ctx: TeamCtx): string => {
	const organizationId = ctx.session.activeOrganizationId;
	if (!organizationId) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Select an organization to use Teams.",
		});
	}
	return organizationId;
};

export const requireOrganizationMember = async (
	ctx: TeamCtx,
	organizationId: string,
) => {
	const row = await db.query.member.findFirst({
		where: and(
			eq(member.organizationId, organizationId),
			eq(member.userId, ctx.user.id),
		),
	});
	if (!row) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "You are not a member of this organization.",
		});
	}
	return row;
};

export async function getTeamContext(ctx: TeamCtx, teamId: string) {
	const organizationId = requireOrganization(ctx);
	const membership = await db.query.teamMember.findFirst({
		where: and(
			eq(teamMember.teamId, teamId),
			eq(teamMember.userId, ctx.user.id),
			eq(teamMember.organizationId, organizationId),
		),
		with: { team: true },
	});
	if (!membership || membership.team.organizationId !== organizationId) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Team not found" });
	}
	return { organizationId, team: membership.team, membership };
}

export async function requireTeamManager(ctx: TeamCtx, teamId: string) {
	const context = await getTeamContext(ctx, teamId);
	if (!canManageTeam(context.membership.role)) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "You do not have permission to manage this team.",
		});
	}
	return context;
}

const getTeamOwnerCount = async (teamId: string): Promise<number> => {
	const [row] = await db
		.select({ value: count() })
		.from(teamMember)
		.where(and(eq(teamMember.teamId, teamId), eq(teamMember.role, "owner")));
	return Number(row?.value ?? 0);
};

export async function listChannelsForTeam(
	teamId: string,
	userId: string,
	role: TeamRole,
	organizationId: string,
) {
	const rows = await db
		.select({
			id: teamChannel.id,
			teamId: teamChannel.teamId,
			name: teamChannel.name,
			description: teamChannel.description,
			type: teamChannel.type,
			isPrimary: teamChannel.isPrimary,
			sortOrder: teamChannel.sortOrder,
			createdAt: teamChannel.createdAt,
			updatedAt: teamChannel.updatedAt,
		})
		.from(teamChannel)
		.where(
			and(
				eq(teamChannel.teamId, teamId),
				eq(teamChannel.organizationId, organizationId),
			),
		)
		.orderBy(asc(teamChannel.sortOrder), asc(teamChannel.name));

	if (rows.length === 0) return [];
	const explicit = await db
		.select({ channelId: channelMember.channelId })
		.from(channelMember)
		.where(
			and(
				eq(channelMember.userId, userId),
				inArray(
					channelMember.channelId,
					rows.map((row) => row.id),
				),
			),
		);
	const explicitIds = new Set(explicit.map((row) => row.channelId));
	return rows.filter((row) =>
		canAccessChannel({
			teamRole: role,
			channelType: row.type,
			isChannelMember: explicitIds.has(row.id),
		}),
	);
}

/* -------------------------------------------------------------------------- */
/* Teams                                                                      */
/* -------------------------------------------------------------------------- */

export async function listTeams(ctx: TeamCtx) {
	const organizationId = requireOrganization(ctx);
	await requireOrganizationMember(ctx, organizationId);

	const memberships = await db
		.select({
			id: team.id,
			name: team.name,
			description: team.description,
			avatar: team.avatar,
			visibility: team.visibility,
			role: teamMember.role,
			lastReadAt: teamMember.lastReadAt,
			createdAt: team.createdAt,
			updatedAt: team.updatedAt,
		})
		.from(teamMember)
		.innerJoin(team, eq(teamMember.teamId, team.id))
		.where(
			and(
				eq(teamMember.userId, ctx.user.id),
				eq(team.organizationId, organizationId),
			),
		)
		.orderBy(asc(team.name));

	if (memberships.length === 0) return [];
	const teamIds = memberships.map((row) => row.id);

	const [memberCounts, channels, unreadCounts] = await Promise.all([
		db
			.select({ teamId: teamMember.teamId, value: count() })
			.from(teamMember)
			.where(inArray(teamMember.teamId, teamIds))
			.groupBy(teamMember.teamId),
		db
			.select({
				id: teamChannel.id,
				teamId: teamChannel.teamId,
				name: teamChannel.name,
				description: teamChannel.description,
				type: teamChannel.type,
				isPrimary: teamChannel.isPrimary,
				sortOrder: teamChannel.sortOrder,
			})
			.from(teamChannel)
			.where(
				and(
					inArray(teamChannel.teamId, teamIds),
					eq(teamChannel.organizationId, organizationId),
				),
			)
			.orderBy(asc(teamChannel.sortOrder), asc(teamChannel.name)),
		db
			.select({ teamId: teamChannel.teamId, value: count() })
			.from(channelPost)
			.innerJoin(teamChannel, eq(channelPost.channelId, teamChannel.id))
			.innerJoin(
				teamMember,
				and(
					eq(teamMember.teamId, teamChannel.teamId),
					eq(teamMember.userId, ctx.user.id),
				),
			)
			.where(
				and(
					inArray(teamChannel.teamId, teamIds),
					eq(teamChannel.organizationId, organizationId),
					gt(channelPost.createdAt, teamMember.lastReadAt),
					ne(channelPost.authorId, ctx.user.id),
				),
			)
			.groupBy(teamChannel.teamId),
	]);

	const explicit = await db
		.select({ channelId: channelMember.channelId })
		.from(channelMember)
		.where(
			and(
				eq(channelMember.userId, ctx.user.id),
				inArray(
					channelMember.channelId,
					channels.map((channel) => channel.id),
				),
			),
		);
	const explicitIds = new Set(explicit.map((row) => row.channelId));
	const memberCountMap = new Map(
		memberCounts.map((row) => [row.teamId, Number(row.value)]),
	);
	const unreadMap = new Map(
		unreadCounts.map((row) => [row.teamId, Number(row.value)]),
	);

	return memberships.map((row) => ({
		...row,
		memberCount: memberCountMap.get(row.id) ?? 0,
		unreadCount: unreadMap.get(row.id) ?? 0,
		channels: channels.filter(
			(channel) =>
				channel.teamId === row.id &&
				canAccessChannel({
					teamRole: row.role,
					channelType: channel.type,
					isChannelMember: explicitIds.has(channel.id),
				}),
		),
	}));
}

export async function discoverTeams(ctx: TeamCtx) {
	const organizationId = requireOrganization(ctx);
	await requireOrganizationMember(ctx, organizationId);

	const rows = await db
		.select({
			id: team.id,
			name: team.name,
			description: team.description,
			avatar: team.avatar,
			createdAt: team.createdAt,
		})
		.from(team)
		.where(
			and(
				eq(team.organizationId, organizationId),
				eq(team.visibility, "organization"),
				sql`NOT EXISTS (SELECT 1 FROM ${teamMember} WHERE ${teamMember.teamId} = ${team.id} AND ${teamMember.userId} = ${ctx.user.id})`,
			),
		)
		.orderBy(asc(team.name));

	if (rows.length === 0) return [];
	const counts = await db
		.select({ teamId: teamMember.teamId, value: count() })
		.from(teamMember)
		.where(
			inArray(
				teamMember.teamId,
				rows.map((row) => row.id),
			),
		)
		.groupBy(teamMember.teamId);
	const countMap = new Map(counts.map((row) => [row.teamId, Number(row.value)]));
	return rows.map((row) => ({
		...row,
		memberCount: countMap.get(row.id) ?? 0,
	}));
}

export async function getTeam(ctx: TeamCtx, teamId: string) {
	const { organizationId, team: found, membership } = await getTeamContext(
		ctx,
		teamId,
	);
	const [channels, counts] = await Promise.all([
		listChannelsForTeam(
			teamId,
			ctx.user.id,
			membership.role,
			organizationId,
		),
		db
			.select({ value: count() })
			.from(teamMember)
			.where(eq(teamMember.teamId, teamId)),
	]);
	return {
		team: found,
		role: membership.role,
		memberCount: Number(counts[0]?.value ?? 0),
		channels,
	};
}

export async function createTeam(
	ctx: TeamCtx,
	input: {
		name: string;
		description?: string;
		avatar?: string | null;
		visibility?: TeamVisibility;
	},
) {
	const organizationId = requireOrganization(ctx);
	await requireOrganizationMember(ctx, organizationId);
	const name = input.name.trim();
	if (name.length === 0 || name.length > 100) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Team name must be between 1 and 100 characters.",
		});
	}

	const existing = await db.query.team.findFirst({
		where: and(
			eq(team.organizationId, organizationId),
			sql`lower(${team.name}) = lower(${name})`,
		),
	});
	if (existing) {
		throw new TRPCError({
			code: "CONFLICT",
			message: "A team with this name already exists in this organization.",
		});
	}

	const created = await db.transaction(async (tx) => {
		const [newTeam] = await tx
			.insert(team)
			.values({
				organizationId,
				name,
				description: input.description?.trim() ?? "",
				avatar: input.avatar?.trim() || null,
				visibility: input.visibility ?? "organization",
				createdById: ctx.user.id,
			})
			.returning();
		if (!newTeam) {
			throw new TRPCError({
				code: "INTERNAL_SERVER_ERROR",
				message: "Could not create the team.",
			});
		}
		await tx.insert(teamMember).values({
			teamId: newTeam.id,
			userId: ctx.user.id,
			organizationId,
			role: "owner",
		});
		const [general] = await tx
			.insert(teamChannel)
			.values({
				organizationId,
				teamId: newTeam.id,
				name: "General",
				description: "Team-wide announcements and conversations.",
				type: "standard",
				isPrimary: true,
				sortOrder: 0,
				createdById: ctx.user.id,
			})
			.returning();
		return { team: newTeam, general };
	});

	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.teamCreated,
		title: `Team created: ${created.team.name}`,
		message: `${ctx.user.email} created the team "${created.team.name}".`,
		metadata: { teamId: created.team.id },
	});
	if (created.general) {
		await emitTeamEvent({
			organizationId,
			event: TEAM_EVENTS.channelCreated,
			title: `Channel created: ${created.general.name}`,
			message: `Primary channel "${created.general.name}" was created.`,
			metadata: { teamId: created.team.id, channelId: created.general.id },
		});
	}
	return { id: created.team.id };
}

export async function updateTeam(
	ctx: TeamCtx,
	teamId: string,
	input: {
		name?: string;
		description?: string;
		avatar?: string | null;
		visibility?: TeamVisibility;
	},
) {
	const { organizationId } = await requireTeamManager(ctx, teamId);
	const updates: Partial<{
		name: string;
		description: string;
		avatar: string | null;
		visibility: TeamVisibility;
		updatedAt: Date;
	}> = { updatedAt: new Date() };

	if (input.name !== undefined) {
		const name = input.name.trim();
		if (name.length === 0 || name.length > 100) {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: "Team name must be between 1 and 100 characters.",
			});
		}
		const duplicate = await db.query.team.findFirst({
			where: and(
				eq(team.organizationId, organizationId),
				sql`lower(${team.name}) = lower(${name})`,
				ne(team.id, teamId),
			),
		});
		if (duplicate) {
			throw new TRPCError({
				code: "CONFLICT",
				message: "A team with this name already exists in this organization.",
			});
		}
		updates.name = name;
	}
	if (input.description !== undefined) updates.description = input.description.trim();
	if (input.avatar !== undefined) updates.avatar = input.avatar?.trim() || null;
	if (input.visibility !== undefined) updates.visibility = input.visibility;

	const [updated] = await db
		.update(team)
		.set(updates)
		.where(and(eq(team.id, teamId), eq(team.organizationId, organizationId)))
		.returning();
	if (!updated) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Team not found" });
	}
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.teamUpdated,
		title: `Team updated: ${updated.name}`,
		message: `${ctx.user.email} updated the team "${updated.name}".`,
		metadata: { teamId },
	});
	return updated;
}

export async function deleteTeam(ctx: TeamCtx, teamId: string) {
	const { organizationId, team: found, membership } = await getTeamContext(
		ctx,
		teamId,
	);
	if (!canDeleteTeam(membership.role)) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Only a team owner can delete the team.",
		});
	}
	await db
		.delete(team)
		.where(and(eq(team.id, teamId), eq(team.organizationId, organizationId)));
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.teamDeleted,
		title: `Team deleted: ${found.name}`,
		message: `${ctx.user.email} deleted the team "${found.name}".`,
		metadata: { teamId },
	});
	return { success: true };
}

export async function markTeamRead(ctx: TeamCtx, teamId: string) {
	const { membership } = await getTeamContext(ctx, teamId);
	await db
		.update(teamMember)
		.set({ lastReadAt: new Date() })
		.where(
			and(
				eq(teamMember.teamId, teamId),
				eq(teamMember.userId, ctx.user.id),
			),
		);
	return { success: true, role: membership.role };
}

export async function leaveTeam(ctx: TeamCtx, teamId: string) {
	const { organizationId, membership } = await getTeamContext(ctx, teamId);
	if (membership.role === "owner") {
		const owners = await getTeamOwnerCount(teamId);
		if (owners <= 1) {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message:
					"The last owner cannot leave the team. Promote another owner first.",
			});
		}
	}
	await db
		.delete(teamMember)
		.where(
			and(
				eq(teamMember.teamId, teamId),
				eq(teamMember.userId, ctx.user.id),
			),
		);
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.teamMemberRemoved,
		title: "Team member left",
		message: `${ctx.user.email} left the team.`,
		metadata: { teamId, userId: ctx.user.id },
	});
	return { success: true };
}

/* -------------------------------------------------------------------------- */
/* Team members                                                               */
/* -------------------------------------------------------------------------- */

export async function listTeamMembers(ctx: TeamCtx, teamId: string) {
	await getTeamContext(ctx, teamId);
	const rows = await db
		.select({
			userId: teamMember.userId,
			role: teamMember.role,
			createdAt: teamMember.createdAt,
			id: user.id,
			firstName: user.firstName,
			lastName: user.lastName,
			email: user.email,
			image: user.image,
		})
		.from(teamMember)
		.innerJoin(user, eq(teamMember.userId, user.id))
		.where(eq(teamMember.teamId, teamId));

	return rows
		.map((row) => ({
			userId: row.userId,
			role: row.role,
			joinedAt: row.createdAt,
			person: toPerson({
				id: row.id,
				firstName: row.firstName,
				lastName: row.lastName,
				email: row.email,
				image: row.image,
			}),
		}))
		.sort((a, b) => {
			const rank = ROLE_RANK[a.role] - ROLE_RANK[b.role];
			if (rank !== 0) return rank;
			return a.person.name.localeCompare(b.person.name);
		});
}

export async function listAvailablePeople(ctx: TeamCtx, teamId: string) {
	const { organizationId } = await requireTeamManager(ctx, teamId);
	const orgMembers = await db
		.select({
			id: user.id,
			firstName: user.firstName,
			lastName: user.lastName,
			email: user.email,
			image: user.image,
		})
		.from(member)
		.innerJoin(user, eq(member.userId, user.id))
		.where(eq(member.organizationId, organizationId))
		.orderBy(asc(user.firstName), asc(user.email));
	const existing = await db
		.select({ userId: teamMember.userId })
		.from(teamMember)
		.where(eq(teamMember.teamId, teamId));
	const existingIds = new Set(existing.map((row) => row.userId));
	return orgMembers
		.filter((row) => !existingIds.has(row.id))
		.map((row) => toPerson(row));
}

export async function addTeamMember(
	ctx: TeamCtx,
	input: { teamId: string; userId: string; role?: TeamRole },
) {
	const { organizationId, membership, team: targetTeam } =
		await requireTeamManager(ctx, input.teamId);
	const role = input.role ?? "member";
	if (role === "guest") {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Guest access is not available yet.",
		});
	}
	if (role === "owner") {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Transfer ownership from the Members view instead.",
		});
	}
	if (role === "co-owner" && membership.role !== "owner") {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Only an owner can add a co-owner.",
		});
	}

	const targetMember = await db.query.member.findFirst({
		where: and(
			eq(member.organizationId, organizationId),
			eq(member.userId, input.userId),
		),
	});
	if (!targetMember) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "This user is not a member of this organization.",
		});
	}
	const existing = await db.query.teamMember.findFirst({
		where: and(
			eq(teamMember.teamId, input.teamId),
			eq(teamMember.userId, input.userId),
		),
	});
	if (existing) {
		throw new TRPCError({
			code: "CONFLICT",
			message: "This user is already a member of the team.",
		});
	}
	await db.insert(teamMember).values({
		teamId: input.teamId,
		userId: input.userId,
		organizationId,
		role,
	});
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.teamMemberAdded,
		title: "Team member added",
		message: `${ctx.user.email} added a member to the team.`,
		metadata: { teamId: input.teamId, userId: input.userId },
	});
	await publishActivityEvent({
		organizationId,
		actorId: ctx.user.id,
		eventType: ACTIVITY_EVENT_TYPES.teamsMemberAdded,
		resourceType: "team",
		resourceId: targetTeam.id,
		payload: {
			title: `Added to ${targetTeam.name}`,
			body: `You were added to the team "${targetTeam.name}".`,
			link: `/meet/teams/${targetTeam.id}`,
			teamId: targetTeam.id,
			teamName: targetTeam.name,
		},
		dedupeKey: `teams.member.added:${targetTeam.id}:${input.userId}`,
		recipients: [
			{
				userId: input.userId,
				dedupeKey: `teams.member.added:${targetTeam.id}:${input.userId}`,
			},
		],
	});
	return { success: true };
}

export async function updateTeamMemberRole(
	ctx: TeamCtx,
	input: { teamId: string; userId: string; role: TeamRole },
) {
	const { organizationId, membership, team: targetTeam } =
		await requireTeamManager(ctx, input.teamId);
	const target = await db.query.teamMember.findFirst({
		where: and(
			eq(teamMember.teamId, input.teamId),
			eq(teamMember.userId, input.userId),
		),
	});
	if (!target) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Team member not found.",
		});
	}
	const ownerCount = await getTeamOwnerCount(input.teamId);
	const decision = canAssignTeamRole({
		actorRole: membership.role,
		targetRole: target.role,
		nextRole: input.role,
		ownerCount,
	});
	if (!decision.allowed) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: decision.reason ?? "Role change denied.",
		});
	}
	await db
		.update(teamMember)
		.set({ role: input.role })
		.where(
			and(
				eq(teamMember.teamId, input.teamId),
				eq(teamMember.userId, input.userId),
			),
		);
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.teamUpdated,
		title: "Team member role updated",
		message: `${ctx.user.email} changed a member role to ${input.role}.`,
		metadata: { teamId: input.teamId, userId: input.userId },
	});
	await publishActivityEvent({
		organizationId,
		actorId: ctx.user.id,
		eventType: ACTIVITY_EVENT_TYPES.teamsMemberRoleChanged,
		resourceType: "team",
		resourceId: targetTeam.id,
		payload: {
			title: `Role updated in ${targetTeam.name}`,
			body: `Your team role is now ${input.role}.`,
			link: `/meet/teams/${targetTeam.id}`,
			teamId: targetTeam.id,
			teamName: targetTeam.name,
		},
		recipients: [{ userId: input.userId }],
	});
	return { success: true };
}

export async function removeTeamMember(
	ctx: TeamCtx,
	input: { teamId: string; userId: string },
) {
	const { organizationId, membership } = await requireTeamManager(
		ctx,
		input.teamId,
	);
	const target = await db.query.teamMember.findFirst({
		where: and(
			eq(teamMember.teamId, input.teamId),
			eq(teamMember.userId, input.userId),
		),
	});
	if (!target) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Team member not found.",
		});
	}
	const ownerCount = await getTeamOwnerCount(input.teamId);
	const decision = canRemoveTeamMember({
		actorRole: membership.role,
		targetRole: target.role,
		ownerCount,
	});
	if (!decision.allowed) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: decision.reason ?? "Member removal denied.",
		});
	}
	await db
		.delete(teamMember)
		.where(
			and(
				eq(teamMember.teamId, input.teamId),
				eq(teamMember.userId, input.userId),
			),
		);
	// Remove explicit channel memberships for this team's channels only.
	const teamChannelIds = await db
		.select({ id: teamChannel.id })
		.from(teamChannel)
		.where(
			and(
				eq(teamChannel.teamId, input.teamId),
				eq(teamChannel.organizationId, organizationId),
			),
		);
	if (teamChannelIds.length > 0) {
		await db
			.delete(channelMember)
			.where(
				and(
					eq(channelMember.userId, input.userId),
					eq(channelMember.organizationId, organizationId),
					inArray(
						channelMember.channelId,
						teamChannelIds.map((row) => row.id),
					),
				),
			);
	}
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.teamMemberRemoved,
		title: "Team member removed",
		message: `${ctx.user.email} removed a member from the team.`,
		metadata: { teamId: input.teamId, userId: input.userId },
	});
	return { success: true };
}

/* -------------------------------------------------------------------------- */
/* Team invitations                                                           */
/* -------------------------------------------------------------------------- */

export async function listTeamInvitations(ctx: TeamCtx, teamId: string) {
	await requireTeamManager(ctx, teamId);
	return db
		.select({
			id: teamInvitation.id,
			teamId: teamInvitation.teamId,
			email: teamInvitation.email,
			role: teamInvitation.role,
			status: teamInvitation.status,
			expiresAt: teamInvitation.expiresAt,
			createdAt: teamInvitation.createdAt,
		})
		.from(teamInvitation)
		.where(
			and(
				eq(teamInvitation.teamId, teamId),
				eq(teamInvitation.status, "pending"),
			),
		)
		.orderBy(desc(teamInvitation.createdAt));
}

export async function listMyInvitations(ctx: TeamCtx) {
	const organizationId = requireOrganization(ctx);
	const account = await db.query.user.findFirst({
		where: eq(user.id, ctx.user.id),
	});
	if (!account) return [];
	return db
		.select({
			id: teamInvitation.id,
			teamId: teamInvitation.teamId,
			teamName: team.name,
			email: teamInvitation.email,
			role: teamInvitation.role,
			expiresAt: teamInvitation.expiresAt,
			createdAt: teamInvitation.createdAt,
		})
		.from(teamInvitation)
		.innerJoin(team, eq(teamInvitation.teamId, team.id))
		.where(
			and(
				eq(teamInvitation.organizationId, organizationId),
				eq(team.organizationId, organizationId),
				sql`lower(${teamInvitation.email}) = lower(${account.email})`,
				eq(teamInvitation.status, "pending"),
				gt(teamInvitation.expiresAt, new Date()),
			),
		)
		.orderBy(desc(teamInvitation.createdAt));
}

export async function createTeamInvitation(
	ctx: TeamCtx,
	input: { teamId: string; email: string; role?: TeamRole },
) {
	const { organizationId, membership, team: invitedTeam } =
		await requireTeamManager(ctx, input.teamId);
	const email = input.email.trim().toLowerCase();
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Enter a valid email address.",
		});
	}
	const role = input.role ?? "member";
	if (role === "guest") {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Guest access is not available yet.",
		});
	}
	if (role === "owner") {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "The owner role cannot be invited.",
		});
	}
	if (role === "co-owner" && membership.role !== "owner") {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Only an owner can invite a co-owner.",
		});
	}

	const targetAccount = await db.query.user.findFirst({
		where: sql`lower(${user.email}) = lower(${email})`,
	});
	if (!targetAccount) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "No Aether Meet account uses this email address.",
		});
	}
	const targetOrgMember = await db.query.member.findFirst({
		where: and(
			eq(member.organizationId, organizationId),
			eq(member.userId, targetAccount.id),
		),
	});
	if (!targetOrgMember) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message:
				"This user must join the organization before being invited to a team.",
		});
	}
	const existingMember = await db.query.teamMember.findFirst({
		where: and(
			eq(teamMember.teamId, input.teamId),
			eq(teamMember.userId, targetAccount.id),
		),
	});
	if (existingMember) {
		throw new TRPCError({
			code: "CONFLICT",
			message: "This user is already a member of the team.",
		});
	}
	const pending = await db.query.teamInvitation.findFirst({
		where: and(
			eq(teamInvitation.teamId, input.teamId),
			sql`lower(${teamInvitation.email}) = lower(${email})`,
			eq(teamInvitation.status, "pending"),
			gt(teamInvitation.expiresAt, new Date()),
		),
	});
	if (pending) {
		throw new TRPCError({
			code: "CONFLICT",
			message: "An invitation is already pending for this email.",
		});
	}

	const [created] = await db
		.insert(teamInvitation)
		.values({
			organizationId,
			teamId: input.teamId,
			email,
			role,
			status: "pending",
			token: nanoid(32),
			invitedById: ctx.user.id,
			expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
		})
		.returning();
	if (!created) {
		throw new TRPCError({
			code: "INTERNAL_SERVER_ERROR",
			message: "Could not create the invitation.",
		});
	}
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.teamInvitationCreated,
		title: "Team invitation created",
		message: `${ctx.user.email} invited ${email} to a team.`,
		metadata: { teamId: input.teamId, invitationId: created.id },
	});
	await publishActivityEvent({
		organizationId,
		actorId: ctx.user.id,
		eventType: ACTIVITY_EVENT_TYPES.teamsInvitationCreated,
		resourceType: "team_invitation",
		resourceId: created.id,
		payload: {
			title: `Invitation to ${invitedTeam.name}`,
			body: `You were invited to join ${invitedTeam.name} as ${role}.`,
			link: "/meet/teams",
			teamId: invitedTeam.id,
			teamName: invitedTeam.name,
			invitationId: created.id,
		},
		dedupeKey: `teams.invitation.created:${created.id}`,
		recipients: [
			{
				userId: targetAccount.id,
				dedupeKey: `teams.invitation.created:${created.id}`,
			},
		],
	});
	return {
		id: created.id,
		email: created.email,
		role: created.role,
		status: created.status,
		expiresAt: created.expiresAt,
	};
}

async function getOwnInvitation(ctx: TeamCtx, invitationId: string) {
	const organizationId = requireOrganization(ctx);
	const account = await db.query.user.findFirst({
		where: eq(user.id, ctx.user.id),
	});
	if (!account) {
		throw new TRPCError({ code: "UNAUTHORIZED" });
	}
	const invitation = await db.query.teamInvitation.findFirst({
		where: and(
			eq(teamInvitation.id, invitationId),
			eq(teamInvitation.organizationId, organizationId),
		),
	});
	if (!invitation) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Invitation not found.",
		});
	}
	if (invitation.email.toLowerCase() !== account.email.toLowerCase()) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "This invitation is not addressed to you.",
		});
	}
	return { organizationId, invitation };
}

export async function acceptTeamInvitation(ctx: TeamCtx, invitationId: string) {
	const { organizationId, invitation } = await getOwnInvitation(
		ctx,
		invitationId,
	);
	if (invitation.status !== "pending") {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "This invitation is no longer pending.",
		});
	}
	if (invitation.expiresAt.getTime() < Date.now()) {
		await db
			.update(teamInvitation)
			.set({ status: "expired" })
			.where(eq(teamInvitation.id, invitation.id));
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "This invitation has expired.",
		});
	}
	await requireOrganizationMember(ctx, organizationId);
	const teamRow = await db.query.team.findFirst({
		where: and(
			eq(team.id, invitation.teamId),
			eq(team.organizationId, organizationId),
		),
	});
	if (!teamRow) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Team not found." });
	}
	if (invitation.role === "guest") {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Guest access is not available yet.",
		});
	}
	const existing = await db.query.teamMember.findFirst({
		where: and(
			eq(teamMember.teamId, invitation.teamId),
			eq(teamMember.userId, ctx.user.id),
		),
	});
	if (!existing) {
		await db.insert(teamMember).values({
			teamId: invitation.teamId,
			userId: ctx.user.id,
			organizationId,
			role: invitation.role,
		});
	}
	await db
		.update(teamInvitation)
		.set({ status: "accepted", respondedAt: new Date() })
		.where(eq(teamInvitation.id, invitation.id));
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.teamMemberAdded,
		title: "Team invitation accepted",
		message: `${ctx.user.email} joined the team "${teamRow.name}".`,
		metadata: { teamId: invitation.teamId, userId: ctx.user.id },
	});
	return { teamId: invitation.teamId };
}

export async function declineTeamInvitation(ctx: TeamCtx, invitationId: string) {
	const { invitation } = await getOwnInvitation(ctx, invitationId);
	if (invitation.status !== "pending") {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "This invitation is no longer pending.",
		});
	}
	await db
		.update(teamInvitation)
		.set({ status: "declined", respondedAt: new Date() })
		.where(eq(teamInvitation.id, invitation.id));
	return { success: true };
}

export async function cancelTeamInvitation(ctx: TeamCtx, invitationId: string) {
	const organizationId = requireOrganization(ctx);
	const invitation = await db.query.teamInvitation.findFirst({
		where: and(
			eq(teamInvitation.id, invitationId),
			eq(teamInvitation.organizationId, organizationId),
		),
	});
	if (!invitation) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Invitation not found.",
		});
	}
	await requireTeamManager(ctx, invitation.teamId);
	if (invitation.status !== "pending") {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "This invitation is no longer pending.",
		});
	}
	await db
		.update(teamInvitation)
		.set({ status: "cancelled", respondedAt: new Date() })
		.where(eq(teamInvitation.id, invitation.id));
	return { success: true };
}

/* -------------------------------------------------------------------------- */
/* Channels                                                                   */
/* -------------------------------------------------------------------------- */

export async function getChannelContext(ctx: TeamCtx, channelId: string) {
	const organizationId = requireOrganization(ctx);
	const channel = await db.query.teamChannel.findFirst({
		where: and(
			eq(teamChannel.id, channelId),
			eq(teamChannel.organizationId, organizationId),
		),
	});
	if (!channel) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Channel not found" });
	}
	const membership = await db.query.teamMember.findFirst({
		where: and(
			eq(teamMember.teamId, channel.teamId),
			eq(teamMember.userId, ctx.user.id),
			eq(teamMember.organizationId, organizationId),
		),
		with: { team: true },
	});
	if (!membership) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Channel not found" });
	}
	const explicit = await db.query.channelMember.findFirst({
		where: and(
			eq(channelMember.channelId, channel.id),
			eq(channelMember.userId, ctx.user.id),
		),
	});
	if (
		!canAccessChannel({
			teamRole: membership.role,
			channelType: channel.type,
			isChannelMember: Boolean(explicit),
		})
	) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Channel not found" });
	}
	return {
		organizationId,
		channel,
		membership,
		team: membership.team,
		teamRole: membership.role,
	};
}

export async function listChannels(ctx: TeamCtx, teamId: string) {
	const { organizationId, membership } = await getTeamContext(ctx, teamId);
	return listChannelsForTeam(
		teamId,
		ctx.user.id,
		membership.role,
		organizationId,
	);
}

export async function getChannel(ctx: TeamCtx, channelId: string) {
	const { channel, team: found, teamRole, membership } =
		await getChannelContext(ctx, channelId);
	return {
		channel,
		team: {
			id: found.id,
			name: found.name,
			description: found.description,
			avatar: found.avatar,
		},
		teamRole,
		channelRole: membership.role,
	};
}

export async function createChannel(
	ctx: TeamCtx,
	input: {
		teamId: string;
		name: string;
		description?: string;
		type?: ChannelType;
	},
) {
	const { organizationId } = await requireTeamManager(ctx, input.teamId);
	const type = input.type ?? "standard";
	if (type !== "standard") {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Only standard channels are available yet.",
		});
	}
	const name = input.name.trim();
	if (name.length === 0 || name.length > 60) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Channel name must be between 1 and 60 characters.",
		});
	}
	const duplicate = await db.query.teamChannel.findFirst({
		where: and(
			eq(teamChannel.teamId, input.teamId),
			eq(teamChannel.organizationId, organizationId),
			sql`lower(${teamChannel.name}) = lower(${name})`,
		),
	});
	if (duplicate) {
		throw new TRPCError({
			code: "CONFLICT",
			message: "A channel with this name already exists in this team.",
		});
	}
	const [orderRow] = await db
		.select({ value: max(teamChannel.sortOrder) })
		.from(teamChannel)
		.where(eq(teamChannel.teamId, input.teamId));
	const nextOrder = Number(orderRow?.value ?? -1) + 1;
	const [created] = await db
		.insert(teamChannel)
		.values({
			organizationId,
			teamId: input.teamId,
			name,
			description: input.description?.trim() ?? "",
			type,
			isPrimary: false,
			sortOrder: nextOrder,
			createdById: ctx.user.id,
		})
		.returning();
	if (!created) {
		throw new TRPCError({
			code: "INTERNAL_SERVER_ERROR",
			message: "Could not create the channel.",
		});
	}
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.channelCreated,
		title: `Channel created: ${created.name}`,
		message: `${ctx.user.email} created the channel "${created.name}".`,
		metadata: { teamId: input.teamId, channelId: created.id },
	});
	return created;
}

export async function updateChannel(
	ctx: TeamCtx,
	channelId: string,
	input: { name?: string; description?: string },
) {
	const { organizationId, channel } = await getChannelContext(ctx, channelId);
	await requireTeamManager(ctx, channel.teamId);
	const updates: Partial<{
		name: string;
		description: string;
		updatedAt: Date;
	}> = { updatedAt: new Date() };
	if (input.name !== undefined) {
		const name = input.name.trim();
		if (name.length === 0 || name.length > 60) {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: "Channel name must be between 1 and 60 characters.",
			});
		}
		const duplicate = await db.query.teamChannel.findFirst({
			where: and(
				eq(teamChannel.teamId, channel.teamId),
				eq(teamChannel.organizationId, organizationId),
				sql`lower(${teamChannel.name}) = lower(${name})`,
				ne(teamChannel.id, channelId),
			),
		});
		if (duplicate) {
			throw new TRPCError({
				code: "CONFLICT",
				message: "A channel with this name already exists in this team.",
			});
		}
		updates.name = name;
	}
	if (input.description !== undefined) {
		updates.description = input.description.trim();
	}
	const [updated] = await db
		.update(teamChannel)
		.set(updates)
		.where(
			and(
				eq(teamChannel.id, channelId),
				eq(teamChannel.organizationId, organizationId),
			),
		)
		.returning();
	if (!updated) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Channel not found" });
	}
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.channelUpdated,
		title: `Channel updated: ${updated.name}`,
		message: `${ctx.user.email} updated the channel "${updated.name}".`,
		metadata: { teamId: updated.teamId, channelId },
	});
	return updated;
}

export async function deleteChannel(ctx: TeamCtx, channelId: string) {
	const { organizationId, channel } = await getChannelContext(ctx, channelId);
	await requireTeamManager(ctx, channel.teamId);
	if (channel.isPrimary) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "The primary channel cannot be deleted.",
		});
	}
	await db
		.delete(teamChannel)
		.where(
			and(
				eq(teamChannel.id, channelId),
				eq(teamChannel.organizationId, organizationId),
			),
		);
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.channelDeleted,
		title: `Channel deleted: ${channel.name}`,
		message: `${ctx.user.email} deleted the channel "${channel.name}".`,
		metadata: { teamId: channel.teamId, channelId },
	});
	return { success: true };
}

export async function reorderChannels(
	ctx: TeamCtx,
	input: { teamId: string; channelIds: string[] },
) {
	const { organizationId } = await requireTeamManager(ctx, input.teamId);
	const channels = await db
		.select({ id: teamChannel.id })
		.from(teamChannel)
		.where(
			and(
				eq(teamChannel.teamId, input.teamId),
				eq(teamChannel.organizationId, organizationId),
			),
		);
	const ownedIds = new Set(channels.map((channel) => channel.id));
	const requested = [...new Set(input.channelIds)].filter((id) =>
		ownedIds.has(id),
	);
	if (requested.length !== ownedIds.size) {
		for (const id of ownedIds) {
			if (!requested.includes(id)) requested.push(id);
		}
	}
	await db.transaction(async (tx) => {
		for (const [index, id] of requested.entries()) {
			await tx
				.update(teamChannel)
				.set({ sortOrder: index, updatedAt: new Date() })
				.where(
					and(
						eq(teamChannel.id, id),
						eq(teamChannel.teamId, input.teamId),
						eq(teamChannel.organizationId, organizationId),
					),
				);
		}
	});
	return { success: true };
}

export async function setPrimaryChannel(ctx: TeamCtx, channelId: string) {
	const { organizationId, channel } = await getChannelContext(ctx, channelId);
	await requireTeamManager(ctx, channel.teamId);
	if (channel.type !== "standard") {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Only a standard channel can be the primary channel.",
		});
	}
	await db.transaction(async (tx) => {
		await tx
			.update(teamChannel)
			.set({ isPrimary: false, updatedAt: new Date() })
			.where(
				and(
					eq(teamChannel.teamId, channel.teamId),
					eq(teamChannel.organizationId, organizationId),
				),
			);
		await tx
			.update(teamChannel)
			.set({ isPrimary: true, updatedAt: new Date() })
			.where(
				and(
					eq(teamChannel.id, channelId),
					eq(teamChannel.organizationId, organizationId),
				),
			);
	});
	await emitTeamEvent({
		organizationId,
		event: TEAM_EVENTS.channelUpdated,
		title: `Primary channel changed: ${channel.name}`,
		message: `${ctx.user.email} set "${channel.name}" as the primary channel.`,
		metadata: { teamId: channel.teamId, channelId },
	});
	return { success: true };
}

export async function listChannelMembers(ctx: TeamCtx, channelId: string) {
	await getChannelContext(ctx, channelId);
	const rows = await db
		.select({
			id: user.id,
			firstName: user.firstName,
			lastName: user.lastName,
			email: user.email,
			image: user.image,
			role: channelMember.role,
		})
		.from(channelMember)
		.innerJoin(user, eq(channelMember.userId, user.id))
		.where(eq(channelMember.channelId, channelId));
	return rows.map((row) => ({
		role: row.role,
		person: toPerson(row),
	}));
}

export async function addChannelMember(
	ctx: TeamCtx,
	input: { channelId: string; userId: string },
) {
	const { organizationId, channel } = await getChannelContext(
		ctx,
		input.channelId,
	);
	await requireTeamManager(ctx, channel.teamId);
	if (channel.type === "standard") {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message:
				"Channel membership is only used for private and shared channels.",
		});
	}
	const target = await db.query.teamMember.findFirst({
		where: and(
			eq(teamMember.teamId, channel.teamId),
			eq(teamMember.userId, input.userId),
		),
	});
	if (!target) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "This user is not a member of the team.",
		});
	}
	await db
		.insert(channelMember)
		.values({
			channelId: input.channelId,
			userId: input.userId,
			organizationId,
		})
		.onConflictDoNothing();
	return { success: true };
}

export async function removeChannelMember(
	ctx: TeamCtx,
	input: { channelId: string; userId: string },
) {
	const { organizationId, channel } = await getChannelContext(
		ctx,
		input.channelId,
	);
	await requireTeamManager(ctx, channel.teamId);
	if (channel.type === "standard") {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message:
				"Channel membership is only used for private and shared channels.",
		});
	}
	await db
		.delete(channelMember)
		.where(
			and(
				eq(channelMember.channelId, input.channelId),
				eq(channelMember.userId, input.userId),
				eq(channelMember.organizationId, organizationId),
			),
		);
	return { success: true };
}

export type { TeamMemberRow };
