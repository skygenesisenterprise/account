import path from "node:path";

/**
 * General server configuration for the Account backend.
 *
 * This module has no infrastructure-administration dependency (no Docker,
 * SSH, Traefik, DNS or certificate authority client). Account has a single
 * hosting model and boots with only its own runtime dependencies.
 */

/**
 * Development-only escape hatch for protected workspaces. Ignored whenever
 * NODE_ENV=production.
 */
export const allowUnlicensedDevInstance = (): boolean =>
	process.env.NODE_ENV !== "production" &&
	["1", "true", "yes"].includes(
		(process.env.ACCOUNT_ALLOW_UNLICENSED_DEV ?? "").toLowerCase(),
	);

// Body size limits for the OpenAPI catch-all route.
const parseByteSize = (envVar: string, fallback: number): number => {
	const raw = process.env[envVar];
	if (!raw) return fallback;
	const parsed = Number(raw);
	if (!Number.isInteger(parsed) || parsed <= 0) {
		console.warn(`Invalid ${envVar}="${raw}", using default ${fallback}`);
		return fallback;
	}
	return parsed;
};

export const OPENAPI_MAX_JSON_BODY_SIZE = parseByteSize(
	"OPENAPI_MAX_JSON_BODY_SIZE",
	10 * 1024 * 1024,
);

export const OPENAPI_MAX_UPLOAD_SIZE = parseByteSize(
	"OPENAPI_MAX_UPLOAD_SIZE",
	1024 * 1024 * 1024,
);

/** Filesystem layout for Account's own configuration and identity data. */
export const paths = (isServer = false) => {
	const BASE_PATH = isServer
		? "/etc/account"
		: process.env.ACCOUNT_CONFIG_PATH ||
			(process.env.NODE_ENV === "production"
				? "/etc/account"
				: path.join(process.cwd(), ".docker"));

	return {
		BASE_PATH,
		LOGS_PATH: `${BASE_PATH}/logs`,
		IDENTITY_PATH: `${BASE_PATH}/identity`,
		CERTIFICATES_PATH: `${BASE_PATH}/certificates`,
		MONITORING_PATH: `${BASE_PATH}/monitoring`,
	};
};
