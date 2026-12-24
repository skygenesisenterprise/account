import { Button, cn, DropdownMenu } from "@account/react";
import {
	ArrowCounterClockwiseIcon,
	FunnelSimpleIcon,
	GearSixIcon,
} from "@phosphor-icons/react";
import {
	ACTIVITY_VIEW_FILTERS,
	ACTIVITY_VIEW_LABELS,
	type ActivityViewFilter,
} from "./meet-activity-utils";

interface MeetActivityViewBarProps {
	value: ActivityViewFilter;
	unreadCount: number;
	onChange: (view: ActivityViewFilter) => void;
	onOpenNotificationSettings: () => void;
}

/**
 * Horizontal view toolbar for Activity. Complements the category navigation in
 * the contextual sidebar: it scopes the loaded timeline by read/saved state or
 * time range without repeating the sidebar categories.
 */
export function MeetActivityViewBar({
	value,
	unreadCount,
	onChange,
	onOpenNotificationSettings,
}: MeetActivityViewBarProps) {
	return (
		<div className="flex h-10 shrink-0 items-center gap-2 border-b border-aether-line bg-aether-base px-3 sm:px-4">
			<nav
				aria-label="Activity view filters"
				className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
			>
				{ACTIVITY_VIEW_FILTERS.map((view) => {
					const active = view === value;
					return (
						<button
							key={view}
							type="button"
							aria-pressed={active}
							onClick={() => onChange(view)}
							className={cn(
								"inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-aether-brand",
								active
									? "bg-aether-brand-subtle font-semibold text-aether-brand"
									: "text-aether-subtle hover:bg-aether-tint hover:text-aether-default",
							)}
						>
							{ACTIVITY_VIEW_LABELS[view]}
							{view === "unread" && unreadCount > 0 && (
								<span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-aether-brand px-1 text-[10px] leading-none font-semibold text-aether-white tabular-nums">
									{unreadCount > 99 ? "99+" : unreadCount}
								</span>
							)}
						</button>
					);
				})}
			</nav>

			<DropdownMenu>
				<DropdownMenu.Trigger>
					<Button
						variant="ghost"
						size="sm"
						icon={FunnelSimpleIcon}
						className="w-auto shrink-0 px-2"
						aria-label="More view filters"
					>
						<span className="hidden sm:inline">More filters</span>
					</Button>
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" className="w-56">
					<DropdownMenu.Label>View</DropdownMenu.Label>
					<DropdownMenu.RadioGroup
						value={value}
						onValueChange={(next) => onChange(next as ActivityViewFilter)}
					>
						{ACTIVITY_VIEW_FILTERS.map((view) => (
							<DropdownMenu.RadioItem key={view} value={view}>
								{ACTIVITY_VIEW_LABELS[view]}
							</DropdownMenu.RadioItem>
						))}
					</DropdownMenu.RadioGroup>
					<DropdownMenu.Separator />
					<DropdownMenu.Item
						icon={ArrowCounterClockwiseIcon}
						onSelect={() => onChange("all")}
					>
						Reset view
					</DropdownMenu.Item>
					<DropdownMenu.Item
						icon={GearSixIcon}
						onSelect={onOpenNotificationSettings}
					>
						Notification settings
					</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu>
		</div>
	);
}
