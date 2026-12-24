import {
	CLEANUP_CRON_JOB,
	checkGPUStatus,
	checkPortInUse,
	cleanupAll,
	cleanupAllBackground,
	cleanupBuilders,
	cleanupContainers,
	cleanupImages,
	cleanupSystem,
	cleanupVolumes,
	DEFAULT_UPDATE_DATA,
	findServerById,
	getAccessibleServerIds,
	getLogCleanupStatus,
	getAccountImageTag,
	getRemoteDocker,
	isExternalJobsEnabled,
	normalizeVersion,
	paths,
	prepareEnvironmentVariables,
	readConfigInPath,
	readDirectory,
	readEnvironmentVariables,
	readPorts,
	sendDockerCleanupNotifications,
	setupGPUSupport,
	updateServerById,
	writeTraefikConfigInPath,
	writeTraefikSetup,
} from "@account/server";
import { db } from "@account/server/db";
import { checkPermission } from "@account/server/services/permission";
import { isValidIpAddress } from "@account/server/utils/ip-address";
import { generateOpenApiDocument } from "@account/trpc-openapi";
import { TRPCError } from "@trpc/server";
import { eq, sql } from "drizzle-orm";
import { scheduledJobs, scheduleJob } from "node-schedule";
import { parse } from "yaml";
import { z } from "zod";
import { audit } from "@/server/api/utils/audit";
import {
	apiEnableDashboard,
	apiModifyTraefikConfig,
	apiReadTraefikConfig,
	apiServerSchema,
	apiTraefikConfig,
	apiUpdateDockerCleanup,
	apiUpdateWebServerBuildsConcurrency,
	projects,
	server,
} from "@/server/db/schema";
import { cleanAllDeploymentQueue } from "@/server/queues/queueSetup";
import { removeJob, schedule } from "@/server/utils/backup";
import packageInfo from "../../../package.json";
import { appRouter } from "../root";
import {
	adminProcedure,
	createTRPCRouter,
	protectedProcedure,
	publicProcedure,
} from "../trpc";

export const settingsRouter = createTRPCRouter({
	getWebServerSettings: protectedProcedure.query(() => null),
	getWebServerIpCandidates: adminProcedure.query(() => ({
		current: null,
		addresses: [],
	})),
	getControlPlaneRuntime: adminProcedure.query(() => null),
	reloadServer: adminProcedure.mutation(() => true),
	cleanAllDeploymentQueue: adminProcedure.mutation(() => true),
	reloadTraefik: adminProcedure
		.input(apiServerSchema)
		.mutation(async ({ input, ctx }) => {
			// Run in background so the request returns immediately; avoids proxy timeouts.
			void reloadDockerResource("account-traefik", input?.serverId).catch(
				(err) => {
					console.error("reloadTraefik background:", err);
				},
			);
			await audit(ctx, {
				action: "reload",
				resourceType: "settings",
				resourceName: "account-traefik",
			});
			return true;
		}),
	toggleDashboard: adminProcedure
		.input(apiEnableDashboard)
		.mutation(async ({ input, ctx }) => {
			const ports = await readPorts("account-traefik", input.serverId);
			const env = await readEnvironmentVariables(
				"account-traefik",
				input.serverId,
			);
			const preparedEnv = prepareEnvironmentVariables(env);
			let newPorts = ports;
			// If receive true, add 8080 to ports
			if (input.enableDashboard) {
				// Check if port 8080 is already in use before enabling dashboard
				const portCheck = await checkPortInUse(8080, input.serverId);
				if (portCheck.isInUse) {
					const conflictInfo = portCheck.conflictingContainer
						? ` by ${portCheck.conflictingContainer}`
						: "";
					throw new TRPCError({
						code: "CONFLICT",
						message: `Port 8080 is already in use${conflictInfo}. Please stop the conflicting service or use a different port for the Traefik dashboard.`,
					});
				}
				newPorts.push({
					targetPort: 8080,
					publishedPort: 8080,
					protocol: "tcp",
				});
			} else {
				newPorts = ports.filter((port) => port.targetPort !== 8080);
			}

			// Run in background so the request returns immediately; client polls /api/health.
			// Avoids proxy timeouts (520) while Traefik is recreated.
			void writeTraefikSetup({
				env: preparedEnv,
				additionalPorts: newPorts,
				serverId: input.serverId,
			}).catch((err) => {
				console.error("toggleDashboard background writeTraefikSetup:", err);
			});
			await audit(ctx, {
				action: "update",
				resourceType: "settings",
				resourceName: "toggle-dashboard",
			});
			return true;
		}),
	cleanUnusedImages: adminProcedure
		.input(apiServerSchema)
		.mutation(async ({ input, ctx }) => {
			await cleanupImages(input?.serverId);
			await audit(ctx, {
				action: "delete",
				resourceType: "settings",
				resourceName: "clean-unused-images",
			});
			return true;
		}),
	cleanUnusedVolumes: adminProcedure
		.input(apiServerSchema)
		.mutation(async ({ input, ctx }) => {
			await cleanupVolumes(input?.serverId);
			await audit(ctx, {
				action: "delete",
				resourceType: "settings",
				resourceName: "clean-unused-volumes",
			});
			return true;
		}),
	cleanStoppedContainers: adminProcedure
		.input(apiServerSchema)
		.mutation(async ({ input, ctx }) => {
			await cleanupContainers(input?.serverId);
			await audit(ctx, {
				action: "delete",
				resourceType: "settings",
				resourceName: "clean-stopped-containers",
			});
			return true;
		}),
	cleanDockerBuilder: adminProcedure
		.input(apiServerSchema)
		.mutation(async ({ input, ctx }) => {
			await cleanupBuilders(input?.serverId);
			await audit(ctx, {
				action: "delete",
				resourceType: "settings",
				resourceName: "clean-docker-builder",
			});
		}),
	cleanDockerPrune: adminProcedure
		.input(apiServerSchema)
		.mutation(async ({ input, ctx }) => {
			await cleanupSystem(input?.serverId);
			await cleanupBuilders(input?.serverId);
			await audit(ctx, {
				action: "delete",
				resourceType: "settings",
				resourceName: "clean-docker-prune",
			});
			return true;
		}),
	cleanAll: adminProcedure
		.input(apiServerSchema)
		.mutation(async ({ input, ctx }) => {
			// Execute cleanup in background and return immediately to avoid gateway timeouts
			const result = await cleanupAllBackground(input?.serverId);
			await audit(ctx, {
				action: "delete",
				resourceType: "settings",
				resourceName: "clean-all",
			});
			return result;
		}),
	cleanMonitoring: adminProcedure.mutation(() => true),
	getDockerDiskUsage: adminProcedure.query(() => []),
	saveSSHPrivateKey: adminProcedure.mutation(() => true),
	assignDomainServer: adminProcedure.mutation(() => true),
	cleanSSHPrivateKey: adminProcedure.mutation(() => true),
	updateDockerCleanup: adminProcedure
		.input(apiUpdateDockerCleanup)
		.mutation(async ({ input, ctx }) => {
			if (input.serverId) {
				await updateServerById(input.serverId, {
					enableDockerCleanup: input.enableDockerCleanup,
				});

				const server = await findServerById(input.serverId);

				if (server.organizationId !== ctx.session?.activeOrganizationId) {
					throw new TRPCError({
						code: "UNAUTHORIZED",
						message: "You are not authorized to access this server",
					});
				}

				if (server.enableDockerCleanup) {
					const server = await findServerById(input.serverId);
					if (server.serverStatus === "inactive") {
						throw new TRPCError({
							code: "NOT_FOUND",
							message: "Server is inactive",
						});
					}
					if (isExternalJobsEnabled()) {
						await schedule({
							cronSchedule: CLEANUP_CRON_JOB,
							serverId: input.serverId,
							type: "server",
						});
					} else {
						scheduleJob(server.serverId, CLEANUP_CRON_JOB, async () => {
							console.log(
								`Docker Cleanup ${new Date().toLocaleString()}] Running...`,
							);

							await cleanupAll(server.serverId);

							await sendDockerCleanupNotifications(server.organizationId);
						});
					}
				} else {
					if (isExternalJobsEnabled()) {
						await removeJob({
							cronSchedule: CLEANUP_CRON_JOB,
							serverId: input.serverId,
							type: "server",
						});
					} else {
						const currentJob = scheduledJobs[server.serverId];
						currentJob?.cancel();
					}
				}
			}

			await audit(ctx, {
				action: "update",
				resourceType: "settings",
				resourceName: "docker-cleanup",
			});
			return true;
		}),

	updateRemoteServersOnly: adminProcedure
		.input(z.object({ remoteServersOnly: z.boolean() }))
		.mutation(() => true),

	updateBuildsConcurrency: adminProcedure
		.input(apiUpdateWebServerBuildsConcurrency)
		.mutation(() => true),

	updateEnforceSSO: adminProcedure
		.input(z.object({ enforceSSO: z.boolean() }))
		.mutation(() => true),

	readTraefikConfig: adminProcedure.query(() => true),

	updateTraefikConfig: adminProcedure
		.input(apiTraefikConfig)
		.mutation(() => true),

	readWebServerTraefikConfig: adminProcedure.query(() => true),
	updateWebServerTraefikConfig: adminProcedure
		.input(apiTraefikConfig)
		.mutation(() => true),

	readMiddlewareTraefikConfig: adminProcedure.query(() => true),

	updateMiddlewareTraefikConfig: adminProcedure
		.input(apiTraefikConfig)
		.mutation(() => true),
	/**
	 * Backward-compatible shape kept for the existing SDK, CLI and desktop
	 * clients. Prefer `getUpdateStatus` in the UI.
	 */
	getUpdateData: protectedProcedure.mutation(() => DEFAULT_UPDATE_DATA),
	/**
	 * Full update status: running/latest version, release metadata and whether
	 * the release is actually installable (its assets are published).
	 */
	getUpdateStatus: protectedProcedure.query(() => null),
	updateServer: adminProcedure.mutation(() => true),

	getAccountVersion: protectedProcedure.query(() => {
		// The UI shows a clean version (`1.0.1`), not the raw package/tag value.
		return normalizeVersion(packageInfo.version) ?? packageInfo.version;
	}),
	getReleaseTag: protectedProcedure.query(() => {
		return getAccountImageTag();
	}),
	readDirectories: protectedProcedure
		.input(apiServerSchema)
		.query(async ({ ctx, input }) => {
			try {
				await checkPermission(ctx, { traefikFiles: ["read"] });
				const { MAIN_TRAEFIK_PATH } = paths(!!input?.serverId);
				const result = await readDirectory(MAIN_TRAEFIK_PATH, input?.serverId);
				return result || [];
			} catch (error) {
				throw error;
			}
		}),
	getTraefikOverview: protectedProcedure
		.input(apiServerSchema)
		.query(async ({ ctx, input }) => {
			await checkPermission(ctx, { traefikFiles: ["read"] });
			const serverId = input?.serverId;

			if (serverId) {
				const accessibleServerIds = await getAccessibleServerIds({
					userId: ctx.session.userId,
					activeOrganizationId: ctx.session.activeOrganizationId,
				});
				if (!accessibleServerIds.has(serverId)) {
					throw new TRPCError({ code: "UNAUTHORIZED" });
				}
			}

			const { MAIN_TRAEFIK_PATH, DYNAMIC_TRAEFIK_PATH } = paths(!!serverId);
			const mainConfig = await readConfigInPath(
				`${MAIN_TRAEFIK_PATH}/traefik.yml`,
				serverId,
			);
			let staticConfig: Record<string, unknown> = {};
			let configParseErrors = 0;
			if (mainConfig) {
				try {
					staticConfig = (parse(mainConfig) as Record<string, unknown>) ?? {};
				} catch {
					configParseErrors++;
				}
			}
			const rawEntryPoints = staticConfig.entryPoints;
			const entryPoints =
				rawEntryPoints && typeof rawEntryPoints === "object"
					? Object.entries(rawEntryPoints).map(([name, value]) => {
							const address =
								value && typeof value === "object"
									? (value as Record<string, unknown>).address
									: undefined;
							return {
								name,
								address: typeof address === "string" ? address : null,
							};
						})
					: [];

			const flattenFiles = (
				nodes: Awaited<ReturnType<typeof readDirectory>>,
			): string[] =>
				nodes.flatMap((node) => {
					if (node.type === "directory") {
						return flattenFiles(node.children ?? []);
					}
					return /\.(yaml|yml)$/i.test(node.name) ? [node.id] : [];
				});
			const dynamicRoot = await readDirectory(DYNAMIC_TRAEFIK_PATH, serverId);
			const allConfigFiles = flattenFiles(dynamicRoot);
			const configFiles = allConfigFiles.slice(0, 200);
			const configs = await Promise.all(
				configFiles.map(async (file) => {
					const content = await readConfigInPath(file, serverId);
					if (!content) return null;
					try {
						const parsed = parse(content);
						return parsed && typeof parsed === "object"
							? (parsed as Record<string, unknown>)
							: null;
					} catch {
						configParseErrors++;
						return null;
					}
				}),
			);

			const routers: Array<{
				name: string;
				rule: string | null;
				entryPoints: string[];
				service: string | null;
				middlewares: string[];
				tls: boolean;
				provider: string;
			}> = [];
			const services: Array<{
				name: string;
				provider: string;
				type: string;
				serverCount: number | null;
			}> = [];
			const middlewares: Array<{ name: string; type: string }> = [];
			const objectEntries = (value: unknown) =>
				value && typeof value === "object" && !Array.isArray(value)
					? Object.entries(value as Record<string, unknown>)
					: [];

			for (const config of configs) {
				if (!config) continue;
				const http =
					config.http && typeof config.http === "object"
						? (config.http as Record<string, unknown>)
						: {};
				for (const [name, rawRouter] of objectEntries(http.routers)) {
					if (!rawRouter || typeof rawRouter !== "object") continue;
					const router = rawRouter as Record<string, unknown>;
					routers.push({
						name,
						rule: typeof router.rule === "string" ? router.rule : null,
						entryPoints: Array.isArray(router.entryPoints)
							? router.entryPoints.filter(
									(value): value is string => typeof value === "string",
								)
							: [],
						service: typeof router.service === "string" ? router.service : null,
						middlewares: Array.isArray(router.middlewares)
							? router.middlewares.filter(
									(value): value is string => typeof value === "string",
								)
							: [],
						tls: Boolean(router.tls),
						provider: "file",
					});
				}
				for (const [name, rawService] of objectEntries(http.services)) {
					if (!rawService || typeof rawService !== "object") continue;
					const service = rawService as Record<string, unknown>;
					const type = Object.keys(service)[0] ?? "unknown";
					const loadBalancer = service.loadBalancer;
					const servers =
						loadBalancer && typeof loadBalancer === "object"
							? (loadBalancer as Record<string, unknown>).servers
							: undefined;
					services.push({
						name,
						provider: "file",
						type,
						serverCount: Array.isArray(servers) ? servers.length : null,
					});
				}
				for (const [name, rawMiddleware] of objectEntries(http.middlewares)) {
					if (!rawMiddleware || typeof rawMiddleware !== "object") continue;
					middlewares.push({
						name,
						type:
							Object.keys(rawMiddleware as Record<string, unknown>)[0] ??
							"unknown",
					});
				}
			}

			let status: "running" | "unavailable" = "unavailable";
			let version: string | null = null;
			try {
				const docker = await getRemoteDocker(serverId);
				const containers = await docker.listContainers({ all: true });
				for (const container of containers) {
					const labels = container.Labels ?? {};
					const routerNames = new Set<string>();
					for (const key of Object.keys(labels)) {
						const match = key.match(
							/^traefik\.http\.routers\.([^.]+)\.(?:rule|entrypoints|service|middlewares|tls(?:\..*)?)$/i,
						);
						const routerName = match?.[1];
						if (routerName) routerNames.add(routerName);
					}
					for (const name of routerNames) {
						const prefix = `traefik.http.routers.${name}.`;
						const label = (key: string) => labels[`${prefix}${key}`];
						routers.push({
							name,
							rule: label("rule") ?? null,
							entryPoints: (label("entrypoints") ?? "")
								.split(",")
								.map((value) => value.trim())
								.filter(Boolean),
							service: label("service") ?? null,
							middlewares: (label("middlewares") ?? "")
								.split(",")
								.map((value) => value.trim())
								.filter(Boolean),
							tls:
								label("tls") === "true" ||
								Object.keys(labels).some((key) =>
									key.startsWith(`${prefix}tls.`),
								),
							provider: "docker",
						});
					}
				}
				try {
					const container = await docker
						.getContainer("account-traefik")
						.inspect();
					if (container.State?.Running) {
						status = "running";
						version = container.Config?.Image ?? null;
					}
				} catch {
					const service = await docker.getService("account-traefik").inspect();
					const replicas = service.Spec?.Mode?.Replicated?.Replicas;
					const tasks = await docker.listTasks({
						filters: { service: [service.ID], desiredState: ["running"] },
					});
					if (tasks.length > 0) {
						status = "running";
						version = service.Spec?.TaskTemplate?.ContainerSpec?.Image ?? null;
					}
					if (replicas === 0) status = "unavailable";
				}
			} catch {
				status = "unavailable";
			}

			return {
				status,
				version,
				entryPoints,
				routers,
				services,
				middlewares,
				configFileCount: configFiles.length,
				configFileLimitReached: allConfigFiles.length > 200,
				configParseErrors,
			};
		}),

	updateTraefikFile: protectedProcedure
		.input(apiModifyTraefikConfig)
		.mutation(async ({ input, ctx }) => {
			await checkPermission(ctx, { traefikFiles: ["write"] });

			if (input.serverId) {
				const server = await findServerById(input.serverId);

				if (server.organizationId !== ctx.session?.activeOrganizationId) {
					throw new TRPCError({ code: "UNAUTHORIZED" });
				}
			}

			// writeTraefikConfigInPath rejects any path outside the Traefik
			// dynamic directory; surface that as a validation error.
			try {
				await writeTraefikConfigInPath(
					input.path,
					input.traefikConfig,
					input?.serverId,
				);
			} catch (error) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: (error as Error).message,
				});
			}
			await audit(ctx, {
				action: "update",
				resourceType: "settings",
				resourceName: "traefik-file",
			});
			return true;
		}),

	readTraefikFile: protectedProcedure
		.input(apiReadTraefikConfig)
		.query(async ({ input, ctx }) => {
			await checkPermission(ctx, { traefikFiles: ["read"] });

			if (input.serverId) {
				const server = await findServerById(input.serverId);

				if (server.organizationId !== ctx.session?.activeOrganizationId) {
					throw new TRPCError({ code: "UNAUTHORIZED" });
				}
			}

			try {
				return await readConfigInPath(input.path, input.serverId);
			} catch (error) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: (error as Error).message,
				});
			}
		}),
	getIp: protectedProcedure.query(() => ""),
	updateServerIp: adminProcedure
		.input(
			z.object({
				serverIp: z.string().trim().refine(isValidIpAddress, {
					message:
						"Enter a valid IPv4 or IPv6 address, e.g. 192.168.1.122 or 2001:db8::10",
				}),
			}),
		)
		.mutation(() => true),

	getOpenApiDocument: protectedProcedure.query(
		async ({ ctx }): Promise<unknown> => {
			const protocol = ctx.req.headers["x-forwarded-proto"];
			const url = `${protocol}://${ctx.req.headers.host}/api`;
			const openApiDocument = generateOpenApiDocument(appRouter, {
				title: "tRPC OpenAPI",
				version: packageInfo.version,
				baseUrl: url,
				docsUrl: `${url}/settings.getOpenApiDocument`,
				tags: [
					"admin",
					"docker",
					"compose",
					"registry",
					"cluster",
					"user",
					"domain",
					"destination",
					"backup",
					"deployment",
					"mounts",
					"certificates",
					"settings",
					"security",
					"redirects",
					"port",
					"project",
					"application",
					"mysql",
					"postgres",
					"redis",
					"mongo",
					"libsql",
					"mariadb",
					"sshRouter",
					"gitProvider",
					"bitbucket",
					"ai",
					"github",
					"gitlab",
					"gitea",
					"tag",
					"patch",
					"server",
					"volumeBackups",
					"environment",
					"auditLog",
					"customRole",
					"whitelabeling",
					"sso",
					"organization",
					"previewDeployment",
				],
			});

			openApiDocument.info = {
				title: "Account API",
				description: "Endpoints for account",
				version: packageInfo.version,
			};

			// Add security schemes configuration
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

			// Apply security globally to all endpoints
			openApiDocument.security = [
				{
					apiKey: [],
				},
			];
			return openApiDocument;
		},
	),
	readTraefikEnv: adminProcedure
		.input(apiServerSchema)
		.query(async ({ input }) => {
			const envVars = await readEnvironmentVariables(
				"account-traefik",
				input?.serverId,
			);
			return envVars;
		}),

	writeTraefikEnv: adminProcedure
		.input(z.object({ env: z.string(), serverId: z.string().optional() }))
		.mutation(async ({ input, ctx }) => {
			const envs = prepareEnvironmentVariables(input.env);
			const ports = await readPorts("account-traefik", input?.serverId);

			// Run in background so the request returns immediately; client polls /api/health.
			void writeTraefikSetup({
				env: envs,
				additionalPorts: ports,
				serverId: input.serverId,
			}).catch((err) => {
				console.error("writeTraefikEnv background writeTraefikSetup:", err);
			});
			await audit(ctx, {
				action: "update",
				resourceType: "settings",
				resourceName: "traefik-env",
			});
			return true;
		}),
	haveTraefikDashboardPortEnabled: adminProcedure
		.input(apiServerSchema)
		.query(async ({ input }) => {
			const ports = await readPorts("account-traefik", input?.serverId);
			return ports.some((port) => port.targetPort === 8080);
		}),

	readStatsLogs: protectedProcedure
		.meta({
			openapi: {
				path: "/read-stats-logs",
				method: "POST",
				override: true,
				enabled: false,
			},
		})
		.input(apiReadStatsLogs)
		.query(() => ({
			data: [],
			totalCount: 0,
		})),
	readStats: adminProcedure
		.meta({
			openapi: {
				path: "/read-stats",
				method: "POST",
				override: true,
				enabled: false,
			},
		})
		.input(
			z
				.object({
					dateRange: z
						.object({
							start: z.string().optional(),
							end: z.string().optional(),
						})
						.optional(),
				})
				.optional(),
		)
		.query(() => []),
	haveActivateRequests: protectedProcedure.query(() => true),
	toggleRequests: protectedProcedure
		.input(
			z.object({
				enable: z.boolean(),
			}),
		)
		.mutation(() => true),
	isUserSubscribed: protectedProcedure.query(async ({ ctx }) => {
		const haveServers = await db.query.server.findMany({
			where: eq(server.organizationId, ctx.session?.activeOrganizationId || ""),
		});
		const haveProjects = await db.query.projects.findMany({
			where: eq(
				projects.organizationId,
				ctx.session?.activeOrganizationId || "",
			),
		});
		return haveServers.length > 0 || haveProjects.length > 0;
	}),
	health: publicProcedure.query(async () => {
		try {
			await db.execute(sql`SELECT 1`);
			return { status: "ok" };
		} catch (error) {
			console.error("Database connection error:", error);
			throw error;
		}
	}),
	checkInfrastructureHealth: adminProcedure.query(() => ({
		postgres: { status: "healthy" as const },
		traefik: { status: "healthy" as const },
	})),
	setupGPU: adminProcedure
		.input(
			z.object({
				serverId: z.string().optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			if (!input.serverId) {
				throw new Error("Select a server to enable the GPU Setup");
			}

			try {
				await setupGPUSupport(input.serverId);
				await audit(ctx, {
					action: "update",
					resourceType: "settings",
					resourceName: "setup-gpu",
				});
				return { success: true };
			} catch (error) {
				console.error("GPU Setup Error:", error);
				throw error;
			}
		}),
	checkGPUStatus: adminProcedure
		.input(
			z.object({
				serverId: z.string().optional(),
			}),
		)
		.query(async ({ input }) => {
			if (!input.serverId) {
				return {
					driverInstalled: false,
					driverVersion: undefined,
					gpuModel: undefined,
					runtimeInstalled: false,
					runtimeConfigured: false,
					cudaSupport: undefined,
					cudaVersion: undefined,
					memoryInfo: undefined,
					availableGPUs: 0,
					swarmEnabled: false,
					gpuResources: 0,
				};
			}

			try {
				return await checkGPUStatus(input.serverId || "");
			} catch (error) {
				const message =
					error instanceof Error ? error.message : "Failed to check GPU status";
				throw new TRPCError({
					code: "BAD_REQUEST",
					message,
				});
			}
		}),
	updateTraefikPorts: adminProcedure
		.input(
			z.object({
				serverId: z.string().optional(),
				additionalPorts: z.array(
					z.object({
						targetPort: z.number(),
						publishedPort: z.number(),
						protocol: z.enum(["tcp", "udp", "sctp"]),
					}),
				),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			try {
				if (!input.serverId) {
					throw new TRPCError({
						code: "UNAUTHORIZED",
						message: "Please set a serverId to update Traefik ports",
					});
				}
				const env = await readEnvironmentVariables(
					"account-traefik",
					input?.serverId,
				);

				for (const port of input.additionalPorts) {
					const portCheck = await checkPortInUse(
						port.publishedPort,
						input.serverId,
					);
					if (portCheck.isInUse) {
						throw new TRPCError({
							code: "CONFLICT",
							message: `Port ${port.targetPort} is already in use by ${portCheck.conflictingContainer}`,
						});
					}
				}
				const preparedEnv = prepareEnvironmentVariables(env);

				// Run in background so the request returns immediately; client polls /api/health.
				void writeTraefikSetup({
					env: preparedEnv,
					additionalPorts: input.additionalPorts,
					serverId: input.serverId,
				}).catch((err) => {
					console.error(
						"updateTraefikPorts background writeTraefikSetup:",
						err,
					);
				});
				await audit(ctx, {
					action: "update",
					resourceType: "settings",
					resourceName: "traefik-ports",
				});
				return true;
			} catch (error) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message:
						error instanceof Error
							? error.message
							: "Error updating Traefik ports",
					cause: error,
				});
			}
		}),
	getTraefikPorts: adminProcedure
		.input(apiServerSchema)
		.query(async ({ input }) => {
			const ports = await readPorts("account-traefik", input?.serverId);
			return ports;
		}),
	updateLogCleanup: protectedProcedure
		.input(
			z.object({
				cronExpression: z.string().nullable(),
			}),
		)
		.mutation(() => true),

	getLogCleanupStatus: protectedProcedure.query(() => getLogCleanupStatus()),

	getAccountCloudIps: adminProcedure.query(() =>
		process.env.ACCOUNT_CLOUD_IPS?.split(","),
	),
});
