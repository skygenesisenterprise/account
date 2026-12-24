import {
	Button,
	cn,
	Dialog,
	DropdownMenu,
	Input,
	Loader,
	Select,
	Text,
} from "@account/react";
import {
	ArrowSquareOutIcon,
	BellIcon,
	ChatCircleDotsIcon,
	DeviceMobileIcon,
	DotsThreeIcon,
	GearSixIcon,
	KeyboardIcon,
	LifebuoyIcon,
	MagnifyingGlassIcon,
	MapPinIcon,
	MoonIcon,
	PencilSimpleIcon,
	ShieldCheckIcon,
	SunIcon,
	XIcon,
} from "@phosphor-icons/react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { useRouter } from "next/router";
import * as React from "react";
import { useMeetAccount } from "./meet-account-provider";
import type { MeetOrganizationOption } from "./meet-account-provider";
import { useMeetAdminAccess } from "./meet-admin-access";
import { MeetAvatar } from "./meet-avatar";
import { MEET_NAV_ITEMS } from "./meet-navigation";
import {
	getPresenceOption,
	PRESENCE_OPTIONS,
	type PresenceStatus,
} from "./meet-presence";

type StatusDuration = "one-hour" | "four-hours" | "today" | "this-week" | "never";

const STATUS_DURATION_ITEMS: Record<string, string> = {
	"one-hour": "1 hour",
	"four-hours": "4 hours",
	today: "Today",
	"this-week": "This week",
	never: "Never",
};

/** Compact Teams-like menu rows: 28 px high rows, 13 px labels, 11 px shortcuts. */
const COMPACT_MENU =
	"text-[13px] [&_[data-aether-part=item]]:h-7! [&_[data-aether-part=item]]:min-h-0! [&_[data-aether-part=item]]:gap-2! [&_[data-aether-part=item]]:px-1.5! [&_[data-aether-part=item]]:py-0! [&_[data-aether-part=item]]:text-[13px] [&_[data-aether-part=link-item]]:h-7! [&_[data-aether-part=link-item]]:min-h-0! [&_[data-aether-part=link-item]]:gap-2! [&_[data-aether-part=link-item]]:px-1.5! [&_[data-aether-part=link-item]]:py-0! [&_[data-aether-part=link-item]]:text-[13px] [&_[data-aether-part=submenu-trigger]]:h-7! [&_[data-aether-part=submenu-trigger]]:min-h-0! [&_[data-aether-part=submenu-trigger]]:gap-2! [&_[data-aether-part=submenu-trigger]]:px-1.5! [&_[data-aether-part=submenu-trigger]]:py-0! [&_[data-aether-part=submenu-trigger]]:text-[13px] [&_[data-aether-part=radio-item]]:h-7! [&_[data-aether-part=radio-item]]:min-h-0! [&_[data-aether-part=radio-item]]:py-0! [&_[data-aether-part=radio-item]]:text-[13px] [&_[data-aether-part=checkbox-item]]:h-7! [&_[data-aether-part=checkbox-item]]:min-h-0! [&_[data-aether-part=checkbox-item]]:py-0! [&_[data-aether-part=checkbox-item]]:text-[13px] [&_span.ml-auto]:text-[11px] [&_span.ml-auto]:opacity-70";

const SUPPORT_URL =
	"https://github.com/skygenesisenterprise/account/blob/main/.github/SUPPORT.md";
const FEEDBACK_URL =
	"https://github.com/skygenesisenterprise/account/issues/new";

const KEYBOARD_SHORTCUTS = [
	{ label: "Search", keys: "K" },
	{ label: "Open settings", keys: "Shift+," },
	{ label: "Open help and support", keys: "F1" },
	{ label: "Show keyboard shortcuts", keys: "." },
] as const;

const PAUSE_OPTIONS = [
	{ hours: 1, label: "For 1 hour" },
	{ hours: 4, label: "For 4 hours" },
	{ hours: 8, label: "For 8 hours" },
	{ hours: 24, label: "For 24 hours" },
] as const;

function computeExpiry(duration: StatusDuration): string | null {
	const now = new Date();
	switch (duration) {
		case "one-hour":
			return new Date(now.getTime() + 60 * 60 * 1000).toISOString();
		case "four-hours":
			return new Date(now.getTime() + 4 * 60 * 60 * 1000).toISOString();
		case "today": {
			const end = new Date(now);
			end.setHours(23, 59, 59, 999);
			return end.toISOString();
		}
		case "this-week": {
			const end = new Date(now);
			const daysUntilSunday = (7 - end.getDay()) % 7 || 7;
			end.setDate(end.getDate() + daysUntilSunday);
			end.setHours(23, 59, 59, 999);
			return end.toISOString();
		}
		case "never":
			return null;
	}
}

function formatResetTime(value: string): string {
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return "";
	const sameDay = date.toDateString() === new Date().toDateString();
	return new Intl.DateTimeFormat(undefined, {
		...(sameDay
			? { hour: "numeric", minute: "2-digit" }
			: { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
	}).format(date);
}

function isInFuture(value: string | null): boolean {
	if (!value) return false;
	const time = new Date(value).getTime();
	return !Number.isNaN(time) && time > Date.now();
}

function OrganizationMark({
	organization,
}: {
	organization: MeetOrganizationOption;
}) {
	const [imageFailed, setImageFailed] = React.useState(false);
	const initials =
		organization.name
			.trim()
			.split(/\s+/)
			.slice(0, 2)
			.map((word) => word[0]?.toUpperCase() ?? "")
			.join("") || "?";
	return (
		<span
			className="inline-flex size-5 shrink-0 items-center justify-center overflow-hidden rounded-md bg-aether-brand-subtle text-[9px] font-semibold text-aether-brand"
			aria-hidden="true"
		>
			{organization.logo && !imageFailed ? (
				<img
					src={organization.logo}
					alt=""
					className="size-full object-cover"
					referrerPolicy="no-referrer"
					onError={() => setImageFailed(true)}
				/>
			) : (
				initials
			)}
		</span>
	);
}

/** Global top bar: logo, search, options and account menu (Teams layout). */
export function MeetHeader() {
	const router = useRouter();
	const {
		user,
		activeOrganizationId,
		organizations,
		organizationsLoading,
		organizationsError,
		refreshOrganizations,
		switchOrganization,
		switchingOrganization,
		presence,
		presenceMessage,
		presenceExpiresAt,
		workLocation,
		showMessageWithPresence,
		setPresence,
		updatePresence,
		notificationsPausedUntil,
		setNotificationsPausedUntil,
		signOut,
		signingOut,
	} = useMeetAccount();
	const { resolvedTheme, setTheme } = useTheme();
	const { canAdmin } = useMeetAdminAccess();

	const [searchOpen, setSearchOpen] = React.useState(false);
	const [searchQuery, setSearchQuery] = React.useState("");
	const [shortcutLabel, setShortcutLabel] = React.useState("Ctrl K");
	const [isMac, setIsMac] = React.useState(false);
	const [mounted, setMounted] = React.useState(false);
	const [shortcutsOpen, setShortcutsOpen] = React.useState(false);
	const [statusDialogOpen, setStatusDialogOpen] = React.useState(false);
	const [statusDraft, setStatusDraft] = React.useState("");
	const [statusDuration, setStatusDuration] =
		React.useState<StatusDuration>("one-hour");

	React.useEffect(() => {
		setMounted(true);
		const mac = /mac/i.test(navigator.platform);
		setIsMac(mac);
		setShortcutLabel(mac ? "⌘K" : "Ctrl K");
	}, []);

	React.useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			const mod = event.metaKey || event.ctrlKey;
			if (!mod) return;
			const key = event.key.toLowerCase();
			if (key === "k" && !event.shiftKey) {
				event.preventDefault();
				setSearchOpen((open) => !open);
				return;
			}
			if (key === "," && event.shiftKey) {
				event.preventDefault();
				void router.push("/meet/settings");
				return;
			}
			if (key === "f1") {
				event.preventDefault();
				window.open(SUPPORT_URL, "_blank", "noopener,noreferrer");
				return;
			}
			if (key === "." && !event.shiftKey) {
				event.preventDefault();
				setShortcutsOpen((open) => !open);
			}
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	}, [router]);

	const modLabel = isMac ? "⌘" : "Ctrl+";
	const shiftLabel = isMac ? "⇧" : "Shift+";

	const normalizedQuery = searchQuery.trim().toLowerCase();
	const searchResults = React.useMemo(
		() =>
			normalizedQuery.length === 0
				? MEET_NAV_ITEMS
				: MEET_NAV_ITEMS.filter((item) =>
						item.label.toLowerCase().includes(normalizedQuery),
					),
		[normalizedQuery],
	);

	const closeSearch = () => {
		setSearchOpen(false);
		setSearchQuery("");
	};

	const handlePresenceChange = (value: unknown) => {
		const option = PRESENCE_OPTIONS.find((item) => item.value === value);
		if (option) setPresence(option.value satisfies PresenceStatus);
	};

	const handleOrganizationChange = (value: unknown) => {
		if (typeof value !== "string" || value.length === 0) return;
		if (value !== activeOrganizationId) {
			void switchOrganization(value);
		}
	};

	const openStatusDialog = () => {
		setStatusDraft(presenceMessage);
		setStatusDuration(presenceExpiresAt ? "never" : "one-hour");
		setStatusDialogOpen(true);
	};

	const saveStatus = () => {
		updatePresence({
			message: statusDraft,
			expiresAt: computeExpiry(statusDuration),
		});
		setStatusDialogOpen(false);
	};

	const clearStatus = () => {
		updatePresence({ message: "", expiresAt: null });
		setStatusDialogOpen(false);
	};

	const pauseNotifications = (hours: number) => {
		setNotificationsPausedUntil(
			new Date(Date.now() + hours * 60 * 60 * 1000).toISOString(),
		);
	};

	const notificationsPaused = isInFuture(notificationsPausedUntil);
	const messageVisible = Boolean(presenceMessage) && showMessageWithPresence;

	const displayName = user?.name ?? "Aether Meet account";
	const displayEmail = user?.email ?? "";
	const isDark = mounted && resolvedTheme === "dark";
	const presenceOption = getPresenceOption(presence);
	const activeOrganization =
		organizations.find((org) => org.id === activeOrganizationId) ?? null;

	return (
		<header className="flex h-12 shrink-0 items-center gap-2 border-b border-aether-line bg-aether-base px-3 sm:px-4">
			<Link
				href="/meet"
				aria-label="Aether Meet home"
				className="ml-2 flex size-8 shrink-0 items-center justify-center rounded-lg text-aether-default outline-none transition-colors hover:bg-aether-tint focus-visible:ring-2 focus-visible:ring-aether-brand sm:ml-1"
			>
				<img
					src="/enterprise-favicon.png"
					alt=""
					aria-hidden="true"
					className="size-7 object-contain"
				/>
			</Link>

			<div className="flex min-w-0 flex-1 items-center justify-center px-1 sm:px-4">
				<Button
					variant="secondary"
					size="sm"
					className="h-8 w-full max-w-xl justify-start gap-2 rounded-md border border-aether-line bg-aether-recessed text-aether-subtle shadow-none hover:bg-aether-fill"
					aria-label="Search"
					aria-keyshortcuts="Control+K Meta+K"
					onClick={() => setSearchOpen(true)}
				>
					<MagnifyingGlassIcon className="size-4 shrink-0" aria-hidden="true" />
					<span className="flex-1 truncate text-left text-xs">
						Search
						<span className="hidden sm:inline"> ({shortcutLabel})</span>
					</span>
				</Button>
			</div>

			<DropdownMenu>
				<DropdownMenu.Trigger>
					<Button
						variant="ghost"
						shape="square"
						size="sm"
						icon={<DotsThreeIcon className="size-[18px]" aria-hidden="true" />}
						aria-label="More options"
						aria-haspopup="menu"
						className="size-8 shrink-0 data-popup-open:bg-aether-tint data-popup-open:text-aether-default"
					/>
				</DropdownMenu.Trigger>
				<DropdownMenu.Content
					align="end"
					sideOffset={4}
					className={cn("w-[216px] p-1", COMPACT_MENU)}
				>
					<DropdownMenu.LinkItem href="/meet/settings" icon={GearSixIcon}>
						Settings
						<DropdownMenu.Shortcut className="tracking-normal">
							{modLabel}
							{shiftLabel},
						</DropdownMenu.Shortcut>
					</DropdownMenu.LinkItem>
					{canAdmin && (
						<DropdownMenu.LinkItem
							href="/meet/settings/admin"
							icon={ShieldCheckIcon}
						>
							Admin center
						</DropdownMenu.LinkItem>
					)}
					<DropdownMenu.Item
						icon={isDark ? SunIcon : MoonIcon}
						onClick={() => setTheme(isDark ? "light" : "dark")}
					>
						{isDark ? "Switch to light theme" : "Switch to dark theme"}
					</DropdownMenu.Item>
					<DropdownMenu.Separator />
					<DropdownMenu.LinkItem
						href={SUPPORT_URL}
						target="_blank"
						rel="noreferrer"
						icon={LifebuoyIcon}
					>
						Help
														<DropdownMenu.Shortcut className="tracking-normal">
									{modLabel}F1
								</DropdownMenu.Shortcut>
					</DropdownMenu.LinkItem>
					<DropdownMenu.Sub>
						<DropdownMenu.SubTrigger icon={ChatCircleDotsIcon}>
							Feedback
						</DropdownMenu.SubTrigger>
						<DropdownMenu.SubContent className={cn("w-52", COMPACT_MENU)}>
							<DropdownMenu.LinkItem
								href={FEEDBACK_URL}
								target="_blank"
								rel="noreferrer"
							>
								Send feedback
							</DropdownMenu.LinkItem>
							<DropdownMenu.LinkItem
								href={FEEDBACK_URL}
								target="_blank"
								rel="noreferrer"
							>
								Report a problem
							</DropdownMenu.LinkItem>
						</DropdownMenu.SubContent>
					</DropdownMenu.Sub>
					<DropdownMenu.Item
						icon={KeyboardIcon}
						onClick={() => setShortcutsOpen(true)}
					>
						Keyboard shortcuts
													<DropdownMenu.Shortcut className="tracking-normal">
								{modLabel}.
							</DropdownMenu.Shortcut>
					</DropdownMenu.Item>
					<DropdownMenu.Separator />
					<DropdownMenu.Item icon={DeviceMobileIcon} disabled>
						Get the mobile app
					</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu>

			{/* Account dropdown, compact Teams-style panel */}
			<DropdownMenu>
				<DropdownMenu.Trigger>
										<button
						type="button"
						aria-label="Account menu"
						aria-haspopup="menu"
						className="flex size-7 shrink-0 items-center justify-center rounded-full outline-none transition-colors hover:bg-aether-tint focus-visible:ring-2 focus-visible:ring-aether-brand data-popup-open:bg-aether-tint"
					>
						<MeetAvatar
							name={displayName}
							image={user?.image ?? null}
							presence={presence}
							size="sm"
							className="[&>span:first-child]:size-7 [&>span:first-child]:text-[10px] [&>span:last-child]:size-2 [&>span:last-child]:ring-1 [&>span:last-child>svg]:size-1.5"
						/>
					</button>
				</DropdownMenu.Trigger>
				<DropdownMenu.Content
					align="end"
					className={cn("w-[280px] p-0", COMPACT_MENU)}
				>
					{/* Header: active organization + sign out */}
					<div className="flex items-center justify-between gap-2 px-4 pt-3 pb-1">
						{organizationsLoading ? (
							<div
								className="flex min-w-0 flex-1 items-center gap-2 px-1 py-1"
								role="status"
								aria-live="polite"
							>
								<Loader size={12} />
								<span className="truncate text-xs text-aether-subtle">
									Loading organization
								</span>
							</div>
						) : !organizationsError &&
							organizations.length > 1 ? (
							<DropdownMenu.Sub>
								<DropdownMenu.SubTrigger
									className="h-auto! min-w-0 flex-1 gap-1.5! rounded-md! bg-transparent! px-0! py-0! text-[13px]! font-semibold! [&>svg:last-child]:size-3!! [&>svg:last-child]:text-aether-subtle!"
								>
									<span className="min-w-0 flex-1 truncate">
										{switchingOrganization
											? "Switching organization…"
											: (activeOrganization?.name ?? "Select organization")}
									</span>
								</DropdownMenu.SubTrigger>
								<DropdownMenu.SubContent className={cn("w-72", COMPACT_MENU)}>
									<div className="px-1.5 py-1 text-xs font-semibold text-aether-subtle">
										Switch organization
									</div>
									<DropdownMenu.RadioGroup
										value={activeOrganizationId ?? ""}
										onValueChange={handleOrganizationChange}
									>
										{organizations.map((organization) => (
											<DropdownMenu.RadioItem
												key={organization.id}
												value={organization.id}
												disabled={
													switchingOrganization !== null ||
													organization.id === activeOrganizationId
												}
											>
												<OrganizationMark organization={organization} />
												<span className="flex min-w-0 flex-1 flex-col">
													<span className="truncate">{organization.name}</span>
													<span className="truncate text-[11px] text-aether-subtle">
														{organization.slug ?? "No domain configured"}
													</span>
												</span>
												<DropdownMenu.RadioItemIndicator />
											</DropdownMenu.RadioItem>
										))}
									</DropdownMenu.RadioGroup>
									{switchingOrganization && (
										<div
											className="flex items-center gap-2 px-2 py-1.5"
											role="status"
											aria-live="polite"
										>
											<Loader size={12} />
											<span className="text-xs text-aether-subtle">
												Switching organization
											</span>
										</div>
									)}
								</DropdownMenu.SubContent>
							</DropdownMenu.Sub>
						) : (
							<div className="flex min-w-0 flex-1 items-center px-1">
								{activeOrganization ? (
									<span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-aether-default">
										{activeOrganization.name}
									</span>
								) : (
									<span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-aether-subtle">
										{organizationsError
											? "Organization unavailable"
											: "Personal account"}
									</span>
								)}
							</div>
						)}
						<DropdownMenu.Item
							disabled={signingOut}
							onClick={() => void signOut()}
							className="h-auto! shrink-0 rounded-md px-1! py-0.5! text-xs! text-aether-subtle! data-highlighted:bg-transparent! data-highlighted:text-aether-default!"
						>
							Sign out
						</DropdownMenu.Item>
					</div>

					{/* User identity from Aether Identity */}
					<div className="flex items-start gap-2.5 px-4 pt-2 pb-1">
						<MeetAvatar
							name={displayName}
							image={user?.image ?? null}
							size="lg"
							className="[&>span:first-child]:bg-aether-recessed [&>span:first-child]:ring-1 [&>span:first-child]:ring-aether-line"
						/>
						<div className="flex min-w-0 flex-1 flex-col">
							<span className="truncate text-sm leading-5 font-semibold text-aether-default">
								{displayName}
							</span>
							<span className="truncate text-xs leading-5 text-aether-subtle">
								{displayEmail}
							</span>
							<Link
								href="/meet/settings?section=profile"
								className="mt-0.5 inline-flex w-fit items-center gap-1 rounded text-xs leading-4 text-aether-subtle outline-none hover:text-aether-default hover:underline focus-visible:ring-2 focus-visible:ring-aether-brand"
							>
								View account
								<ArrowSquareOutIcon
									className="size-3"
									aria-hidden="true"
								/>
							</Link>
							{messageVisible && (
								<span className="mt-0.5 line-clamp-2 text-xs leading-4 break-words text-aether-subtle">
									{presenceMessage}
									{presenceExpiresAt && (
										<span className="block text-[11px]">
											Until {formatResetTime(presenceExpiresAt)}
										</span>
									)}
								</span>
							)}
						</div>
					</div>

					{/* Compact account and presence actions */}
					<div className="flex flex-col pt-1 pb-2 [&_[data-aether-part=submenu-trigger]]:h-7! [&_[data-aether-part=submenu-trigger]]:gap-2! [&_[data-aether-part=submenu-trigger]]:py-0! [&_[data-aether-part=submenu-trigger]]:pr-3.5! [&_[data-aether-part=submenu-trigger]]:pl-[66px]! [&_[data-aether-part=submenu-trigger]>svg:last-child]:size-3.5! [&_[data-aether-part=submenu-trigger]>svg:last-child]:text-aether-subtle [&_[data-aether-part=icon]]:text-aether-subtle">
						<DropdownMenu.Sub>
							<DropdownMenu.SubTrigger
								aria-label={presenceOption.label}
								icon={
									<presenceOption.icon
										className={cn(
											"size-4 shrink-0",
											presenceOption.iconClassName,
										)}
									/>
								}
							>
								<span className="min-w-0 flex-1 truncate">
									{presenceOption.label}
								</span>
							</DropdownMenu.SubTrigger>
							<DropdownMenu.SubContent className={cn("w-64", COMPACT_MENU)}>
								<DropdownMenu.RadioGroup
									value={presence}
									onValueChange={handlePresenceChange}
								>
									{PRESENCE_OPTIONS.map((option) => {
										const Icon = option.icon;
										return (
											<DropdownMenu.RadioItem
												key={option.value}
												value={option.value}
											>
												<Icon
													className={cn(
														"size-4 shrink-0",
														option.iconClassName,
													)}
													aria-hidden="true"
												/>
												{option.label}
												<DropdownMenu.RadioItemIndicator />
											</DropdownMenu.RadioItem>
										);
									})}
								</DropdownMenu.RadioGroup>
								{presenceExpiresAt && (
									<>
										<DropdownMenu.Separator />
										<p className="px-2 py-1.5 text-[11px] text-aether-subtle">
											Presence resets at {formatResetTime(presenceExpiresAt)}
										</p>
									</>
								)}
							</DropdownMenu.SubContent>
						</DropdownMenu.Sub>

						<DropdownMenu.Sub>
							<DropdownMenu.SubTrigger icon={BellIcon}>
								<span className="min-w-0 flex-1 truncate">
									{notificationsPaused ? "Notifications paused" : "Pause notifications"}
								</span>
							</DropdownMenu.SubTrigger>
							<DropdownMenu.SubContent className={cn("w-64", COMPACT_MENU)}>
								<div className="px-1.5 py-1 text-xs font-semibold text-aether-subtle">
									{notificationsPaused && notificationsPausedUntil
										? `Paused until ${formatResetTime(notificationsPausedUntil)}`
										: "Pause notifications"}
								</div>
								{PAUSE_OPTIONS.map((option) => (
									<DropdownMenu.Item
										key={option.hours}
										onClick={() => pauseNotifications(option.hours)}
									>
										{option.label}
									</DropdownMenu.Item>
								))}
								{notificationsPaused && (
									<>
										<DropdownMenu.Separator />
										<DropdownMenu.Item
											onClick={() => setNotificationsPausedUntil(null)}
										>
											Resume notifications
										</DropdownMenu.Item>
									</>
								)}
							</DropdownMenu.SubContent>
						</DropdownMenu.Sub>

						<DropdownMenu.Sub>
							<DropdownMenu.SubTrigger icon={MapPinIcon}>
								<span className="min-w-0 flex-1 truncate">Set work location</span>
							</DropdownMenu.SubTrigger>
							<DropdownMenu.SubContent className={cn("w-52", COMPACT_MENU)}>
								<DropdownMenu.Item
									selected={workLocation === "office"}
									onClick={() => updatePresence({ workLocation: "office" })}
								>
									Office
								</DropdownMenu.Item>
								<DropdownMenu.Item
									selected={workLocation === "remote"}
									onClick={() => updatePresence({ workLocation: "remote" })}
								>
									Remote
								</DropdownMenu.Item>
								<DropdownMenu.Separator />
								<DropdownMenu.Item
									disabled={workLocation === null}
									onClick={() => updatePresence({ workLocation: null })}
								>
									Clear work location
								</DropdownMenu.Item>
							</DropdownMenu.SubContent>
						</DropdownMenu.Sub>

						<DropdownMenu.Sub>
							<DropdownMenu.SubTrigger icon={PencilSimpleIcon}>
								<span className="min-w-0 flex-1 truncate">
									Set status message
								</span>
							</DropdownMenu.SubTrigger>
							<DropdownMenu.SubContent className={cn("w-64", COMPACT_MENU)}>
								<DropdownMenu.Item
									icon={PencilSimpleIcon}
									onClick={openStatusDialog}
								>
									{presenceMessage ? "Edit status message…" : "Set status message…"}
								</DropdownMenu.Item>
								<DropdownMenu.Item
									selected={showMessageWithPresence}
									onClick={() =>
										updatePresence({
											showMessageWithPresence: !showMessageWithPresence,
										})
									}
								>
									Show next to my presence
								</DropdownMenu.Item>
								{presenceMessage && (
									<>
										<DropdownMenu.Separator />
										<DropdownMenu.Item icon={XIcon} onClick={clearStatus}>
											Clear status message
										</DropdownMenu.Item>
									</>
								)}
							</DropdownMenu.SubContent>
						</DropdownMenu.Sub>
					</div>
				</DropdownMenu.Content>
			</DropdownMenu>

			<Dialog.Root
				open={statusDialogOpen}
				onOpenChange={setStatusDialogOpen}
			>
				<Dialog className="w-full max-w-md p-5">
					<div className="flex flex-col gap-4">
						<div>
							<Dialog.Title className="text-base font-semibold text-aether-default">
								Set status message
							</Dialog.Title>
							<p className="mt-0.5 text-xs leading-5 text-aether-subtle">
								Your message appears next to your presence when it is shown.
							</p>
						</div>
						<div className="flex flex-col gap-1.5">
							<label
								htmlFor="meet-status-message"
								className="text-xs font-medium text-aether-default"
							>
								Status message
							</label>
							<Input
								id="meet-status-message"
								aria-label="Status message"
								size="sm"
								maxLength={280}
								placeholder="For example: In a meeting"
								value={statusDraft}
								onChange={(event) => setStatusDraft(event.target.value)}
								className="w-full"
							/>
							<span className="self-end text-[11px] text-aether-subtle">
								{statusDraft.length}/280
							</span>
						</div>
						<div className="flex flex-col gap-1.5">
							<span className="text-xs font-medium text-aether-default">
								Clear after
							</span>
							<Select
								aria-label="Clear status message after"
								size="sm"
								className="w-full"
								value={statusDuration}
								items={STATUS_DURATION_ITEMS}
								onValueChange={(value) => {
									if (typeof value !== "string") return;
									setStatusDuration(value as StatusDuration);
								}}
							/>
							<p className="text-[11px] leading-4 text-aether-subtle">
								When the duration ends, your presence returns to Available and
								the message is cleared.
							</p>
						</div>
						<div className="flex items-center justify-end gap-2">
							<Button
								type="button"
								variant="ghost"
								size="sm"
								className="w-auto"
								onClick={() => setStatusDialogOpen(false)}
							>
								Cancel
							</Button>
							<Button
								type="button"
								variant="primary"
								size="sm"
								className="w-auto"
								onClick={saveStatus}
							>
								Save status
							</Button>
						</div>
					</div>
				</Dialog>
			</Dialog.Root>

			<Dialog.Root open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
				<Dialog className="w-full max-w-md p-5">
					<div className="flex flex-col gap-4">
						<div>
							<Dialog.Title className="text-base font-semibold text-aether-default">
								Keyboard shortcuts
							</Dialog.Title>
							<p className="mt-0.5 text-xs leading-5 text-aether-subtle">
								Shortcuts available in Aether Meet.
							</p>
						</div>
						<ul className="flex flex-col divide-y divide-aether-hairline">
							{KEYBOARD_SHORTCUTS.map((shortcut) => (
								<li
									key={shortcut.label}
									className="flex items-center justify-between gap-3 py-2 text-sm"
								>
									<span className="text-aether-default">
										{shortcut.label}
									</span>
									<kbd className="rounded border border-aether-line bg-aether-recessed px-1.5 py-0.5 font-sans text-[11px] text-aether-subtle">
										{modLabel}
										{shortcut.keys.includes("+")
											? shortcut.keys.replace("+", shiftLabel)
											: shortcut.keys}
									</kbd>
								</li>
							))}
						</ul>
						<div className="flex justify-end">
							<Button
								type="button"
								variant="secondary"
								size="sm"
								className="w-auto"
								onClick={() => setShortcutsOpen(false)}
							>
								Close
							</Button>
						</div>
					</div>
				</Dialog>
			</Dialog.Root>

			<Dialog.Root open={searchOpen} onOpenChange={setSearchOpen}>
				<Dialog className="w-full max-w-lg p-4">
					<div className="flex items-center justify-between gap-3">
						<Dialog.Title className="text-base font-semibold text-aether-default">
							Search Aether Meet
						</Dialog.Title>
						<Dialog.Close
							render={(props) => (
								<Button
									{...props}
									variant="ghost"
									size="xs"
									aria-label="Close search"
								>
									Close
								</Button>
							)}
						/>
					</div>
					<div className="mt-3">
						<Input
							aria-label="Search pages and sections"
							placeholder="Search pages and sections"
							size="base"
							autoFocus
							value={searchQuery}
							onChange={(event) => setSearchQuery(event.target.value)}
							className="w-full"
						/>
					</div>
					<ul className="mt-3 flex max-h-72 flex-col gap-0.5 overflow-y-auto">
						{searchResults.map((item) => {
							const Icon = item.icon;
							return (
								<li key={item.key}>
									<button
										type="button"
										className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-aether-default outline-none hover:bg-aether-tint focus-visible:ring-2 focus-visible:ring-aether-brand"
										onClick={() => {
											closeSearch();
											void router.push(item.href);
										}}
									>
										<Icon
											className="size-4 shrink-0 text-aether-subtle"
											aria-hidden="true"
										/>
										<span className="flex-1 truncate">{item.label}</span>
									</button>
								</li>
							);
						})}
						{searchResults.length === 0 && (
							<li className="px-2 py-3">
								<Text variant="secondary" size="sm" as="p">
									No page or section matches this query.
								</Text>
							</li>
						)}
					</ul>
					<Text
						variant="secondary"
						size="xs"
						as="p"
						DANGEROUS_className="mt-3 leading-relaxed"
					>
						Search in messages, files and people is not available yet.
					</Text>
				</Dialog>
			</Dialog.Root>
		</header>
	);
}
