import { z } from "zod";

const internalLinkSchema = z
	.string()
	.max(512)
	.refine((value) => value.startsWith("/account/"), {
		message: "Activity links must point inside /meet.",
	});

export const activityPayloadSchema = z.object({
	title: z.string().trim().min(1).max(200),
	body: z.string().max(1000).optional(),
	excerpt: z.string().max(500).optional(),
	link: internalLinkSchema.optional(),
	actorName: z.string().max(120).optional(),
	actorImage: z.string().max(2048).nullable().optional(),
	teamId: z.string().max(120).optional(),
	teamName: z.string().max(120).optional(),
	channelId: z.string().max(120).optional(),
	channelName: z.string().max(120).optional(),
	postId: z.string().max(120).optional(),
	replyId: z.string().max(120).optional(),
	conversationId: z.string().max(120).optional(),
	invitationId: z.string().max(120).optional(),
	emoji: z.string().max(16).optional(),
	actorType: z.enum(["user", "agent", "system"]).optional(),
});

export const activityRecipientSchema = z.object({
	userId: z.string().min(1),
	dedupeKey: z.string().max(300).optional(),
});

export const publishActivityEventSchema = z.object({
	organizationId: z.string().min(1).nullable(),
	actorId: z.string().min(1),
	eventType: z.string().min(1),
	resourceType: z.string().min(1).max(60),
	resourceId: z.string().min(1).max(120),
	payload: activityPayloadSchema,
	dedupeKey: z.string().max(300).optional(),
	recipients: z.array(activityRecipientSchema).min(1).max(200),
});

export type PublishActivityEventInput = z.infer<
	typeof publishActivityEventSchema
>;

export const activityFilterSchema = z.enum([
	"all",
	"unread",
	"mentions",
	"replies",
	"reactions",
	"teams",
	"meetings",
	"invitations",
	"calls",
	"copilot",
]);

export const activityPeriodSchema = z.enum(["all", "today", "week", "month"]);
