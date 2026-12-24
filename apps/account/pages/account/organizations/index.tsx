import { createAccountPlaceholderPage } from "@/components/panel/account-placeholder-page";

export { getAccountPageProps as getServerSideProps } from "@/lib/account-page";

export default createAccountPlaceholderPage({
	title: "Organizations",
	description: "Manage your organization memberships and invitations.",
});
