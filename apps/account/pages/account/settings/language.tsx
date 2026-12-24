import { createAccountPlaceholderPage } from "@/components/panel/account-placeholder-page";

export { getAccountPageProps as getServerSideProps } from "@/lib/account-page";

export default createAccountPlaceholderPage({
	title: "Language & region",
	description: "Choose your language and region.",
});
