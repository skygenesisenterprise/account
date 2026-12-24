"use client";

import { CaretRightIcon } from "@phosphor-icons/react";
import { LinkProvider, Sidebar } from "@account/react";
import NextLink from "next/link";
import { useRouter } from "next/router";
import { forwardRef, useEffect, useMemo, useState } from "react";
import type { AccountUser } from "@/lib/account-page";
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
import { useRecentPages } from "./recent-pages";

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
	"text-[13px] font-medium text-aether-default group-data-[active=true]/menu-button:font-semibold group-data-[active=true]/menu-button:text-aether-strong data-[active=true]:font-semibold data-[active=true]:text-aether-strong";
const SIDEBAR_SECTION_TEXT_CLASS =
	"[&>div>div]:text-xs [&>div>div]:font-medium [&>div>div]:text-aether-subtle";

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


	return (
		<LinkProvider component={PanelLink}>
			<div className="flex h-svh flex-col overflow-hidden">
				<div className="relative z-30 shrink-0">
					<PanelHeader user={user} />
				</div>
				<Sidebar.Provider
					defaultOpen
					collapsible="icon"
					className="min-h-0! flex-1 overflow-hidden"
					style={{ "--sidebar-bg": "transparent" } as React.CSSProperties}
				>
					<Sidebar
						aria-label={`Navigation for ${title}`}
						className="h-full! self-stretch border-0!"
					>
					<Sidebar.Content>
						{navigation.sections.map((section) => (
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

						{recentPages.length > 0 && (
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
					</Sidebar.Content>

				</Sidebar>

				<main
					className={cn(
						"flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden",
						"bg-aether-base text-aether-default",
					)}
				>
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
			</div>
		</LinkProvider>
	);
}
