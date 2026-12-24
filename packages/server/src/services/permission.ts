import { db } from "@aether-meet/server/db";
import { member, organizationRole } from "@aether-meet/server/db/schema";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import {
	ac,
	adminRole,
	memberRole,
	ownerRole,
	statements,
} from "../lib/access-control";

type Statements = typeof statements;
type Resource = keyof Statements;
type Action<R extends Resource> = Statements[R][number];

/** Requested resource -> actions. Unknown resources/actions always deny. */
export type Permissions = Partial<{
	[R in Resource]: readonly Action<R>[];
}> &
	Record<string, readonly string[]>;

export type PermissionCtx = {
	user: { id: string };
	session: { activeOrganizationId: string };
};

export type ResolvedPermissions = {
	[R in Resource]: {
		[A in Statements[R][number]]: boolean;
	};
};

const staticRoles: Record<string, ReturnType<typeof ac.newRole>> = {
	owner: ownerRole,
	admin: adminRole,
	member: memberRole,
};

/**
 * Filters a custom role's stored permission map against the declared generic
 * statements. Unknown resources or actions are dropped so a stale or tampered
 * custom-role JSON can never grant hosting permissions or escalate privileges.
 */
const sanitizeCustomPermissions = (
	raw: Record<string, unknown>,
): Record<string, string[]> => {
	const result: Record<string, string[]> = {};
	for (const [resource, actions] of Object.entries(statements)) {
		const requested = raw[resource];
		if (!Array.isArray(requested)) continue;
		const allowed = actions as readonly string[];
		const valid = requested.filter(
			(action): action is string =>
				typeof action === "string" && allowed.includes(action),
		);
		if (valid.length > 0) result[resource] = [...new Set(valid)];
	}
	return result;
};

const resolveRole = async (
	roleName: string,
	organizationId: string,
): Promise<ReturnType<typeof ac.newRole> | null> => {
	if (staticRoles[roleName]) {
		return staticRoles[roleName];
	}

	const customRoles = await db.query.organizationRole.findMany({
		where: and(
			eq(organizationRole.organizationId, organizationId),
			eq(organizationRole.role, roleName),
		),
	});

	if (customRoles.length === 0) {
		return null;
	}

	const merged: Record<string, string[]> = {};
	for (const entry of customRoles) {
		let parsed: Record<string, unknown>;
		try {
			parsed = JSON.parse(entry.permission) as Record<string, unknown>;
		} catch {
			continue;
		}
		for (const [resource, actions] of Object.entries(
			sanitizeCustomPermissions(parsed),
		)) {
			merged[resource] = [
				...new Set([...(merged[resource] ?? []), ...actions]),
			];
		}
	}

	return ac.newRole(merged as Parameters<typeof ac.newRole>[0]);
};

/**
 * Ensures the caller is an active member of the requested organization and
 * holds every requested permission. Organization isolation is enforced by the
 * membership lookup: without an active organization or a membership row, the
 * request is denied before any role evaluation.
 */
export const checkPermission = async (
	ctx: PermissionCtx,
	permissions: Permissions,
) => {
	const organizationId = ctx.session?.activeOrganizationId;
	if (!organizationId) {
		throw new TRPCError({
			code: "UNAUTHORIZED",
			message: "Permission denied",
		});
	}

	const memberRecord = await findMemberByUserId(ctx.user.id, organizationId);
	const role = await resolveRole(memberRecord.role, organizationId);

	if (!role) {
		throw new TRPCError({
			code: "UNAUTHORIZED",
			message: "Invalid role",
		});
	}

	const requested: Record<string, string[]> = {};
	for (const [resource, actions] of Object.entries(permissions)) {
		if (actions && actions.length > 0) requested[resource] = [...actions];
	}
	if (Object.keys(requested).length === 0) return;

	const result = role.authorize(
		requested as Parameters<typeof role.authorize>[0],
	);
	if (!result.success) {
		throw new TRPCError({
			code: "UNAUTHORIZED",
			message: result.error || "Permission denied",
		});
	}
};

export const hasPermission = async (
	ctx: PermissionCtx,
	permissions: Permissions,
): Promise<boolean> => {
	try {
		await checkPermission(ctx, permissions);
		return true;
	} catch {
		return false;
	}
};

/** Resolves every declared generic resource/action for the given organization. */
export const resolvePermissions = async (
	ctx: PermissionCtx,
): Promise<ResolvedPermissions> => {
	const organizationId = ctx.session?.activeOrganizationId;
	if (!organizationId) {
		return Object.fromEntries(
			Object.entries(statements).map(([resource, actions]) => [
				resource,
				Object.fromEntries(actions.map((action) => [action, false])),
			]),
		) as ResolvedPermissions;
	}

	const memberRecord = await findMemberByUserId(ctx.user.id, organizationId);
	const role = await resolveRole(memberRecord.role, organizationId);

	const result = {} as ResolvedPermissions;
	for (const [resource, actions] of Object.entries(statements)) {
		const resourcePerms = {} as Record<string, boolean>;
		for (const action of actions) {
			resourcePerms[action] = role
				? role.authorize({
						[resource]: [action],
					} as Parameters<typeof role.authorize>[0]).success
				: false;
		}
		(result as Record<string, Record<string, boolean>>)[resource] =
			resourcePerms;
	}

	return result;
};

export const findMemberByUserId = async (
	userId: string,
	organizationId: string,
) => {
	if (!organizationId) {
		throw new TRPCError({
			code: "UNAUTHORIZED",
			message: "Permission denied",
		});
	}

	const result = await db.query.member.findFirst({
		where: and(
			eq(member.userId, userId),
			eq(member.organizationId, organizationId),
		),
		with: {
			user: true,
		},
	});

	if (!result) {
		throw new TRPCError({
			code: "UNAUTHORIZED",
			message: "Permission denied",
		});
	}
	return result;
};
