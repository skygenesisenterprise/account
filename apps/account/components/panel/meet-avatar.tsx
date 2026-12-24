import { cn } from "@account/react";
import {
	CheckIcon,
	ClockIcon,
	MinusIcon,
} from "@phosphor-icons/react";
import * as React from "react";
import { getPresenceOption, type PresenceStatus } from "./meet-presence";

const PRESENCE_BADGE_ICON: Record<PresenceStatus, typeof CheckIcon> = {
	available: CheckIcon,
	busy: MinusIcon,
	"do-not-disturb": MinusIcon,
	away: ClockIcon,
	"be-right-back": ClockIcon,
	offline: MinusIcon,
};

interface MeetAvatarProps {
	name: string;
	image?: string | null;
	presence?: PresenceStatus | null;
	size?: "xs" | "sm" | "base" | "lg";
	className?: string;
}

function getInitials(name: string): string {
	const words = name.trim().split(/\s+/).filter(Boolean);
	const first = words[0]?.[0] ?? "";
	const second = words[1]?.[0] ?? "";
	const initials = words.length > 1 ? `${first}${second}` : name.trim().slice(0, 2);
	return initials.toUpperCase() || "?";
}

const SIZE_CLASSES: Record<NonNullable<MeetAvatarProps["size"]>, string> = {
	xs: "size-5 text-[0.5625rem]",
	sm: "size-8 text-[0.6875rem]",
	base: "size-9 text-xs",
	lg: "size-11 text-sm",
};

/** Initials avatar with an optional image and presence indicator. */
export function MeetAvatar({
	name,
	image,
	presence = null,
	size = "base",
	className,
}: MeetAvatarProps) {
	const [imageFailed, setImageFailed] = React.useState(false);
	const showImage = Boolean(image) && !imageFailed;
	const presenceOption = presence ? getPresenceOption(presence) : null;

	return (
		<span
			className={cn("relative inline-flex shrink-0", className)}
			aria-hidden={presence ? undefined : true}
		>
			<span
				className={cn(
					"flex items-center justify-center overflow-hidden rounded-full bg-aether-brand-subtle font-semibold text-aether-brand select-none",
					SIZE_CLASSES[size],
				)}
			>
				{showImage ? (
					<img
						src={image ?? undefined}
						alt=""
						className="size-full object-cover"
						referrerPolicy="no-referrer"
						onError={() => setImageFailed(true)}
					/>
				) : (
					getInitials(name)
				)}
			</span>
			{presenceOption && (() => {
				const BadgeIcon = PRESENCE_BADGE_ICON[presenceOption.value];
				return (
					<span
						aria-label={presenceOption.label}
						role="img"
						className={cn(
							"absolute right-0 bottom-0 flex size-3 items-center justify-center rounded-full text-aether-white ring-2 ring-aether-base",
							presenceOption.dotClassName,
						)}
					>
						<BadgeIcon className="size-2" weight="bold" aria-hidden="true" />
					</span>
				);
			})()}
		</span>
	);
}
