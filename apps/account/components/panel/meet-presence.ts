import type { Icon } from "@phosphor-icons/react";
import {
	CheckCircleIcon,
	CircleDashedIcon,
	ClockCountdownIcon,
	ClockIcon,
	MinusCircleIcon,
	ProhibitIcon,
} from "@phosphor-icons/react";

export type PresenceStatus =
	| "available"
	| "busy"
	| "do-not-disturb"
	| "away"
	| "be-right-back"
	| "offline";

export interface PresenceOption {
	value: PresenceStatus;
	label: string;
	/** Semantic token class for the presence dot. */
	dotClassName: string;
	/** Semantic token class for the status icon. */
	iconClassName: string;
	icon: Icon;
}

export const PRESENCE_OPTIONS: readonly PresenceOption[] = [
	{
		value: "available",
		label: "Available",
		dotClassName: "bg-aether-success",
		iconClassName: "text-aether-success",
		icon: CheckCircleIcon,
	},
	{
		value: "busy",
		label: "Busy",
		dotClassName: "bg-aether-danger",
		iconClassName: "text-aether-danger",
		icon: MinusCircleIcon,
	},
	{
		value: "do-not-disturb",
		label: "Do not disturb",
		dotClassName: "bg-aether-danger",
		iconClassName: "text-aether-danger",
		icon: ProhibitIcon,
	},
	{
		value: "away",
		label: "Away",
		dotClassName: "bg-aether-warning",
		iconClassName: "text-aether-warning",
		icon: ClockIcon,
	},
	{
		value: "be-right-back",
		label: "Be right back",
		dotClassName: "bg-aether-warning",
		iconClassName: "text-aether-warning",
		icon: ClockCountdownIcon,
	},
	{
		value: "offline",
		label: "Appear offline",
		dotClassName: "bg-aether-badge-neutral",
		iconClassName: "text-aether-subtle",
		icon: CircleDashedIcon,
	},
];

const DEFAULT_PRESENCE: PresenceOption = PRESENCE_OPTIONS[5]!;

export function getPresenceOption(status: PresenceStatus): PresenceOption {
	return (
		PRESENCE_OPTIONS.find((option) => option.value === status) ??
		DEFAULT_PRESENCE
	);
}
