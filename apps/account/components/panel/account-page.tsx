"use client";

import { Empty, Text } from "@account/react";
import Head from "next/head";
import type { ReactNode } from "react";
import type { AccountUser } from "@/lib/account-page";
import { PRODUCT_NAME } from "@/lib/product";
import { PanelShell } from "./panel-shell";

/**
 * Standard frame of every personal account page. It renders inside the
 * existing PanelShell, sets the page title and the consistent heading.
 */
export function AccountPage({
	title,
	description,
	user,
	hideHeader = false,
	children,
}: {
	title: string;
	description?: string;
	user: AccountUser;
	/** Pages that render their own primary heading (e.g. the homepage). */
	hideHeader?: boolean;
	children: ReactNode;
}) {
	return (
		<>
			<Head>
				<title>{`${title} | ${PRODUCT_NAME}`}</title>
			</Head>
			<PanelShell title={title} user={user}>
				<div className="space-y-6">
					{!hideHeader && (
						<header className="space-y-1">
							<Text variant="heading" size="lg" as="h1">
								{title}
							</Text>
							{description && (
								<Text variant="secondary" size="sm" as="p">
									{description}
								</Text>
							)}
						</header>
					)}
					{children}
				</div>
			</PanelShell>
		</>
	);
}

/**
 * Explicit state for features whose backend is not implemented yet. It never
 * simulates a successful action or displays fabricated data.
 */
export function UnavailableState({
	title,
	description,
}: {
	title: string;
	description: string;
}) {
	return <Empty title={title} description={description} />;
}

/** Card-like surface matching the Kumo panel primitives. */
export function AccountCard({
	title,
	description,
	children,
}: {
	title?: string;
	description?: string;
	children: ReactNode;
}) {
	return (
		<section className="rounded-xl border border-aether-line bg-aether-base p-5">
			{(title || description) && (
				<header className="mb-4 space-y-1">
					{title && (
						<Text size="base" bold as="h2">
							{title}
						</Text>
					)}
					{description && (
						<Text variant="secondary" size="sm" as="p">
							{description}
						</Text>
					)}
				</header>
			)}
			{children}
		</section>
	);
}
