import { generateOpenApiDocument } from "@account/trpc-openapi";
import packageInfo from "../../../package.json";
import { appRouter } from "../root";
import {
	adminProcedure,
	createTRPCRouter,
	protectedProcedure,
} from "../trpc";

export const settingsRouter = createTRPCRouter({
	getWebServerSettings: protectedProcedure.query(() => null),
	getWebServerIpCandidates: adminProcedure.query(() => ({
		current: null,
		addresses: [],
	})),
	getControlPlaneRuntime: adminProcedure.query(() => null),
	getIp: protectedProcedure.query(() => ""),
	updateServerIp: adminProcedure.mutation(() => true),
	getOpenApiDocument: protectedProcedure.query(
		async ({ ctx }): Promise<unknown> => {
			const protocol = ctx.req.headers["x-forwarded-proto"];
			const url = `${protocol}://${ctx.req.headers.host}/api`;
			const openApiDocument = generateOpenApiDocument(appRouter, {
				title: "Account API",
				version: packageInfo.version,
				baseUrl: url,
				docsUrl: `${url}/settings.getOpenApiDocument`,
				tags: [
					"user",
					"organization",
					"onboarding",
					"settings",
					"status",
					"sso",
					"scim",
					"whitelabeling",
					"customRole",
					"auditLog",
				],
			});

			openApiDocument.info = {
				title: "Account API",
				description: "Personal account platform API",
				version: packageInfo.version,
			};
			openApiDocument.components = {
				...openApiDocument.components,
				securitySchemes: {
					apiKey: {
						type: "apiKey",
						in: "header",
						name: "x-api-key",
						description: "API key authentication",
					},
				},
			};
			openApiDocument.security = [{ apiKey: [] }];
			return openApiDocument;
		},
	),
});
