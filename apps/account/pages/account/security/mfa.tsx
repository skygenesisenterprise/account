import { createAccountPlaceholderPage } from "@/components/panel/account-placeholder-page";

export { getAccountPageProps as getServerSideProps } from "@/lib/account-page";

export default createAccountPlaceholderPage({
	title: "Multi-factor authentication",
	description: "Manage multi-factor authentication methods.",
});
