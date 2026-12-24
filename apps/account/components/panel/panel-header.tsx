"use client";

import {
	Button,
	cn,
	Dialog,
	DropdownMenu,
	Input,
	Text,
} from "@account/react";
import {
	ArrowSquareOutIcon,
	BellIcon,
	ChatCircleDotsIcon,
	DotsThreeIcon,
	GearSixIcon,
	KeyboardIcon,
	LifebuoyIcon,
	MagnifyingGlassIcon,
	MoonIcon,
	SignOutIcon,
	SunIcon,
} from "@phosphor-icons/react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { useRouter } from "next/router";
import * as React from "react";
import { toast } from "sonner";
import type { AccountUser } from "@/lib/account-page";
import { authClient } from "@/lib/auth-client";
import { MeetAvatar } from "./meet-avatar";
import { accountPath, createNavigation } from "./navigation";

/** The signed-in user as the panel already resolved them on the server. */
export type PanelHeaderUser = AccountUser;

/** Public support entry points, shared with the rest of the product. */
export const SUPPORT_URL =
	"https://github.com/skygenesisenterprise/account/issues";
const FEEDBACK_URL =
	"https://github.com/skygenesisenterprise/account/issues/new";

const KEYBOARD_SHORTCUTS = [
	{ label: "Search", keys: "K" },
	{ label: "Open settings", keys: "Shift+," },
	{ label: "Open help and support", keys: "F1" },
	{ label: "Show keyboard shortcuts", keys: "." },
] as const;

const COMPACT_MENU =
	"text-[13px] [&_[data-aether-part=item]]:h-7! [&_[data-aether-part=item]]:min-h-0! [&_[data-aether-part=item]]:gap-2! [&_[data-aether-part=item]]:px-1.5! [&_[data-aether-part=item]]:py-0! [&_[data-aether-part=item]]:text-[13px] [&_[data-aether-part=link-item]]:h-7! [&_[data-aether-part=link-item]]:min-h-0! [&_[data-aether-part=link-item]]:gap-2! [&_[data-aether-part=link-item]]:px-1.5! [&_[data-aether-part=link-item]]:py-0! [&_[data-aether-part=link-item]]:text-[13px] [&_[data-aether-part=submenu-trigger]]:h-7! [&_[data-aether-part=submenu-trigger]]:min-h-0! [&_[data-aether-part=submenu-trigger]]:gap-2! [&_[data-aether-part=submenu-trigger]]:px-1.5! [&_[data-aether-part=submenu-trigger]]:py-0! [&_[data-aether-part=submenu-trigger]]:text-[13px] [&_[data-aether-part=radio-item]]:h-7! [&_[data-aether-part=radio-item]]:min-h-0! [&_[data-aether-part=radio-item]]:py-0! [&_[data-aether-part=radio-item]]:text-[13px] [&_span.ml-auto]:text-[11px] [&_span.ml-auto]:opacity-70";

interface SearchEntry {
	id: string;
	label: string;
	href: string;
}

function useAccountSearchEntries(): SearchEntry[] {
	return React.useMemo(() => {
		const navigation = createNavigation();
		const entries: SearchEntry[] = [];
		for (const section of navigation.sections) {
			for (const item of section.items) {
				for (const child of item.children ?? []) {
					if (child.implemented) {
						entries.push({
							id: child.id,
							label: child.label,
							href: child.href,
						});
					}
				}
				if (item.implemented) {
					entries.push({ id: item.id, label: item.label, href: item.href });
				}
			}
		}
		return entries;
	}, []);
}

/**
 * Top bar of the personal account panel.
 *
 * Reuses the Aether Meet header affordances (search dialog, options menu,
 * keyboard shortcuts, theme switch, avatar menu) and adapts their destinations
 * to `/account/*`. No organization, workspace or infrastructure state.
 */
export function PanelHeader({ user }: { user: PanelHeaderUser }) {
	const router = useRouter();
	const { resolvedTheme, setTheme } = useTheme();
	const searchEntries = useAccountSearchEntries();

	const [searchOpen, setSearchOpen] = React.useState(false);
	const [searchQuery, setSearchQuery] = React.useState("");
	const [shortcutLabel, setShortcutLabel] = React.useState("Ctrl K");
	const [isMac, setIsMac] = React.useState(false);
	const [mounted, setMounted] = React.useState(false);
	const [shortcutsOpen, setShortcutsOpen] = React.useState(false);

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
				void router.push(accountPath("settings/general"));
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
				? searchEntries
				: searchEntries.filter((entry) =>
						entry.label.toLowerCase().includes(normalizedQuery),
					),
		[normalizedQuery, searchEntries],
	);

	const closeSearch = () => {
		setSearchOpen(false);
		setSearchQuery("");
	};

	const copyAccountId = async () => {
		try {
			await navigator.clipboard.writeText(user.id);
			toast.success("Account ID copied");
		} catch {
			toast.error("Could not copy the account ID");
		}
	};

	const signOut = async () => {
		try {
			await authClient.signOut();
		} finally {
			// Full navigation so the next request carries no session cookie.
			window.location.assign("/login");
		}
	};

	const displayName = user.name;
	const displayEmail = user.email;
	const isDark = mounted && resolvedTheme === "dark";

	return (
		<header className="flex h-[58px] shrink-0 items-center gap-2 border-b border-aether-line bg-aether-base px-3 sm:px-4">
			<Link
				href="/account/home"
				aria-label="My Account home"
				className="flex size-8 shrink-0 items-center justify-center rounded-lg text-aether-default outline-none transition-colors hover:bg-aether-tint focus-visible:ring-2 focus-visible:ring-aether-brand"
			>
				<img
					src="/account.png"
					alt=""
					aria-hidden="true"
					className="size-7 object-contain"
				/>
			</Link>

			<div className="flex min-w-0 flex-1 items-center px-1 sm:px-4">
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
					<DropdownMenu.LinkItem
						href={accountPath("settings/general")}
						icon={GearSixIcon}
					>
						Settings
					</DropdownMenu.LinkItem>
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
					</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu>

			<Button
				variant="ghost"
				shape="square"
				size="sm"
				icon={<BellIcon className="size-[18px]" aria-hidden="true" />}
				aria-label="Notifications"
				onClick={() => void router.push(accountPath("notifications"))}
			/>

			{/* Account menu, same layout as the Aether Meet header, adapted to My Account */}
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
							image={user.image ?? null}
							size="sm"
							className="[&>span:first-child]:size-7 [&>span:first-child]:text-[10px]"
						/>
					</button>
				</DropdownMenu.Trigger>
				<DropdownMenu.Content
					align="end"
					className={cn("w-[280px] p-0", COMPACT_MENU)}
				>
					<div className="flex items-center justify-between gap-2 px-4 pt-3 pb-1">
						<span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-aether-subtle">
							Personal account
						</span>
						<DropdownMenu.Item
							onClick={() => void signOut()}
							className="h-auto! shrink-0 rounded-md px-1! py-0.5! text-xs! text-aether-subtle! data-highlighted:bg-transparent! data-highlighted:text-aether-default!"
						>
							Sign out
						</DropdownMenu.Item>
					</div>

					<div className="flex items-start gap-2.5 px-4 pt-2 pb-1">
						<MeetAvatar
							name={displayName}
							image={user.image ?? null}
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
								href={accountPath("profile/personal-information")}
								className="mt-0.5 inline-flex w-fit items-center gap-1 rounded text-xs leading-4 text-aether-subtle outline-none hover:text-aether-default hover:underline focus-visible:ring-2 focus-visible:ring-aether-brand"
							>
								View account
								<ArrowSquareOutIcon className="size-3" aria-hidden="true" />
							</Link>
						</div>
					</div>

					<div className="flex flex-col pt-1 pb-2">
						<DropdownMenu.LinkItem
							href={accountPath("profile/personal-information")}
							icon={GearSixIcon}
						>
							Profile
						</DropdownMenu.LinkItem>
						<DropdownMenu.LinkItem
							href={accountPath("settings/general")}
							icon={GearSixIcon}
						>
							Settings
						</DropdownMenu.LinkItem>
						<DropdownMenu.Sub>
							<DropdownMenu.SubTrigger icon={isDark ? SunIcon : MoonIcon}>
								Appearance
							</DropdownMenu.SubTrigger>
							<DropdownMenu.SubContent className={cn("w-40", COMPACT_MENU)}>
								<DropdownMenu.RadioGroup
									value={resolvedTheme ?? "system"}
									onValueChange={setTheme}
								>
									<DropdownMenu.RadioItem value="light">
										Light
										<DropdownMenu.RadioItemIndicator />
									</DropdownMenu.RadioItem>
									<DropdownMenu.RadioItem value="dark">
										Dark
										<DropdownMenu.RadioItemIndicator />
									</DropdownMenu.RadioItem>
									<DropdownMenu.RadioItem value="system">
										System
										<DropdownMenu.RadioItemIndicator />
									</DropdownMenu.RadioItem>
								</DropdownMenu.RadioGroup>
							</DropdownMenu.SubContent>
						</DropdownMenu.Sub>
						<DropdownMenu.Item onClick={copyAccountId}>
							Copy account ID
						</DropdownMenu.Item>
						<DropdownMenu.Item
							icon={SignOutIcon}
							variant="danger"
							onClick={() => void signOut()}
						>
							Sign out
						</DropdownMenu.Item>
					</div>
				</DropdownMenu.Content>
			</DropdownMenu>

			<Dialog.Root open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
				<Dialog className="w-full max-w-md p-5">
					<div className="flex flex-col gap-4">
						<div>
							<Dialog.Title className="text-base font-semibold text-aether-default">
								Keyboard shortcuts
							</Dialog.Title>
							<p className="mt-0.5 text-xs leading-5 text-aether-subtle">
								Shortcuts available in My Account.
							</p>
						</div>
						<ul className="flex flex-col divide-y divide-aether-hairline">
							{KEYBOARD_SHORTCUTS.map((shortcut) => (
								<li
									key={shortcut.label}
									className="flex items-center justify-between gap-3 py-2 text-sm"
								>
									<span className="text-aether-default">{shortcut.label}</span>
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
							Search My Account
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
						{searchResults.map((entry) => (
							<li key={entry.id}>
								<button
									type="button"
									className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-aether-default outline-none hover:bg-aether-tint focus-visible:ring-2 focus-visible:ring-aether-brand"
									onClick={() => {
										closeSearch();
										void router.push(entry.href);
									}}
								>
									<span className="flex-1 truncate">{entry.label}</span>
								</button>
							</li>
						))}
						{searchResults.length === 0 && (
							<li className="px-2 py-3">
								<Text variant="secondary" size="sm" as="p">
									No page or section matches this query.
								</Text>
							</li>
						)}
					</ul>
				</Dialog>
			</Dialog.Root>
		</header>
	);
}
