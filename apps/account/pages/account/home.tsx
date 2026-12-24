import {
	AppWindowIcon,
	ArrowRightIcon,
	ClockCounterClockwiseIcon,
	DevicesIcon,
	KeyIcon,
	PackageIcon,
	PencilSimpleIcon,
	ShieldCheckIcon,
	UsersThreeIcon,
	type Icon,
} from "@phosphor-icons/react";
import { Badge, Link } from "@account/react";
import type { GetServerSidePropsContext, GetServerSidePropsResult } from "next";
import * as React from "react";
import { AccountPage } from "@/components/panel/account-page";
import { MeetAvatar } from "@/components/panel/meet-avatar";
import { getAccountPageProps, type AccountUser } from "@/lib/account-page";

interface HomeProps {
	user: AccountUser;
}

/* Microsoft My Account card surface: white, 8 px radius, thin border, soft shadow. */
const CARD_CLASS =
	"rounded-lg border border-aether-line bg-aether-base shadow-[0_1px_2px_rgba(0,0,0,0.05),0_2px_6px_rgba(0,0,0,0.04)]";
const SECTION_TITLE_CLASS =
	"text-xl leading-7 font-semibold text-aether-default";

/* -------------------------------------------------------------------------- */
/* Welcome                                                                    */
/* -------------------------------------------------------------------------- */

function WelcomeSection({ user }: { user: AccountUser }) {
	const greetingName = user.firstName || user.name || user.email;
	return (
		<header>
			<h1 className="text-[34px] leading-[42px] font-semibold tracking-[-0.01em] text-aether-default">
				Ravis de vous revoir, {greetingName}
			</h1>
		</header>
	);
}

/* -------------------------------------------------------------------------- */
/* Personal identity                                                          */
/* -------------------------------------------------------------------------- */

function ProfileSummary({ user }: { user: AccountUser }) {
	return (
		<section aria-label="Identité personnelle">
			<div className="flex flex-col gap-6 sm:flex-row sm:items-start">
				<div className="relative w-fit shrink-0">
					<MeetAvatar
						name={user.name}
						image={user.image}
						size="lg"
						className="w-fit [&>span:first-child]:size-24 [&>span:first-child]:text-2xl"
					/>
					<Link
						href="/account/profile/personal-information"
						aria-label="Modifier la photo de profil"
						className="absolute -right-1 -bottom-1 flex size-7 items-center justify-center rounded-full border border-aether-line bg-aether-base text-aether-default shadow-sm outline-none transition-colors hover:bg-aether-tint focus-visible:ring-2 focus-visible:ring-aether-brand"
					>
						<PencilSimpleIcon aria-hidden="true" className="size-3.5" />
					</Link>
				</div>

				<div className="min-w-0 flex-1 pt-1">
					<p className="truncate text-base leading-6 font-semibold text-aether-default">
						{user.name}
					</p>
					<p className="truncate text-[13px] leading-5 text-aether-subtle">
						Compte personnel
					</p>
					<p className="truncate text-[13px] leading-5 text-aether-default">
						{user.email}
					</p>
					<div className="mt-1 flex flex-wrap items-center gap-2">
						{user.emailVerified ? (
							<Badge variant="success">Email vérifié</Badge>
						) : (
							<Badge variant="warning">Email non vérifié</Badge>
						)}
						<Link
							href="/account/profile/personal-information"
							className="inline-flex items-center gap-1 rounded text-[13px] leading-5 font-medium text-aether-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-aether-brand"
						>
							Pourquoi ne puis-je pas modifier cet élément ?
							<ArrowRightIcon aria-hidden="true" className="size-3" />
						</Link>
					</div>
				</div>
			</div>
		</section>
	);
}

/* -------------------------------------------------------------------------- */
/* Small cards: "Suivre" and "Découvrir plus d'informations"                  */
/* -------------------------------------------------------------------------- */

interface SmallCard {
	id: string;
	title: string;
	description?: string;
	href?: string;
	icon: Icon;
	statusLabel?: string;
}

function SmallCardItem({ card }: { card: SmallCard }) {
	const content = (
		<>
			<div className="flex items-start gap-3">
				<span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-aether-brand-subtle text-aether-brand">
					<card.icon aria-hidden="true" className="size-4" />
				</span>
				<span className="min-w-0 flex-1 text-sm leading-5 font-semibold text-aether-default">
					{card.title}
				</span>
			</div>
			{card.description && (
				<p className="pl-11 text-xs leading-5 text-aether-subtle">
					{card.description}
				</p>
			)}
			{card.statusLabel && (
				<div className="pl-11">
					<Badge variant="secondary">{card.statusLabel}</Badge>
				</div>
			)}
		</>
	);

	const cardClass = `${CARD_CLASS} flex h-full min-h-[98px] flex-col gap-2.5 p-4`;

	if (!card.href) {
		return (
			<div aria-disabled="true" className={`${cardClass} opacity-70`}>
				{content}
			</div>
		);
	}

	return (
		<Link
			href={card.href}
			className={`${cardClass} group outline-none transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-aether-brand`}
		>
			{content}
		</Link>
	);
}

const FOLLOW_UP_CARDS: SmallCard[] = [
	{
		id: "group-expiration",
		title: "Examiner les groupes arrivant à expiration",
		href: "/account/organizations",
		icon: ClockCounterClockwiseIcon,
		statusLabel: "Aucune action n'est nécessaire",
	},
	{
		id: "group-requests",
		title: "Passer en revue les demandes de groupes",
		href: "/account/organizations/invitations",
		icon: UsersThreeIcon,
		statusLabel: "Aucune action n'est nécessaire",
	},
	{
		id: "access-reviews",
		title: "Passer en revue les révisions d'accès à venir",
		href: "/account/activity/changes",
		icon: KeyIcon,
		statusLabel: "Aucune action n'est nécessaire",
	},
];

const DISCOVER_CARDS: SmallCard[] = [
	{
		id: "groups",
		title: "Affichez les groupes",
		description:
			"Gérez vos groupes, rejoignez-en de nouveaux ou prenez des mesures sur ceux que vous possédez.",
		href: "/account/organizations",
		icon: UsersThreeIcon,
	},
	{
		id: "applications",
		title: "Affichez les applications",
		description:
			"Gérez vos applications professionnelles ou scolaires et organisez-les en collections.",
		icon: AppWindowIcon,
	},
	{
		id: "access-packages",
		title: "Affichez les packages d'accès",
		description:
			"Demandez et gérez des applications, des groupes et des ressources.",
		icon: PackageIcon,
	},
];

function SmallCardGrid({ cards }: { cards: SmallCard[] }) {
	return (
		<ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
			{cards.map((card) => (
				<li key={card.id}>
					<SmallCardItem card={card} />
				</li>
			))}
		</ul>
	);
}

/* -------------------------------------------------------------------------- */
/* Manage access and security (two large Microsoft-style cards)               */
/* -------------------------------------------------------------------------- */

function SecurityAreaCard({
	title,
	description,
	href,
	icon: IconComponent,
}: {
	title: string;
	description: string;
	href: string;
	icon: Icon;
}) {
	return (
		<Link
			href={href}
			className={`${CARD_CLASS} group flex h-full min-h-[318px] flex-col overflow-hidden outline-none transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-aether-brand`}
		>
			<div aria-hidden="true" className="flex h-[152px] items-center justify-center">
				<span className="flex size-24 items-center justify-center rounded-2xl bg-aether-brand-subtle">
					<IconComponent className="size-12 text-aether-brand" />
				</span>
			</div>
			<div className="flex flex-1 flex-col gap-2 px-5 pt-1 pb-6">
				<h3 className="text-sm leading-5 font-semibold text-aether-default">
					{title}
				</h3>
				<p className="text-[13px] leading-5 text-aether-subtle">{description}</p>
			</div>
		</Link>
	);
}

function AccessSecuritySection() {
	return (
		<section aria-labelledby="access-security-heading" className="space-y-4">
			<h2 id="access-security-heading" className={SECTION_TITLE_CLASS}>
				Gérez l'accès et la sécurité
			</h2>
			<div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:max-w-[610px]">
				<SecurityAreaCard
					title="Affichez vos appareils"
					description="Gardez le contrôle de vos appareils et obtenez de l'aide si vous perdez l'accès."
					href="/account/devices/sessions"
					icon={DevicesIcon}
				/>
				<SecurityAreaCard
					title="Modifier la façon dont vous vous connectez"
					description="Mettez à jour votre mot de passe, configurez des options sans mot de passe ou gérez la vérification en deux étapes."
					href="/account/security/password"
					icon={ShieldCheckIcon}
				/>
			</div>
		</section>
	);
}

/* -------------------------------------------------------------------------- */
/* Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function AccountHomePage({ user }: HomeProps) {
	return (
		<AccountPage title="Compte" user={user} hideHeader>
			<div className="mx-auto w-full max-w-[920px] space-y-10">
				<WelcomeSection user={user} />
				<ProfileSummary user={user} />
				<section aria-labelledby="follow-up-heading" className="space-y-4">
					<h2 id="follow-up-heading" className={SECTION_TITLE_CLASS}>
						Suivre
					</h2>
					<SmallCardGrid cards={FOLLOW_UP_CARDS} />
				</section>
				<AccessSecuritySection />
				<section aria-labelledby="discover-heading" className="space-y-4">
					<h2 id="discover-heading" className={SECTION_TITLE_CLASS}>
						Découvrir plus d'informations
					</h2>
					<SmallCardGrid cards={DISCOVER_CARDS} />
				</section>
			</div>
		</AccountPage>
	);
}

export async function getServerSideProps(
	context: GetServerSidePropsContext,
): Promise<GetServerSidePropsResult<HomeProps>> {
	return getAccountPageProps(context);
}
