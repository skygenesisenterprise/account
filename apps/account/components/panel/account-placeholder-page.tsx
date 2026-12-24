import type { AccountUser } from "@/lib/account-page";
import { AccountPage, UnavailableState } from "./account-page";

/**
 * Smallest valid page body for account sections whose backend does not exist
 * yet. It still enforces the session guard through `getAccountPageProps` and
 * renders inside the Panel so every navigation destination is valid.
 */
export function createAccountPlaceholderPage({
	title,
	description,
}: {
	title: string;
	description?: string;
}) {
	function AccountPlaceholderPage({ user }: { user: AccountUser }) {
		return (
			<AccountPage title={title} description={description} user={user}>
				<UnavailableState
					title="Coming soon"
					description="This section is not available yet."
				/>
			</AccountPage>
		);
	}
	AccountPlaceholderPage.displayName = `AccountPlaceholderPage(${title})`;
	return AccountPlaceholderPage;
}
