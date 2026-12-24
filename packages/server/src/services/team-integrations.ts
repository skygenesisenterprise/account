/**
 * Stable integration contracts for Aether Office services. They prepare the
 * boundaries without simulating unavailable services: no implementation is
 * shipped for Drive, Calendar, Meet Meetings or Copilot yet.
 */

export interface TeamDriveScope {
	organizationId: string;
	teamId: string;
	channelId?: string;
}

export interface TeamDriveResource {
	id: string;
	name: string;
	kind: "file" | "folder";
	url: string;
	updatedAt: string;
}

/** Aether Drive: shared team files, channel resources, document permissions. */
export interface TeamDriveIntegration {
	listResources(scope: TeamDriveScope): Promise<TeamDriveResource[]>;
	linkResource(scope: TeamDriveScope, resourceId: string): Promise<void>;
}

export interface TeamCalendarScope {
	organizationId: string;
	teamId: string;
	channelId?: string;
}

export interface TeamMeetingRequest {
	scope: TeamCalendarScope;
	title: string;
	startsAt: string;
	endsAt: string;
	timeZone: string;
}

/** Aether Calendar: team events, scheduled meetings, member availability. */
export interface TeamCalendarIntegration {
	listTeamEvents(scope: TeamCalendarScope): Promise<unknown[]>;
	scheduleMeeting(request: TeamMeetingRequest): Promise<{ id: string }>;
}

/** Aether Meet Meetings: create a meeting from a team or a channel. */
export interface TeamMeetingsIntegration {
	createTeamMeeting(request: TeamMeetingRequest): Promise<{ id: string; joinUrl: string }>;
}

/** Aether Copilot: agent presence in a team/channel, @Copilot mentions, summaries. */
export interface TeamCopilotIntegration {
	isEnabled(scope: TeamCalendarScope): Promise<boolean>;
	summarizeChannel(scope: TeamCalendarScope): Promise<string>;
}

export interface TeamIntegrations {
	drive: TeamDriveIntegration | null;
	calendar: TeamCalendarIntegration | null;
	meetings: TeamMeetingsIntegration | null;
	copilot: TeamCopilotIntegration | null;
}

/**
 * Default registry: every integration is explicitly unavailable until the
 * matching Aether Office service is connected.
 */
export const unavailableTeamIntegrations: TeamIntegrations = {
	drive: null,
	calendar: null,
	meetings: null,
	copilot: null,
};

export const getTeamIntegrationAvailability = () => ({
	drive: false,
	calendar: false,
	meetings: false,
	copilot: false,
});
