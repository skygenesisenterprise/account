#!/usr/bin/env tsx

/**
 * Script to generate OpenAPI specification locally
 * This runs in CI/CD to generate the openapi.json file
 * which can then be consumed by the documentation website
 */

import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generateOpenApiDocument } from "@account/trpc-openapi";
import { appRouter } from "../server/api/root";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function generateOpenAPI() {
	try {
		console.log("🔄 Generating OpenAPI specification...");

		const openApiDocument = generateOpenApiDocument(appRouter, {
			title: "Account API",
			version: "1.0.0",
			baseUrl: "https://your-account-instance.com/api",
			docsUrl: "https://docs.account.com/api",
		});

		// Derive top-level tag metadata from the operations themselves. The
		// documentation generator (fumadocs-openapi, per: "tag") emits one
		// reference page per entry here, so a hardcoded list silently drops
		// pages whenever a router tag is added or renamed.
		const operationTags = new Set<string>();
		for (const pathItem of Object.values(openApiDocument.paths ?? {})) {
			for (const operation of Object.values(pathItem ?? {})) {
				if (!operation || typeof operation !== "object") continue;
				const tags = (operation as { tags?: string[] }).tags;
				if (Array.isArray(tags)) {
					for (const tag of tags) operationTags.add(tag);
				}
			}
		}
		openApiDocument.tags = [...operationTags].sort().map((name) => ({
			name,
		}));

		// Enhance metadata
		openApiDocument.info = {
			title: "Account API",
			description:
				"Complete API documentation for Account - Deploy applications, manage databases, and orchestrate your infrastructure. This API allows you to programmatically manage all aspects of your Account instance.",
			version: "1.0.0",
			contact: {
				name: "Account Team",
				url: "https://account.com",
			},
			license: {
				name: "Apache 2.0",
				url: "https://github.com/skygenesisenterprise/account/blob/master/LICENSE",
			},
		};

		// Add security schemes
		openApiDocument.components = {
			...openApiDocument.components,
			securitySchemes: {
				apiKey: {
					type: "apiKey",
					in: "header",
					name: "x-api-key",
					description:
						"API key authentication. Generate an API key from your Account dashboard under Settings > API Keys.",
				},
			},
		};

		// Apply global security
		openApiDocument.security = [
			{
				apiKey: [],
			},
		];

		// `@account/trpc-openapi` marks each operation with the legacy
		// "Authorization" scheme, which is not defined in the document. Point
		// those requirements at the `apiKey` scheme so the spec is internally
		// consistent and generated clients do not look for a missing scheme.
		for (const pathItem of Object.values(openApiDocument.paths ?? {})) {
			for (const operation of Object.values(pathItem ?? {})) {
				if (!operation || typeof operation !== "object") continue;
				const secured = operation as { security?: Array<Record<string, unknown>> };
				if (!Array.isArray(secured.security)) continue;
				secured.security = secured.security.map((requirement) =>
					Object.hasOwn(requirement, "Authorization")
						? { apiKey: [] }
						: requirement,
				);
			}
		}

		// Add external docs
		openApiDocument.externalDocs = {
			description: "Full documentation",
			url: "https://docs.account.com",
		};

		// Write to root of repo
		const outputPath = resolve(__dirname, "../../../openapi.json");
		writeFileSync(
			outputPath,
			JSON.stringify(openApiDocument, null, 2),
			"utf-8",
		);

		console.log("✅ OpenAPI specification generated successfully!");
		console.log(`📄 Output: ${outputPath}`);
		console.log(
			`📊 Endpoints: ${Object.keys(openApiDocument.paths || {}).length}`,
		);
	} catch (error) {
		console.error("❌ Error generating OpenAPI specification:", error);
		process.exit(1);
	} finally {
		process.exit(0);
	}
}

generateOpenAPI();
