import { readSecret } from "../db/constants";

const HARDCODED_LEGACY_SECRET = "better-auth-secret-123456789";

const { BETTER_AUTH_SECRET, BETTER_AUTH_SECRET_FILE } = process.env;

/**
 * Resolves the secret used by Better Auth and by the shared encryption helpers.
 *
 * Set `BETTER_AUTH_SECRET` directly, or `BETTER_AUTH_SECRET_FILE` to a path
 * containing the secret (file-based secret injection). The historical default
 * is accepted only outside production so local development and test suites can
 * boot without provisioning a secret; production fails closed.
 */
function resolveBetterAuthSecret(): string {
	if (BETTER_AUTH_SECRET) {
		return BETTER_AUTH_SECRET;
	}
	if (BETTER_AUTH_SECRET_FILE) {
		return readSecret(BETTER_AUTH_SECRET_FILE);
	}
	if (process.env.NODE_ENV === "production") {
		throw new Error(
			"BETTER_AUTH_SECRET or BETTER_AUTH_SECRET_FILE must be configured in production",
		);
	}
	if (process.env.NODE_ENV !== "test") {
		console.warn(
			"[DEPRECATED AUTH CONFIG] BETTER_AUTH_SECRET is not set; falling back to the insecure development default. Configure BETTER_AUTH_SECRET or BETTER_AUTH_SECRET_FILE.",
		);
	}
	return HARDCODED_LEGACY_SECRET;
}

export const betterAuthSecret = resolveBetterAuthSecret();
