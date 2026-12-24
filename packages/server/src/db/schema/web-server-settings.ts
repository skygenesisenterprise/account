import { relations } from "drizzle-orm";
import { boolean, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { nanoid } from "nanoid";
import { z } from "zod";

export interface WhitelabelingConfig {
	appName: string | null;
	appDescription: string | null;
	logoUrl: string | null;
	faviconUrl: string | null;
	customCss: string | null;
	loginLogoUrl: string | null;
	supportUrl: string | null;
	docsUrl: string | null;
	errorPageTitle: string | null;
	errorPageDescription: string | null;
	footerText: string | null;
	ogImageUrl: string | null;
}

/**
 * Instance-wide generic settings.
 *
 * Only Aether Meet concerns live here: branding (whitelabeling) and the SSO
 * enforcement flag. Hosting columns (Traefik, certificates, SSH keys, Docker
 * cleanup, metrics, build concurrency, …) were removed from the schema and are
 * dropped by the legacy-hosting cleanup migration.
 */
export const webServerSettings = pgTable("webServerSettings", {
	id: text("id")
		.notNull()
		.primaryKey()
		.$defaultFn(() => nanoid()),
	whitelabelingConfig: jsonb("whitelabelingConfig")
		.$type<WhitelabelingConfig>()
		.default({
			appName: null,
			appDescription: null,
			logoUrl: null,
			faviconUrl: null,
			customCss: null,
			loginLogoUrl: null,
			supportUrl: null,
			docsUrl: null,
			errorPageTitle: null,
			errorPageDescription: null,
			footerText: null,
			ogImageUrl: null,
		}),
	enforceSSO: boolean("enforceSSO").notNull().default(false),
	createdAt: timestamp("created_at").defaultNow(),
	updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const webServerSettingsRelations = relations(
	webServerSettings,
	() => ({}),
);

const createSchema = createInsertSchema(webServerSettings, {
	id: z.string().min(1),
});

export const apiUpdateWhitelabeling = z.object({
	whitelabelingConfig: z.object({
		appName: z.string().nullable(),
		appDescription: z.string().nullable(),
		logoUrl: z.string().nullable(),
		faviconUrl: z.string().nullable(),
		customCss: z.string().nullable(),
		loginLogoUrl: z.string().nullable(),
		supportUrl: z.string().nullable(),
		docsUrl: z.string().nullable(),
		errorPageTitle: z.string().nullable(),
		errorPageDescription: z.string().nullable(),
		footerText: z.string().nullable(),
		ogImageUrl: z.string().nullable(),
	}),
});

export const apiUpdateEnforceSSO = z.object({
	enforceSSO: z.boolean(),
});
