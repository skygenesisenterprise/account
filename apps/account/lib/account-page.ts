import { validateRequest } from "@account/server/lib/auth";
import type { GetServerSidePropsContext, GetServerSidePropsResult } from "next";

/** Authenticated personal account, resolved on the server from the session. */
export interface AccountUser {
	id: string;
	/** Display name built from the real account names (falls back to email). */
	name: string;
	firstName: string;
	lastName: string;
	email: string;
	image: string | null;
	emailVerified: boolean;
	twoFactorEnabled: boolean;
	createdAt: string | null;
}

export interface AccountPageProps {
	user: AccountUser;
}

interface RawSessionUser {
	id: string;
	name?: string | null;
	firstName?: string | null;
	lastName?: string | null;
	email: string;
	emailVerified?: boolean | null;
	image?: string | null;
	twoFactorEnabled?: boolean | null;
	createdAt?: Date | string | null;
}

/**
 * Shared server-side guard for every personal account page.
 *
 * Personal routes only need a valid session: no organization, workspace or
 * subscription is required. The session is the only source of identity; the
 * browser never supplies a user id.
 */
export async function getAccountPageProps(
	context: GetServerSidePropsContext,
): Promise<GetServerSidePropsResult<AccountPageProps>> {
	let session: Awaited<ReturnType<typeof validateRequest>> | null = null;
	try {
		session = await validateRequest(context.req);
	} catch {
		session = null;
	}

	const raw = session?.user as RawSessionUser | undefined;
	if (!raw) {
		return {
			redirect: {
				permanent: false,
				destination: "/login",
			},
		};
	}

	const firstName = (raw.firstName ?? raw.name ?? "").trim();
	const lastName = (raw.lastName ?? "").trim();
	const name = [firstName, lastName].filter(Boolean).join(" ") || raw.email;
	const createdAt = raw.createdAt ? new Date(raw.createdAt).toISOString() : null;

	return {
		props: {
			user: {
				id: raw.id,
				name,
				firstName,
				lastName,
				email: raw.email,
				image: raw.image ?? null,
				emailVerified: Boolean(raw.emailVerified),
				twoFactorEnabled: Boolean(raw.twoFactorEnabled),
				createdAt,
			},
		},
	};
}
