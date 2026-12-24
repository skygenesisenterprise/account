import { validateRequest } from "@account/server/lib/auth";
import type { GetServerSideProps } from "next";

/**
 * Root entry point: redirects according to the authentication status.
 */
export default function IndexPage() {
	return null;
}

export const getServerSideProps: GetServerSideProps = async (context) => {
	let authenticated = false;
	try {
		const { user } = await validateRequest(context.req);
		authenticated = Boolean(user);
	} catch {
		authenticated = false;
	}

	return {
		redirect: {
			destination: authenticated ? "/account/home" : "/login",
			permanent: false,
		},
	};
};
