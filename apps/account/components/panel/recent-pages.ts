import { useCallback, useEffect, useState } from "react";
import type { RecentNavigationPage } from "./navigation";

const MAX_RECENT_PAGES = 5;
const RECENT_PAGES_EVENT = "account:recent-pages-updated";

export function updateRecentPages(
	pages: readonly RecentNavigationPage[],
	page: RecentNavigationPage,
): RecentNavigationPage[] {
	return [
		page,
		...pages.filter((recentPage) => recentPage.path !== page.path),
	].slice(0, MAX_RECENT_PAGES);
}

/**
 * Recent-page tracking is scoped to the authenticated user, not to an
 * organization. Two users sharing a browser never see each other's entries,
 * and sign-out clears the namespace for the user.
 */
function storageKey(userKey: string): string {
	const safe = userKey.trim().toLowerCase() || "anonymous";
	return `my-account:recent-pages:${encodeURIComponent(safe)}`;
}

function isRecentNavigationPage(
	value: unknown,
): value is RecentNavigationPage {
	if (!value || typeof value !== "object") return false;
	const page = value as Record<string, unknown>;
	return (
		typeof page.path === "string" &&
		page.path.length > 0 &&
		typeof page.section === "string" &&
		typeof page.item === "string"
	);
}

function readRecentPages(key: string): RecentNavigationPage[] {
	if (typeof window === "undefined") return [];

	try {
		const serialized = window.localStorage.getItem(key);
		if (!serialized) return [];
		const parsed: unknown = JSON.parse(serialized);
		if (!Array.isArray(parsed)) return [];
		return parsed
			.filter(isRecentNavigationPage)
			.filter((page) => page.path.startsWith("account/"))
			.slice(0, MAX_RECENT_PAGES);
	} catch {
		return [];
	}
}

function writeRecentPages(
	key: string,
	pages: RecentNavigationPage[],
): void {
	try {
		window.localStorage.setItem(key, JSON.stringify(pages));
	} catch {
		// Storage can be unavailable (private mode, quota): navigation still works.
	}
}

/** Clears a user's local navigation history (called on sign-out). */
export function clearRecentPages(userKey: string): void {
	if (typeof window === "undefined") return;
	const key = storageKey(userKey);
	try {
		window.localStorage.removeItem(key);
	} catch {
		// Ignore storage errors.
	}
	window.dispatchEvent(new CustomEvent(RECENT_PAGES_EVENT, { detail: key }));
}

export function useRecentPages(
	userKey: string,
): [RecentNavigationPage[], (page: RecentNavigationPage) => void] {
	const key = storageKey(userKey);
	const [state, setState] = useState<{
		key: string;
		pages: RecentNavigationPage[];
	}>({ key, pages: [] });
	const pages = state.key === key ? state.pages : [];

	useEffect(() => {
		const sync = () => setState({ key, pages: readRecentPages(key) });
		const handleStorage = (event: StorageEvent) => {
			if (event.key === key) sync();
		};
		const handleUpdate = (event: Event) => {
			if (event instanceof CustomEvent && event.detail === key) sync();
		};

		sync();
		window.addEventListener("storage", handleStorage);
		window.addEventListener(RECENT_PAGES_EVENT, handleUpdate);
		return () => {
			window.removeEventListener("storage", handleStorage);
			window.removeEventListener(RECENT_PAGES_EVENT, handleUpdate);
		};
	}, [key]);

	const addPage = useCallback(
		(page: RecentNavigationPage) => {
			const next = updateRecentPages(readRecentPages(key), page);
			writeRecentPages(key, next);
			setState({ key, pages: next });
			window.dispatchEvent(
				new CustomEvent(RECENT_PAGES_EVENT, { detail: key }),
			);
		},
		[key],
	);

	return [pages, addPage];
}
