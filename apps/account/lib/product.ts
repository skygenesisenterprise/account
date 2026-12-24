/**
 * Product identity for My Account.
 *
 * My Account is a single official Sky Genesis Enterprise platform: it has no
 * self-hosted, cloud or console editions. Deployment differences (development
 * vs production, enabled providers) are not product editions.
 */
export const PRODUCT_NAME = "My Account | Sky Genesis Enterprise";
export const PRODUCT_SHORT_NAME = "My Account";
export const PRODUCT_DESCRIPTION =
	"My Account is the official personal account management platform of Sky Genesis Enterprise.";

export function productBrandName(): string {
	return PRODUCT_NAME;
}
