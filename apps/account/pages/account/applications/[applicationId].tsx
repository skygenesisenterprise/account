import { createAccountPlaceholderPage } from "@/components/panel/account-placeholder-page";

export { getAccountPageProps as getServerSideProps } from "@/lib/account-page";

export default createAccountPlaceholderPage({
	title: "Application details",
	description: "Details of an application linked to your account.",
});
