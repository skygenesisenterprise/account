import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./user";

/**
 * Personal Aether Meet preferences stored in the Meet service context.
 *
 * Identity data (email, name, avatar, credentials) belongs to Aether Identity
 * and is never duplicated here. Organization-level policies are stored per
 * organization in `organization_app_policy` and are not part of this table.
 * Preferences are attached to the account, so they follow the user across
 * every organization they belong to.
 */
export interface MeetPersonalPreferences {
	general: {
		language: "en" | "fr" | "de" | "es" | "pt";
		timezone: string;
	};
	appearance: {
		theme: "system" | "light" | "dark";
	};
	presence: {
		status:
			| "available"
			| "busy"
			| "do-not-disturb"
			| "away"
			| "be-right-back"
			| "offline";
		message: string;
		expiresAt: string | null;
		workLocation: "office" | "remote" | null;
		showMessageWithPresence: boolean;
	};
	notifications: {
		pausedUntil: string | null;
	};
	privacy: {
		showPresence: boolean;
		readReceipts: boolean;
		showProfilePhoto: boolean;
		allowMentionSuggestions: boolean;
	};
	devices: {
		autoJoinAudio: boolean;
		autoJoinVideo: boolean;
		noiseSuppression: boolean;
		mirrorVideo: boolean;
	};
	chat: {
		enterToSend: boolean;
		messagePreviews: boolean;
		markReadOnOpen: boolean;
		playSound: boolean;
	};
	calls: {
		autoMuteMicrophone: boolean;
		autoTurnOffCamera: boolean;
		joinWithAudio: boolean;
		backgroundBlur: boolean;
	};
	copilot: {
		enabled: boolean;
		includeChatContext: boolean;
		includeMeetingContext: boolean;
		showSuggestions: boolean;
	};
	accessibility: {
		reduceMotion: boolean;
		captionFontSize: "small" | "medium" | "large";
		screenReaderAnnouncements: boolean;
	};
}

export const userMeetPreference = pgTable("user_meet_preference", {
	userId: text("user_id")
		.notNull()
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	preferences: jsonb("preferences")
		.$type<MeetPersonalPreferences>()
		.notNull()
		.default({
			general: { language: "en", timezone: "UTC" },
			appearance: { theme: "system" },
			presence: {
				status: "available",
				message: "",
				expiresAt: null,
				workLocation: null,
				showMessageWithPresence: true,
			},
			notifications: { pausedUntil: null },
			privacy: {
				showPresence: true,
				readReceipts: true,
				showProfilePhoto: true,
				allowMentionSuggestions: true,
			},
			devices: {
				autoJoinAudio: true,
				autoJoinVideo: false,
				noiseSuppression: true,
				mirrorVideo: true,
			},
			chat: {
				enterToSend: true,
				messagePreviews: true,
				markReadOnOpen: true,
				playSound: true,
			},
			calls: {
				autoMuteMicrophone: true,
				autoTurnOffCamera: true,
				joinWithAudio: true,
				backgroundBlur: false,
			},
			copilot: {
				enabled: true,
				includeChatContext: true,
				includeMeetingContext: false,
				showSuggestions: true,
			},
			accessibility: {
				reduceMotion: false,
				captionFontSize: "medium",
				screenReaderAnnouncements: true,
			},
		}),
	updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type UserMeetPreference = typeof userMeetPreference.$inferSelect;
