import { createAccountPlaceholderPage } from "@/components/panel/account-placeholder-page";

export { getAccountPageProps as getServerSideProps } from "@/lib/account-page";

export default createAccountPlaceholderPage({
	title: "Payment methods",
	description: "Manage your payment methods.",
});
