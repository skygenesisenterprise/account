import fs from "node:fs";

export const {
	DATABASE_URL,
	POSTGRES_PASSWORD_FILE,
	POSTGRES_USER = "account",
	POSTGRES_DB = "account",
	POSTGRES_HOST = "account-postgres",
	POSTGRES_PORT = "5432",
} = process.env;

export function readSecret(path: string): string {
	try {
		return fs.readFileSync(path, "utf8").trim();
	} catch {
		throw new Error(`Cannot read secret at ${path}`);
	}
}

function resolveDbUrl(): string {
	if (DATABASE_URL) {
		return DATABASE_URL;
	}
	if (POSTGRES_PASSWORD_FILE) {
		const password = readSecret(POSTGRES_PASSWORD_FILE);
		return `postgres://${POSTGRES_USER}:${encodeURIComponent(
			password,
		)}@${POSTGRES_HOST}:${POSTGRES_PORT}/${POSTGRES_DB}`;
	}
	if (process.env.NODE_ENV === "test") {
		return "postgres://account:test@localhost:5432/account";
	}
	throw new Error(
		"DATABASE_URL or POSTGRES_PASSWORD_FILE must be configured. " +
			"No default database credentials are allowed in production or development.",
	);
}

export const dbUrl: string = resolveDbUrl();
