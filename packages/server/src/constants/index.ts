import path from "node:path";

/**
 * General server configuration for the standalone Aether Meet backend.
 *
 * This module has no infrastructure-administration dependency (no Docker,
 * SSH, Traefik, DNS or certificate authority client). Aether Meet must boot
 * in a standalone, private, enterprise or cloud deployment with only its own
 * runtime dependencies.
 */

export const IS_CLOUD = process.env.IS_CLOUD === "true";

/** Legacy flavour hint, kept for display compatibility. */
export const AETHER_MEET_FLAVOR = process.env.AETHER_MEET_FLAVOR;

/** Product the instance was launched as (`self`, `cloud` or `console`). */
export const AETHER_MEET_PRODUCT = process.env.AETHER_MEET_PRODUCT;

export const aetherMeetProducts = ["self", "cloud", "console"] as const;
export type AetherMeetProduct = (typeof aetherMeetProducts)[number];

const isAetherMeetProduct = (value: unknown): value is AetherMeetProduct =>
	typeof value === "string" &&
	(aetherMeetProducts as readonly string[]).includes(value);

/**
 * Resolves the display product from the launcher hint, then the legacy
 * flavour hint, then `IS_CLOUD`. This is a display decision only, never an
 * authorization decision.
 */
export const getConfiguredProduct = (): AetherMeetProduct => {
	if (isAetherMeetProduct(AETHER_MEET_PRODUCT)) return AETHER_MEET_PRODUCT;
	if (isAetherMeetProduct(AETHER_MEET_FLAVOR)) return AETHER_MEET_FLAVOR;
	return IS_CLOUD ? "cloud" : "self";
};

/** True only for a managed Cloud deployment (never the Console surface). */
export const isManagedCloud = (): boolean =>
	IS_CLOUD && getConfiguredProduct() !== "console";

/**
 * Development-only escape hatch for protected products. Ignored whenever
 * NODE_ENV=production.
 */
export const allowUnlicensedDevInstance = (): boolean =>
	process.env.NODE_ENV !== "production" &&
	["1", "true", "yes"].includes(
		(process.env.AETHER_MEET_ALLOW_UNLICENSED_DEV ?? "").toLowerCase(),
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

/** Filesystem layout for Aether Meet's own configuration and identity data. */
export const paths = (isServer = false) => {
	const BASE_PATH = isServer
		? "/etc/aether-meet"
		: process.env.AETHER_MEET_CONFIG_PATH ||
			(process.env.NODE_ENV === "production"
				? "/etc/aether-meet"
				: path.join(process.cwd(), ".docker"));

	return {
		BASE_PATH,
		LOGS_PATH: `${BASE_PATH}/logs`,
		IDENTITY_PATH: `${BASE_PATH}/identity`,
		CERTIFICATES_PATH: `${BASE_PATH}/certificates`,
		MONITORING_PATH: `${BASE_PATH}/monitoring`,
	};
};
