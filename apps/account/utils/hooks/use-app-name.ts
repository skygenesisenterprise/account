import {
	useWhitelabeling,
	useWhitelabelingPublic,
} from "@/utils/hooks/use-whitelabeling";

/**
 * Branded application name, used for the browser tab, page titles and branded
 * surfaces. A whitelabel app name wins when set; otherwise the Account name is
 * used.
 */
export function useAppName(): string {
	const { config } = useWhitelabeling();
	return config?.appName || "My Account";
}

/** Same as {@link useAppName}, for unauthenticated pages (error, reset, login…). */
export function useAppNamePublic(): string {
	const { config } = useWhitelabelingPublic();
	return config?.appName || "My Account";
}
