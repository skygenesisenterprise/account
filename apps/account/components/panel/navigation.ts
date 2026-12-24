import {
	AddressBookIcon,
	AppWindowIcon,
	BellIcon,
	BuildingsIcon,
	ClockCounterClockwiseIcon,
	CreditCardIcon,
	DatabaseIcon,
	DeviceMobileIcon,
	DevicesIcon,
	GearIcon,
	GlobeIcon,
	HouseIcon,
	IdentificationCardIcon,
	KeyIcon,
	LinkIcon,
	LockKeyIcon,
	PaletteIcon,
	PlugsConnectedIcon,
	ReceiptIcon,
	ShieldCheckIcon,
	TranslateIcon,
	UserIcon,
	type Icon,
} from "@phosphor-icons/react";

/**
 * Navigation model of the personal account panel.
 *
 * Every destination lives under `/account/*` and is scoped to the signed-in
 * user only. No organization, workspace, licence or permission is needed to
 * build the tree.
 */

export type PanelNavigationChild = {
	id: string;
	label: string;
	group?: string;
	description?: string;
	/** Absolute, account-scoped href. */
	href: string;
	/** Whether this route is exposed as an active navigation link. */
	implemented: boolean;
};

export type RecentNavigationPage = {
	path: string;
	section: string;
	item: string;
};

export type PanelNavigationItem = {
	id: string;
	label: string;
	/** Absolute, account-scoped href. */
	href: string;
	icon: Icon;
	/** Whether this route is exposed as an active navigation link. */
	implemented: boolean;
	/** Whether the destination exposes a contextual sub-navigation. */
	expandable: boolean;
	badge?: string;
	/** Entries of the destination's own sub-menu, rendered when expanded. */
	children?: PanelNavigationChild[];
};

export type PanelNavigationSection = {
	id: string;
	label?: string;
	items: PanelNavigationItem[];
};

export type PanelNavigation = {
	sections: PanelNavigationSection[];
	/** Persistent entries rendered in the sidebar footer. */
	footer: PanelNavigationItem[];
};

/**
 * Builds an absolute path inside the personal account. Every destination goes
 * through this helper so navigation never points outside `/account`.
 */
export function accountPath(path: string): string {
	const segments = path
		.split("/")
		.filter(Boolean)
		.map((segment) => encodeURIComponent(segment));
	return ["/account", ...segments].join("/");
}

type ChildDefinition = {
	id: string;
	label: string;
	path: string;
	implemented?: boolean;
};

type DestinationDefinition = {
	id: string;
	label: string;
	path: string;
	icon: Icon;
	implemented?: boolean;
	expandable?: boolean;
	children?: readonly ChildDefinition[];
};

function resolveChildren(
	prefix: string,
	children: readonly ChildDefinition[] | undefined,
): PanelNavigationChild[] | undefined {
	if (!children) return undefined;
	return children.map((child) => ({
		id: `${prefix}.${child.id}`,
		label: child.label,
		href: accountPath(child.path),
		implemented: child.implemented !== false,
	}));
}

function toItem(destination: DestinationDefinition): PanelNavigationItem {
	const children = resolveChildren(destination.id, destination.children);
	return {
		id: destination.id,
		label: destination.label,
		href: accountPath(destination.path),
		icon: destination.icon,
		implemented: destination.implemented !== false,
		expandable: destination.expandable ?? Boolean(children?.length),
		children,
	};
}

const DESTINATIONS = {
	home: {
		id: "home",
		label: "Overview",
		path: "home",
		icon: HouseIcon,
	},
	activity: {
		id: "activity",
		label: "Activity",
		path: "activity/sign-ins",
		icon: ClockCounterClockwiseIcon,
		children: [
			{ id: "sign-ins", label: "Sign-in activity", path: "activity/sign-ins" },
			{ id: "changes", label: "Account changes", path: "activity/changes" },
		],
	},
	personalInformation: {
		id: "personalInformation",
		label: "Personal information",
		path: "profile/personal-information",
		icon: UserIcon,
		children: [
			{
				id: "personal-details",
				label: "Personal details",
				path: "profile/personal-information",
			},
			{
				id: "contact-information",
				label: "Contact information",
				path: "profile/contact-information",
			},
			{ id: "addresses", label: "Addresses", path: "profile/addresses" },
		],
	},
	security: {
		id: "security",
		label: "Security",
		path: "security/password",
		icon: ShieldCheckIcon,
		children: [
			{ id: "password", label: "Password", path: "security/password" },
			{ id: "passkeys", label: "Passkeys", path: "security/passkeys" },
			{ id: "mfa", label: "Multi-factor authentication", path: "security/mfa" },
			{ id: "recovery", label: "Recovery methods", path: "security/recovery" },
		],
	},
	privacy: {
		id: "privacy",
		label: "Data & privacy",
		path: "privacy/personal-data",
		icon: DatabaseIcon,
		children: [
			{
				id: "personal-data",
				label: "Personal data",
				path: "privacy/personal-data",
			},
			{ id: "consents", label: "Consents", path: "privacy/consents" },
			{ id: "export", label: "Export your data", path: "privacy/export" },
			{ id: "deletion", label: "Delete your account", path: "privacy/deletion" },
		],
	},
	devices: {
		id: "devices",
		label: "Devices",
		path: "devices/sessions",
		icon: DevicesIcon,
		children: [
			{
				id: "sessions",
				label: "Active sessions",
				path: "devices/sessions",
			},
			{
				id: "trusted-devices",
				label: "Trusted devices",
				path: "devices/trusted-devices",
			},
		],
	},
	applications: {
		id: "applications",
		label: "Applications",
		path: "applications",
		icon: AppWindowIcon,
		implemented: false,
		expandable: false,
	},
	organizations: {
		id: "organizations",
		label: "Organizations",
		path: "organizations",
		icon: BuildingsIcon,
		children: [
			{
				id: "my-organizations",
				label: "My organizations",
				path: "organizations",
			},
			{
				id: "invitations",
				label: "Invitations",
				path: "organizations/invitations",
			},
		],
	},
	connections: {
		id: "connections",
		label: "Connections",
		path: "connections/authorized-apps",
		icon: PlugsConnectedIcon,
		children: [
			{
				id: "authorized-apps",
				label: "Authorized applications",
				path: "connections/authorized-apps",
			},
			{
				id: "linked-accounts",
				label: "Linked accounts",
				path: "connections/linked-accounts",
			},
		],
	},
	subscriptions: {
		id: "subscriptions",
		label: "Subscriptions",
		path: "subscriptions/licenses",
		icon: CreditCardIcon,
		children: [
			{
				id: "licenses",
				label: "Licenses",
				path: "subscriptions/licenses",
			},
			{
				id: "payment-methods",
				label: "Payment methods",
				path: "subscriptions/payment-methods",
			},
			{
				id: "billing-history",
				label: "Billing history",
				path: "subscriptions/billing-history",
			},
		],
	},
	notifications: {
		id: "notifications",
		label: "Notifications",
		path: "notifications",
		icon: BellIcon,
	},
	settings: {
		id: "settings",
		label: "Settings",
		path: "settings/general",
		icon: GearIcon,
		children: [
			{ id: "general", label: "General", path: "settings/general" },
			{ id: "appearance", label: "Appearance", path: "settings/appearance" },
			{
				id: "language",
				label: "Language & region",
				path: "settings/language",
			},
			{
				id: "accessibility",
				label: "Accessibility",
				path: "settings/accessibility",
			},
		],
	},
} satisfies Record<string, DestinationDefinition>;

const NAVIGATION_SECTIONS: readonly {
	id: string;
	label?: string;
	items: readonly DestinationDefinition[];
}[] = [
	{
		id: "main",
		items: [DESTINATIONS.home, DESTINATIONS.activity],
	},
	{
		id: "personal",
		label: "Personal account",
		items: [
			DESTINATIONS.personalInformation,
			DESTINATIONS.security,
			DESTINATIONS.privacy,
			DESTINATIONS.devices,
		],
	},
	{
		id: "services",
		label: "Services & access",
		items: [
			DESTINATIONS.applications,
			DESTINATIONS.organizations,
			DESTINATIONS.connections,
			DESTINATIONS.subscriptions,
		],
	},
	{
		id: "preferences",
		items: [DESTINATIONS.notifications, DESTINATIONS.settings],
	},
];

export function createNavigation(): PanelNavigation {
	const sections: PanelNavigationSection[] = NAVIGATION_SECTIONS.map(
		(section) => ({
			id: section.id,
			label: section.label,
			items: section.items.map(toItem),
		}),
	);
	return { sections, footer: [] };
}

function normalizePath(pathname: string): string {
	return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
}

/**
 * Whether an absolute href is the current location or one of its descendants.
 */
export function isNavigationHrefActive(
	href: string,
	location: { pathname: string },
): boolean {
	const pathname = normalizePath(location.pathname);
	const target = normalizePath(href);
	return pathname === target || pathname.startsWith(`${target}/`);
}

export function isNavigationItemActive(
	item: PanelNavigationItem,
	location: { pathname: string },
): boolean {
	if (item.children?.length) {
		return isNavigationHrefActive(item.href, location) ||
			item.children.some(
				(child) => child.implemented && isNavigationHrefActive(child.href, location),
			);
	}
	return isNavigationHrefActive(item.href, location);
}

export function isNavigationChildActive(
	parent: PanelNavigationItem,
	child: PanelNavigationChild,
	location: { pathname: string },
): boolean {
	if (!child.implemented) return false;
	// Prefer the exact path so a parent landing page does not activate two
	// entries that share it.
	const pathname = normalizePath(location.pathname);
	if (pathname === normalizePath(child.href)) return true;
	void parent;
	return false;
}

export function findActiveNavigation(
	navigation: PanelNavigation,
	location: { pathname: string },
):
	| {
			section: PanelNavigationSection;
			item: PanelNavigationItem;
	  }
	| undefined {
	for (const section of navigation.sections) {
		const item = section.items.find((candidate) =>
			isNavigationItemActive(candidate, location),
		);
		if (item) return { section, item };
	}
	return undefined;
}

export function resolveRecentNavigationPage(
	navigation: PanelNavigation,
	pathname: string,
): RecentNavigationPage | undefined {
	const currentPath = normalizePath(pathname.split(/[?#]/)[0] ?? pathname);
	if (!currentPath.startsWith("/account/")) return undefined;

	for (const section of navigation.sections) {
		for (const item of section.items) {
			for (const child of item.children ?? []) {
				if (!child.implemented) continue;
				if (normalizePath(child.href) === currentPath) {
					return {
						path: child.href.slice("/account/".length),
						section: item.label,
						item: child.label,
					};
				}
			}
			if (item.implemented && normalizePath(item.href) === currentPath) {
				return {
					path: item.href.slice("/account/".length),
					section: section.label ?? "Overview",
					item: item.label,
				};
			}
		}
	}
	return undefined;
}

/** Icons re-exported for pages that want the same account navigation glyphs. */
export const ACCOUNT_NAVIGATION_ICONS = {
	address: AddressBookIcon,
	device: DeviceMobileIcon,
	identity: IdentificationCardIcon,
	key: KeyIcon,
	link: LinkIcon,
	lock: LockKeyIcon,
	palette: PaletteIcon,
	receipt: ReceiptIcon,
	shield: ShieldCheckIcon,
	translate: TranslateIcon,
	globe: GlobeIcon,
	monitor: UserIcon,
} as const;
