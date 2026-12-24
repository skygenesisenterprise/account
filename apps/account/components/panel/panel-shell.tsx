"use client";

import {
	CaretRightIcon,
	CaretUpDownIcon,
	MagnifyingGlassIcon,
	SignOutIcon,
} from "@phosphor-icons/react";
import { Button, DropdownMenu, LinkProvider, Sidebar } from "@account/react";
import NextLink from "next/link";
import { useRouter } from "next/router";
import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import type { AccountUser } from "@/lib/account-page";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import {
	accountPath,
	createNavigation,
	isNavigationChildActive,
	isNavigationItemActive,
	type PanelNavigationItem,
	resolveRecentNavigationPage,
} from "./navigation";
import { PanelHeader } from "./panel-header";
import { clearRecentPages, useRecentPages } from "./recent-pages";

/** Bridges the design system's links to the Next.js router. */
const PanelLink = forwardRef<
	HTMLAnchorElement,
	React.AnchorHTMLAttributes<HTMLAnchorElement> & { to?: string }
>(({ href, to, ...rest }, ref) => (
	<NextLink ref={ref} href={href ?? to ?? "#"} {...rest} />
));
PanelLink.displayName = "PanelLink";

const SUBMENU_CLASS =
	"ml-4 border-l border-aether-line pl-4 [&>li[aria-hidden]]:hidden";
const SIDEBAR_ITEM_TEXT_CLASS =
	"text-sm font-normal text-[#3F3F46] data-[active=true]:text-[#18181B]";
const SIDEBAR_SECTION_TEXT_CLASS =
	"[&>div>div]:text-xs [&>div>div]:font-medium [&>div>div]:text-[#71717A]";

const PANEL_FOOTER_LINKS = [
	"Help",
	"System status",
	"Terms of service",
	"Privacy policy",
	"Report a security issue",
] as const;

function PanelFooter() {
	return (
		<footer className="flex min-h-12 shrink-0 flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-aether-line bg-background px-4 py-2 text-xs text-muted-foreground sm:h-12 sm:flex-nowrap sm:py-0">
			{PANEL_FOOTER_LINKS.map((link, index) => (
				<span key={link} className="flex items-center gap-5">
					{index > 0 && <span aria-hidden className="h-4 w-px bg-border" />}
					<span>{link}</span>
				</span>
			))}
			<span aria-hidden className="h-4 w-px bg-border" />
			<span>© 2026 Sky Genesis Enterprise</span>
		</footer>
	);
}

function initials(name: string, email: string): string {
	const source = name.trim() || email;
	const parts = source.split(/\s+/).filter(Boolean);
	if (parts.length >= 2) {
		return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
	}
	return source.slice(0, 2).toUpperCase();
}

function NavigationRow({
	item,
	pathname,
}: {
	item: PanelNavigationItem;
	pathname: string;
}) {
	const hasActiveChild =
		item.children?.some((child) =>
			isNavigationChildActive(item, child, { pathname }),
		) ?? false;
	const [open, setOpen] = useState(
		item.children?.length ? hasActiveChild : false,
	);

	useEffect(() => {
		if (hasActiveChild) setOpen(true);
	}, [hasActiveChild]);

	const content = (
		<>
			<span className="min-w-0 flex-1 truncate">{item.label}</span>
			{item.badge && <Sidebar.MenuBadge>{item.badge}</Sidebar.MenuBadge>}
			{item.children && item.children.length > 0 && (
				<CaretRightIcon
					aria-hidden
					className="ml-auto size-3 shrink-0 text-aether-subtle transition-transform group-data-[open]/menu-button:rotate-90 group-data-[state=collapsed]/sidebar:hidden"
				/>
			)}
		</>
	);

	if (item.children && item.children.length > 0) {
		return (
			<Sidebar.MenuItem>
				<Sidebar.Collapsible open={open} onOpenChange={setOpen}>
					<Sidebar.CollapsibleTrigger
						render={
							<Sidebar.MenuButton
								icon={item.icon}
								tooltip={item.label}
								className={SIDEBAR_ITEM_TEXT_CLASS}
							>
								{content}
							</Sidebar.MenuButton>
						}
					/>
					<Sidebar.CollapsibleContent>
						<Sidebar.MenuSub className={SUBMENU_CLASS}>
							{item.children.map((child) => {
								const childActive = isNavigationChildActive(item, child, {
									pathname,
								});
								return child.implemented ? (
									<Sidebar.MenuSubItem key={child.id}>
										<Sidebar.MenuSubButton
											href={child.href}
											active={childActive}
											aria-current={childActive ? "page" : undefined}
											className={SIDEBAR_ITEM_TEXT_CLASS}
										>
											{child.label}
										</Sidebar.MenuSubButton>
									</Sidebar.MenuSubItem>
								) : (
									<Sidebar.MenuSubItem key={child.id}>
										<Sidebar.MenuSubButton
											disabled
											title="Coming soon"
											className={`${SIDEBAR_ITEM_TEXT_CLASS} cursor-not-allowed opacity-55`}
										>
											{child.label}
										</Sidebar.MenuSubButton>
									</Sidebar.MenuSubItem>
								);
							})}
						</Sidebar.MenuSub>
					</Sidebar.CollapsibleContent>
				</Sidebar.Collapsible>
			</Sidebar.MenuItem>
		);
	}

	if (!item.implemented) {
		return (
			<Sidebar.MenuItem>
				<Sidebar.MenuButton
					icon={item.icon}
					disabled
					tooltip={`${item.label} — coming soon`}
					aria-label={`${item.label} (coming soon)`}
					className={`${SIDEBAR_ITEM_TEXT_CLASS} cursor-not-allowed opacity-55`}
				>
					{content}
				</Sidebar.MenuButton>
			</Sidebar.MenuItem>
		);
	}

	const isActive = isNavigationItemActive(item, { pathname });

	return (
		<Sidebar.MenuItem>
			<Sidebar.MenuButton
				href={item.href}
				icon={item.icon}
				active={isActive}
				tooltip={item.label}
				aria-current={isActive ? "page" : undefined}
				className={SIDEBAR_ITEM_TEXT_CLASS}
			>
				{content}
			</Sidebar.MenuButton>
		</Sidebar.MenuItem>
	);
}

/**
 * Shell of the personal account panel: the account navigation on the left,
 * the account page on the right.
 *
 * Built on the official `@account/react` Sidebar. It needs only the signed-in
 * user; no organization, licence, permission or infrastructure context.
 */
export function PanelShell({
	title,
	user,
	children,
	fullWidthContent = false,
}: {
	title: string;
	user: AccountUser;
	children: React.ReactNode;
	fullWidthContent?: boolean;
}) {
	const router = useRouter();
	const [query, setQuery] = useState("");
	const searchRef = useRef<HTMLInputElement>(null);
	const pathname = router.asPath.split(/[?#]/)[0] ?? router.asPath;

	const navigation = useMemo(() => createNavigation(), []);
	const [recentPages, addRecentPage] = useRecentPages(user.email);

	const currentRecentPage = resolveRecentNavigationPage(navigation, pathname);
	useEffect(() => {
		if (currentRecentPage) addRecentPage(currentRecentPage);
	}, [
		addRecentPage,
		currentRecentPage?.item,
		currentRecentPage?.path,
		currentRecentPage?.section,
	]);

	const sections = useMemo(() => {
		const needle = query.trim().toLowerCase();
		if (!needle) return navigation.sections;
		return navigation.sections
			.map((section) => ({
				...section,
				items: section.items
					.map((item) => {
						if (item.label.toLowerCase().includes(needle)) return item;
						const children = item.children?.filter((child) =>
							child.label.toLowerCase().includes(needle),
						);
						return children && children.length > 0
							? { ...item, children }
							: null;
					})
					.filter((item): item is PanelNavigationItem => item !== null),
			}))
			.filter((section) => section.items.length > 0);
	}, [navigation.sections, query]);

	// Ctrl/⌘ K focuses the quick search.
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k")
				return;
			event.preventDefault();
			searchRef.current?.focus();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, []);

	const signOut = async () => {
		try {
			await authClient.signOut();
		} finally {
			clearRecentPages(user.email);
			window.location.assign("/login");
		}
	};

	return (
		<LinkProvider component={PanelLink}>
			<Sidebar.Provider
				defaultOpen
				collapsible="icon"
				className="h-svh overflow-hidden"
			>
				<Sidebar
					aria-label={`Navigation for ${title}`}
					className="sticky top-0 h-svh! self-start"
				>
					<Sidebar.Header className="h-[58px] shrink-0 justify-center border-b border-aether-line group-data-[state=collapsed]/sidebar:justify-center group-data-[state=collapsed]/sidebar:px-0">
						<DropdownMenu>
							<DropdownMenu.Trigger>
								<Button
									variant="ghost"
									aria-label={`Account menu (${user.name})`}
									className="min-h-9 w-full min-w-0 justify-start gap-2 px-1.5 py-1.5 text-sm font-normal group-data-[state=collapsed]/sidebar:justify-center group-data-[state=collapsed]/sidebar:px-0"
								>
									{user.image ? (
										// eslint-disable-next-line @next/next/no-img-element
										<img
											src={user.image}
											alt=""
											className="size-6 shrink-0 rounded-full object-cover"
										/>
									) : (
										<span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-aether-tint text-[10px] font-medium">
											{initials(user.name, user.email)}
										</span>
									)}
									<span
										title={user.name}
										className="min-w-0 flex-1 overflow-hidden text-left text-sm leading-tight font-normal whitespace-nowrap group-data-[state=collapsed]/sidebar:hidden"
									>
										{user.name}
									</span>
									<CaretUpDownIcon
										aria-hidden
										className="size-3.5 shrink-0 text-aether-subtle group-data-[state=collapsed]/sidebar:hidden"
									/>
								</Button>
							</DropdownMenu.Trigger>
							<DropdownMenu.Content
								align="start"
								sideOffset={6}
								className="w-64 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
							>
								<DropdownMenu.Group>
									<DropdownMenu.Label className="text-[11px] font-semibold tracking-wider text-aether-subtle uppercase">
										Personal account
									</DropdownMenu.Label>
									<DropdownMenu.Item disabled>
										<span className="min-w-0 flex-1 truncate">
											{user.email}
										</span>
									</DropdownMenu.Item>
								</DropdownMenu.Group>
								<DropdownMenu.Separator />
								<DropdownMenu.Item
									onClick={() => void router.push(accountPath("home"))}
								>
									Account home
								</DropdownMenu.Item>
								<DropdownMenu.Item
									onClick={() =>
										void router.push(accountPath("profile/personal-information"))
									}
								>
									Personal information
								</DropdownMenu.Item>
								<DropdownMenu.Item
									onClick={() => void router.push(accountPath("settings/general"))}
								>
									Settings
								</DropdownMenu.Item>
								<DropdownMenu.Separator />
								<DropdownMenu.Item variant="danger" onClick={signOut}>
									<SignOutIcon aria-hidden className="size-4" />
									Sign out
								</DropdownMenu.Item>
							</DropdownMenu.Content>
						</DropdownMenu>
					</Sidebar.Header>

					<Sidebar.Content>
						<div className="px-1 pb-2">
							<div className="flex items-center gap-2 rounded-lg border border-aether-line bg-aether-base px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-aether-brand focus-within:ring-inset">
								<MagnifyingGlassIcon
									aria-hidden
									className="size-3.5 shrink-0 text-aether-subtle"
								/>
								<input
									ref={searchRef}
									type="search"
									value={query}
									onChange={(event) => setQuery(event.target.value)}
									placeholder="Quick Search"
									aria-label="Search Navigation"
									className="min-w-0 flex-1 bg-transparent text-sm text-aether-default outline-none placeholder:text-aether-subtle"
								/>
								<kbd className="shrink-0 rounded border border-aether-line px-1 text-xs text-[#71717A] group-data-[state=collapsed]/sidebar:hidden">
									Ctrl K
								</kbd>
							</div>
						</div>

						{sections.map((section) => (
							<Sidebar.Group key={section.id}>
								{section.label && (
									<Sidebar.GroupLabel className={SIDEBAR_SECTION_TEXT_CLASS}>
										{section.label}
									</Sidebar.GroupLabel>
								)}
								<Sidebar.Menu>
									{section.items.map((item) => (
										<NavigationRow
											key={item.id}
											item={item}
											pathname={pathname}
										/>
									))}
								</Sidebar.Menu>
							</Sidebar.Group>
						))}

						{recentPages.length > 0 && !query.trim() && (
							<Sidebar.Group className="mt-3 border-t border-aether-line pt-2">
								<Sidebar.GroupLabel className={SIDEBAR_SECTION_TEXT_CLASS}>
									Recent
								</Sidebar.GroupLabel>
								<Sidebar.Menu>
									{recentPages.map((page) => (
										<Sidebar.MenuItem key={page.path}>
											<Sidebar.MenuButton
												href={accountPath(page.path)}
												tooltip={page.item}
												className={SIDEBAR_ITEM_TEXT_CLASS}
											>
												<span className="min-w-0 flex-1 truncate">
													{page.item}
												</span>
											</Sidebar.MenuButton>
										</Sidebar.MenuItem>
									))}
								</Sidebar.Menu>
							</Sidebar.Group>
						)}

						{query.trim() && sections.length === 0 && (
							<p className="px-3 py-4 text-xs text-aether-subtle">
								No navigation items match "{query.trim()}".
							</p>
						)}
					</Sidebar.Content>

					<Sidebar.Footer
						style={{ height: "auto" }}
						className="mt-auto flex-col items-stretch gap-0 p-0!"
					>
						<div className="flex h-12 items-center border-t border-aether-line px-[11px] group-not-data-[state=collapsed]/sidebar:px-3.5">
							<Sidebar.Trigger />
						</div>
					</Sidebar.Footer>
				</Sidebar>

				<main
					className={cn(
						"flex h-svh min-w-0 flex-1 flex-col overflow-hidden",
						"bg-aether-base text-aether-default",
					)}
				>
					<PanelHeader user={user} />

					<div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
						<div
							className={cn(
								"mx-auto w-full flex-1",
								fullWidthContent
									? "max-w-none p-0"
									: "max-w-6xl px-4 py-8 sm:px-8",
							)}
						>
							{children}
						</div>
						<PanelFooter />
					</div>
				</main>
			</Sidebar.Provider>
		</LinkProvider>
	);
}
