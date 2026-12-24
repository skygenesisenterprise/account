import { db } from "@aether-meet/server/db";
import { activityEvents } from "@aether-meet/server/db/schema";
import { lt } from "drizzle-orm";

export * from "./activity.types";
export * from "./event.registry";
export * from "./event.schemas";
export * from "./event.dispatcher";
export * from "./feed.service";
export * from "./notification.preferences";
export * from "./notification.channels";

/**
 * Retention helper: deletes normalized events older than the retention window.
 * User activities and notification deliveries cascade with their event.
 * Not scheduled by default; call from a maintenance job when configured.
 */
export async function pruneExpiredActivityEvents(retentionDays = 90) {
	const cutoff = new Date(
		Date.now() - Math.max(retentionDays, 1) * 24 * 60 * 60 * 1000,
	);
	const deleted = await db
		.delete(activityEvents)
		.where(lt(activityEvents.createdAt, cutoff))
		.returning({ id: activityEvents.id });
	return { deleted: deleted.length, cutoff };
}
