import { createTRPCRouter } from "../api/trpc";
import { onboardingRouter } from "./routers/onboarding";
import { organizationRouter } from "./routers/organization";
import { auditLogRouter } from "./routers/proprietary/audit-log";
import { customRoleRouter } from "./routers/proprietary/custom-role";
import { scimRouter } from "./routers/proprietary/scim";
import { ssoRouter } from "./routers/proprietary/sso";
import { whitelabelingRouter } from "./routers/proprietary/whitelabeling";
import { settingsRouter } from "./routers/settings";
import { statusRouter } from "./routers/status";
import { userRouter } from "./routers/user";

/**
 * Primary tRPC router for the personal account platform.
 */
export const appRouter = createTRPCRouter({
	user: userRouter,
	organization: organizationRouter,
	onboarding: onboardingRouter,
	settings: settingsRouter,
	status: statusRouter,
	sso: ssoRouter,
	scim: scimRouter,
	whitelabeling: whitelabelingRouter,
	customRole: customRoleRouter,
	auditLog: auditLogRouter,
});

export type AppRouter = typeof appRouter;
