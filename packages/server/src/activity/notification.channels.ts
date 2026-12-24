/**
 * Delivery channels prepared for user notifications. Only in-app delivery is
 * implemented and reported as available; the other channels are declarative
 * placeholders until their providers are connected.
 */
export const NOTIFICATION_CHANNELS = [
	{ id: "in_app", label: "In-app", available: true },
	{ id: "push", label: "Push", available: false },
	{ id: "email", label: "Email", available: false },
	{ id: "desktop", label: "Desktop", available: false },
	{ id: "mobile", label: "Mobile", available: false },
] as const;

export type NotificationChannelId = (typeof NOTIFICATION_CHANNELS)[number]["id"];
