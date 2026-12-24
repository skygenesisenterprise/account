import {
	AppWindowIcon,
	ArrowRightIcon,
	BuildingsIcon,
	ClockCounterClockwiseIcon,
	CreditCardIcon,
	DatabaseIcon,
	DevicesIcon,
	EnvelopeSimpleIcon,
	IdentificationCardIcon,
	KeyIcon,
	LifebuoyIcon,
	LockKeyIcon,
	PencilSimpleIcon,
	PlugsConnectedIcon,
	ReceiptIcon,
	GearIcon,
	ShieldCheckIcon,
	ShieldWarningIcon,
	SquaresFourIcon,
	UserIcon,
	UsersThreeIcon,
	BellIcon,
	type Icon,
} from "@phosphor-icons/react";
import { Badge, Link } from "@account/react";
import type { GetServerSidePropsContext, GetServerSidePropsResult } from "next";
import * as React from "react";
import { AccountPage } from "@/components/panel/account-page";
import { MeetAvatar } from "@/components/panel/meet-avatar";
import { SUPPORT_URL } from "@/components/panel/panel-header";
import { getAccountPageProps, type AccountUser } from "@/lib/account-page";

interface HomeProps {
	user: AccountUser;
}

/* Neutral account surface: thin border, small radius, subtle elevation. */
const CARD_CLASS =
	"rounded-md border border-aether-line bg-aether-base shadow-[0_1px_2px_rgba(0,0,0,0.04)]";
const CARD_INTERACTIVE_CLASS =
	"outline-none transition-[border-color,box-shadow] duration-150 hover:border-aether-brand/40 hover:shadow-[0_2px_8px_rgba(0,0,0,0.08)] focus-visible:ring-2 focus-visible:ring-aether-brand focus-visible:ring-offset-2 focus-visible:ring-offset-aether-base";
const SECTION_TITLE_CLASS =
	"text-[18px] leading-6 font-semibold text-aether-default";
const SECTION_GAP_CLASS = "space-y-3.5";

/* -------------------------------------------------------------------------- */
/* Welcome                                                                    */
/* -------------------------------------------------------------------------- */

function WelcomeSection({ user }: { user: AccountUser }) {
	const greetingName = user.firstName || user.name || user.email;
	return (
		<header>
			<h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.01em] text-aether-default">
				Welcome back, {greetingName}
			</h1>
		</header>
	);
}

/* -------------------------------------------------------------------------- */
/* Personal identity                                                          */
/* -------------------------------------------------------------------------- */

function ProfileSummary({ user }: { user: AccountUser }) {
	return (
		<section aria-label="Personal identity">
			<div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
				<div className="relative w-fit shrink-0">
					<MeetAvatar
						name={user.name}
						image={user.image}
						size="lg"
						className="w-fit [&>span:first-child]:size-[86px] [&>span:first-child]:text-2xl"
					/>
					<Link
						href="/account/profile/personal-information"
						aria-label="Edit profile picture"
						title="Edit profile picture"
						className="absolute -right-0.5 -bottom-0.5 flex size-7 items-center justify-center rounded-full border border-aether-line bg-aether-base text-aether-default shadow-sm outline-none transition-colors hover:bg-aether-tint focus-visible:ring-2 focus-visible:ring-aether-brand"
					>
						<PencilSimpleIcon aria-hidden="true" className="size-3.5" />
					</Link>
				</div>

				<div className="min-w-0 flex-1 pt-0.5">
					<p className="truncate text-[15px] leading-6 font-semibold text-aether-default">
						{user.name}
					</p>
					<p className="truncate text-[13px] leading-5 text-aether-subtle">
						Personal account
					</p>
					<p className="truncate text-[13px] leading-5 text-aether-default">
						{user.email}
					</p>
					<div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
						{user.emailVerified ? (
							<Badge variant="success">Email verified</Badge>
						) : (
							<Badge variant="warning">Email not verified</Badge>
						)}
						<Link
							href="/account/profile/personal-information"
							className="inline-flex items-center gap-1 rounded text-[13px] leading-5 font-medium text-aether-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-aether-brand"
						>
							Manage your personal information
						</Link>
					</div>
				</div>
			</div>
		</section>
	);
}

/* -------------------------------------------------------------------------- */
/* Follow up (compact contextual cards)                                       */
/* -------------------------------------------------------------------------- */

interface FollowUpCard {
	id: string;
	title: string;
	href: string;
	icon: Icon;
	statusLabel: string;
	actionRequired: boolean;
}

function FollowUpItem({ card }: { card: FollowUpCard }) {
	return (
		<li>
			<Link
				href={card.href}
				className={`${CARD_CLASS} ${CARD_INTERACTIVE_CLASS} flex h-full min-h-[88px] flex-col justify-center gap-2 p-3.5`}
			>
				<div className="flex items-start gap-2.5">
					<span
						className={`flex size-7 shrink-0 items-center justify-center rounded-full ${
							card.actionRequired
								? "bg-aether-warning-tint text-aether-warning"
								: "bg-aether-brand-subtle text-aether-brand"
						}`}
					>
						<card.icon aria-hidden="true" className="size-3.5" />
					</span>
					<span className="min-w-0 flex-1 text-[14px] leading-5 font-semibold text-aether-default">
						{card.title}
					</span>
				</div>
				<div className="pl-[38px]">
					<Badge variant={card.actionRequired ? "warning" : "success"}>
						{card.statusLabel}
					</Badge>
				</div>
			</Link>
		</li>
	);
}

function buildFollowUpCards(user: AccountUser): FollowUpCard[] {
	const cards: FollowUpCard[] = [];

	if (user.emailVerified) {
		cards.push({
			id: "email",
			title: "Email address verification",
			href: "/account/profile/contact-information",
			icon: EnvelopeSimpleIcon,
			statusLabel: "Verified",
			actionRequired: false,
		});
	} else {
		cards.push({
			id: "email",
			title: "Verify your email address",
			href: "/account/profile/contact-information",
			icon: EnvelopeSimpleIcon,
			statusLabel: "Action required",
			actionRequired: true,
		});
	}

	if (user.twoFactorEnabled) {
		cards.push({
			id: "mfa",
			title: "Two-step verification",
			href: "/account/security/mfa",
			icon: ShieldCheckIcon,
			statusLabel: "Enabled",
			actionRequired: false,
		});
	} else {
		cards.push({
			id: "mfa",
			title: "Secure your account",
			href: "/account/security/mfa",
			icon: ShieldWarningIcon,
			statusLabel: "Action required",
			actionRequired: true,
		});
	}

	if (!user.firstName.trim() || !user.lastName.trim()) {
		cards.push({
			id: "profile",
			title: "Complete your profile",
			href: "/account/profile/personal-information",
			icon: UserIcon,
			statusLabel: "Action required",
			actionRequired: true,
		});
	}

	return cards.slice(0, 3);
}

function FollowUpSection({ user }: { user: AccountUser }) {
	const cards = buildFollowUpCards(user);
	if (cards.length === 0) return null;
	return (
		<section aria-labelledby="follow-up-heading" className={SECTION_GAP_CLASS}>
			<h2 id="follow-up-heading" className={SECTION_TITLE_CLASS}>
				Follow up
			</h2>
			<ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
				{cards.map((card) => (
					<FollowUpItem key={card.id} card={card} />
				))}
			</ul>
		</section>
	);
}

/* -------------------------------------------------------------------------- */
/* Management cards (illustrated, 3-column grid, equal dimensions)            */
/* -------------------------------------------------------------------------- */

function CardIllustration({
	icon: PrimaryIcon,
	accentIcon: AccentIcon,
}: {
	icon: Icon;
	accentIcon?: Icon;
}) {
	return (
		<div
			aria-hidden="true"
			className="relative flex h-[128px] items-center justify-center"
		>
			<div className="relative flex size-24 items-center justify-center rounded-[28px] bg-aether-brand-subtle">
				<PrimaryIcon className="size-11 text-aether-brand" weight="duotone" />
				<span className="absolute -top-1.5 -right-1.5 size-3 rounded-full bg-aether-brand" />
				<span className="absolute -bottom-1 -left-1.5 size-2.5 rounded-full bg-aether-brand opacity-40" />
			</div>
			{AccentIcon && (
				<span className="absolute top-1/2 left-1/2 flex size-8 translate-x-[24px] translate-y-[18px] items-center justify-center rounded-full border border-aether-line bg-aether-base text-aether-brand shadow-sm">
					<AccentIcon className="size-4" />
				</span>
			)}
		</div>
	);
}

interface ManagementCardProps {
	title: string;
	description: string;
	icon: Icon;
	accentIcon?: Icon;
	href?: string;
	unavailable?: boolean;
}

function ManagementCard({
	title,
	description,
	icon,
	accentIcon,
	href,
	unavailable = false,
}: ManagementCardProps) {
	const body = (
		<>
			<CardIllustration icon={icon} accentIcon={accentIcon} />
			<div className="flex flex-1 flex-col gap-1.5 p-4 pt-2">
				<h3 className="text-[15px] leading-5 font-semibold text-aether-default">
					{title}
				</h3>
				<p className="text-[13px] leading-5 text-aether-subtle">{description}</p>
				{unavailable && (
					<div className="mt-1">
						<Badge variant="secondary">Coming soon</Badge>
					</div>
				)}
			</div>
		</>
	);

	const cardClass = `${CARD_CLASS} flex h-full min-h-[276px] flex-col overflow-hidden`;

	if (unavailable || !href) {
		return (
			<div aria-disabled="true" className={`${cardClass} opacity-80`}>
				{body}
			</div>
		);
	}

	return (
		<Link href={href} className={`${cardClass} ${CARD_INTERACTIVE_CLASS} group`}>
			{body}
		</Link>
	);
}

interface ManagementItem extends ManagementCardProps {
	id: string;
}

function ManagementSection({
	id,
	title,
	items,
	columns = 3,
}: {
	id: string;
	title: string;
	items: ManagementItem[];
	columns?: 2 | 3;
}) {
	return (
		<section aria-labelledby={`${id}-heading`} className={SECTION_GAP_CLASS}>
			<h2 id={`${id}-heading`} className={SECTION_TITLE_CLASS}>
				{title}
			</h2>
			<ul
				className={`grid grid-cols-1 gap-3.5 sm:grid-cols-2 ${
					columns === 3 ? "lg:grid-cols-3" : ""
				}`}
			>
				{items.map((item) => (
					<li key={item.id}>
						<ManagementCard {...item} />
					</li>
				))}
			</ul>
		</section>
	);
}

/* -------------------------------------------------------------------------- */
/* Additional account resources                                               */
/* -------------------------------------------------------------------------- */

interface ResourceLink {
	id: string;
	label: string;
	href: string;
	icon: Icon;
	external?: boolean;
}

const RESOURCE_LINKS: ResourceLink[] = [
	{
		id: "activity",
		label: "Recent activity",
		href: "/account/activity/sign-ins",
		icon: ClockCounterClockwiseIcon,
	},
	{
		id: "notifications",
		label: "Notifications",
		href: "/account/notifications",
		icon: BellIcon,
	},
	{
		id: "settings",
		label: "Settings",
		href: "/account/settings/general",
		icon: GearIcon,
	},
];

function ResourcesSection() {
	return (
		<section aria-labelledby="resources-heading" className={SECTION_GAP_CLASS}>
			<h2 id="resources-heading" className={SECTION_TITLE_CLASS}>
				Additional account resources
			</h2>
			<ul className="flex flex-wrap gap-2">
				{RESOURCE_LINKS.map((link) => (
					<li key={link.id}>
						<Link
							href={link.href}
							className="inline-flex items-center gap-2 rounded-md border border-aether-line bg-aether-base px-3 py-2 text-[13px] font-medium text-aether-default outline-none transition-colors hover:border-aether-brand/40 hover:bg-aether-tint focus-visible:ring-2 focus-visible:ring-aether-brand"
						>
							<link.icon
								aria-hidden="true"
								className="size-4 text-aether-subtle"
							/>
							{link.label}
						</Link>
					</li>
				))}
				<li>
					<Link
						href={SUPPORT_URL}
						target="_blank"
						rel="noreferrer"
						className="inline-flex items-center gap-2 rounded-md border border-aether-line bg-aether-base px-3 py-2 text-[13px] font-medium text-aether-default outline-none transition-colors hover:border-aether-brand/40 hover:bg-aether-tint focus-visible:ring-2 focus-visible:ring-aether-brand"
					>
						<LifebuoyIcon
							aria-hidden="true"
							className="size-4 text-aether-subtle"
						/>
						Help &amp; support
						<ArrowRightIcon
							aria-hidden="true"
							className="size-3 text-aether-subtle"
						/>
					</Link>
				</li>
			</ul>
		</section>
	);
}

/* -------------------------------------------------------------------------- */
/* Page                                                                       */
/* -------------------------------------------------------------------------- */

const SECURITY_ITEMS: ManagementItem[] = [
	{
		id: "devices",
		title: "View your devices",
		description:
			"Keep control of your devices and active sessions, and get help if you lose access.",
		href: "/account/devices/sessions",
		icon: DevicesIcon,
		accentIcon: SquaresFourIcon,
	},
	{
		id: "sign-in",
		title: "Change how you sign in",
		description:
			"Update your password, configure passwordless sign-in methods, or manage multi-factor authentication.",
		href: "/account/security/password",
		icon: ShieldCheckIcon,
		accentIcon: KeyIcon,
	},
];

const DISCOVER_ITEMS: ManagementItem[] = [
	{
		id: "personal-information",
		title: "Personal information",
		description:
			"Manage your identity, contact details, and personal information.",
		href: "/account/profile/personal-information",
		icon: IdentificationCardIcon,
		accentIcon: UserIcon,
	},
	{
		id: "privacy",
		title: "Data and privacy",
		description:
			"Review your personal data, consent settings, and privacy preferences.",
		href: "/account/privacy/personal-data",
		icon: LockKeyIcon,
		accentIcon: DatabaseIcon,
	},
	{
		id: "organizations",
		title: "Organizations",
		description:
			"Review the organizations associated with your account and manage your memberships.",
		href: "/account/organizations",
		icon: BuildingsIcon,
		accentIcon: UsersThreeIcon,
	},
];

const SERVICE_ITEMS: ManagementItem[] = [
	{
		id: "applications",
		title: "Your applications",
		description:
			"Discover and access the applications associated with your account.",
		icon: AppWindowIcon,
		accentIcon: SquaresFourIcon,
		unavailable: true,
	},
	{
		id: "connected-accounts",
		title: "Connected accounts",
		description:
			"Review linked accounts and authorized applications.",
		href: "/account/connections/linked-accounts",
		icon: PlugsConnectedIcon,
		accentIcon: UserIcon,
	},
	{
		id: "subscriptions",
		title: "Subscriptions",
		description:
			"Manage your subscriptions, licenses, and billing information.",
		href: "/account/subscriptions/licenses",
		icon: CreditCardIcon,
		accentIcon: ReceiptIcon,
	},
];

export default function AccountHomePage({ user }: HomeProps) {
	return (
		<AccountPage title="Home" user={user} hideHeader>
			<div className="mx-auto w-full max-w-[860px] space-y-12 pb-4">
				<div className="space-y-11">
					<WelcomeSection user={user} />
					<ProfileSummary user={user} />
				</div>
				<FollowUpSection user={user} />
				<ManagementSection
					id="security"
					title="Manage access and security"
					items={SECURITY_ITEMS}
					columns={2}
				/>
				<ManagementSection
					id="discover"
					title="Discover more information"
					items={DISCOVER_ITEMS}
				/>
				<ManagementSection
					id="services"
					title="Manage your services"
					items={SERVICE_ITEMS}
				/>
				<ResourcesSection />
			</div>
		</AccountPage>
	);
}

export async function getServerSideProps(
	context: GetServerSidePropsContext,
): Promise<GetServerSidePropsResult<HomeProps>> {
	return getAccountPageProps(context);
}
