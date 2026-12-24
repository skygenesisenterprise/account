import type { ChannelType, TeamRole } from "@aether-meet/server/db/schema";

export interface PolicyResult {
	allowed: boolean;
	reason?: string;
}

const ALLOWED = { allowed: true } as const;

export const canManageTeam = (role: TeamRole): boolean =>
	role === "owner" || role === "co-owner";

export const canDeleteTeam = (role: TeamRole): boolean => role === "owner";

export const canModerateChannel = (role: TeamRole): boolean =>
	role === "owner" || role === "co-owner";

/**
 * Checks whether `actorRole` may change `targetRole` to `nextRole`.
 * The last Owner can never be demoted. Co-owners manage regular members but
 * never owners or other co-owners. Guest access is prepared at the data layer
 * but not operational yet.
 */
export const canAssignTeamRole = ({
	actorRole,
	targetRole,
	nextRole,
	ownerCount,
}: {
	actorRole: TeamRole;
	targetRole: TeamRole;
	nextRole: TeamRole;
	ownerCount: number;
}): PolicyResult => {
	if (targetRole === "guest" || nextRole === "guest") {
		return { allowed: false, reason: "Guest access is not available yet." };
	}
	if (actorRole === "owner") {
		if (targetRole === "owner" && nextRole !== "owner" && ownerCount <= 1) {
			return {
				allowed: false,
				reason: "The last owner cannot be demoted.",
			};
		}
		return ALLOWED;
	}
	if (actorRole === "co-owner") {
		if (
			targetRole === "owner" ||
			targetRole === "co-owner" ||
			nextRole === "owner" ||
			nextRole === "co-owner"
		) {
			return {
				allowed: false,
				reason: "Only an owner can manage owners and co-owners.",
			};
		}
		return ALLOWED;
	}
	return {
		allowed: false,
		reason: "You do not have permission to manage team members.",
	};
};

/**
 * Checks whether `actorRole` may remove `targetRole` from a team.
 * The last Owner is protected; co-owners cannot remove owners or co-owners.
 */
export const canRemoveTeamMember = ({
	actorRole,
	targetRole,
	ownerCount,
}: {
	actorRole: TeamRole;
	targetRole: TeamRole;
	ownerCount: number;
}): PolicyResult => {
	if (targetRole === "owner" && ownerCount <= 1) {
		return {
			allowed: false,
			reason: "The last owner cannot be removed from the team.",
		};
	}
	if (actorRole === "owner") return ALLOWED;
	if (actorRole === "co-owner") {
		if (targetRole === "owner" || targetRole === "co-owner") {
			return {
				allowed: false,
				reason: "Only an owner can remove owners and co-owners.",
			};
		}
		return ALLOWED;
	}
	return {
		allowed: false,
		reason: "You do not have permission to remove team members.",
	};
};

/** Standard channels: every team member. Private/shared: explicit members or managers. */
export const canAccessChannel = ({
	teamRole,
	channelType,
	isChannelMember,
}: {
	teamRole: TeamRole | null;
	channelType: ChannelType;
	isChannelMember: boolean;
}): boolean => {
	if (!teamRole) return false;
	if (channelType === "standard") return true;
	if (teamRole === "owner" || teamRole === "co-owner") return true;
	return isChannelMember;
};

export interface MentionCandidate {
	id: string;
	firstName?: string | null;
	lastName?: string | null;
	email?: string | null;
}

/**
 * Extracts mentioned team member ids from `@email` or `@name` tokens.
 * Matching is limited to the provided team members so a mention can never
 * reference a user outside the team.
 */
export const parseMentions = (
	content: string,
	members: readonly MentionCandidate[],
): string[] => {
	const tokens = content.match(/@[A-Za-z0-9._-]+/g) ?? [];
	if (tokens.length === 0) return [];
	const found = new Set<string>();
	for (const raw of tokens) {
		const token = raw.slice(1).toLowerCase();
		if (!token) continue;
		for (const candidate of members) {
			const email = (candidate.email ?? "").toLowerCase();
			const emailLocal = email.split("@")[0] ?? "";
			const fullName = `${candidate.firstName ?? ""}${candidate.lastName ?? ""}`
				.toLowerCase()
				.replace(/\s+/g, "");
			const first = (candidate.firstName ?? "").toLowerCase();
			const lastName = (candidate.lastName ?? "").toLowerCase();
			if (
				token === email ||
				token === emailLocal ||
				token === first ||
				token === lastName ||
				token === fullName
			) {
				found.add(candidate.id);
			}
		}
	}
	return [...found];
};

export const ROLE_RANK: Record<TeamRole, number> = {
	owner: 0,
	"co-owner": 1,
	member: 2,
	guest: 3,
};
