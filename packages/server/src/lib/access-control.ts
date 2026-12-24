import { createAccessControl } from "better-auth/plugins/access";

/**
 * Aether Meet access control statements.
 *
 * Only generic organization, identity and foundation resources are declared.
 * The first five keys are the Better Auth organization plugin defaults; the
 * rest map to Aether Meet's generic building blocks (API keys, audit logging,
 * notifications, S3-compatible object storage, vault providers and AI
 * providers). Hosting/orchestration resources (Docker, SSH, Traefik, servers,
 * deployments, domains, certificates, backups, ...) are deliberately absent:
 * they do not belong to the communication/collaboration backend and unknown
 * permissions always deny.
 */
export const statements = {
	// Better Auth organization plugin defaults
	organization: ["update", "delete"],
	member: ["read", "create", "update", "delete"],
	invitation: ["create", "cancel"],
	team: ["create", "update", "delete"],
	ac: ["create", "read", "update", "delete"],

	// Generic Aether Meet foundation resources
	api: ["read"],
	auditLog: ["read"],
	notification: ["read", "create", "update", "delete"],
	objectStorage: ["read", "create", "update", "delete"],
} as const;

export const ac = createAccessControl(statements);

/** Owner role — full access within the organization. */
export const ownerRole = ac.newRole({
	organization: ["update", "delete"],
	member: ["read", "create", "update", "delete"],
	invitation: ["create", "cancel"],
	team: ["create", "update", "delete"],
	ac: ["create", "read", "update", "delete"],
	api: ["read"],
	auditLog: ["read"],
	notification: ["read", "create", "update", "delete"],
	objectStorage: ["read", "create", "update", "delete"],
});

/** Admin role — same as owner but cannot delete the organization. */
export const adminRole = ac.newRole({
	organization: ["update"],
	member: ["read", "create", "update", "delete"],
	invitation: ["create", "cancel"],
	team: ["create", "update", "delete"],
	ac: ["create", "read", "update", "delete"],
	api: ["read"],
	auditLog: ["read"],
	notification: ["read", "create", "update", "delete"],
	objectStorage: ["read", "create", "update", "delete"],
});

/**
 * Member role — least privilege base permissions.
 * Members may read the organization's generic configuration and provider
 * references (never secret values or audit records); all management actions
 * are reserved for owner/admin or an explicitly granted custom role.
 */
export const memberRole = ac.newRole({
	organization: [],
	member: [],
	invitation: [],
	team: [],
	ac: ["read"],
	api: [],
	auditLog: [],
	notification: ["read"],
	objectStorage: ["read"],
});
