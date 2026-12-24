import type { LicenseTier } from "@/components/layouts/navigation";
import { api } from "@/utils/api";

/**
 * Resolves the licence tier of the active workspace.
 *
 * Local development has no real subscription, so it defaults to the Enterprise
 * licence: that keeps licence gating from blocking developers. The dev stack is
 * the only place NODE_ENV is not "production"; production always resolves the
 * real tier.
 *
 * Shared by the `/dashboard` sidebar and the `/{organizationId}` panel so both
 * surfaces gate their destinations on the same tier.
 */
export function useWorkspaceLicense(): LicenseTier | null {
	const { data: user } = api.user.get.useQuery();
	const { data: currentPlan } = api.stripe.getCurrentPlan.useQuery(undefined, {
		refetchOnWindowFocus: false,
	});

	if (process.env.NODE_ENV !== "production" || user?.user.isEnterpriseCloud) {
		return "enterprise";
	}
	return currentPlan ? "pro" : "free";
}
