"use client";

import { PluginSlot } from "@mailflare/plugin-sdk/host/plugins/plugin-slot";
import Link from "next/link";
import { confirmDestructive, alertDialog } from "@mailflare/plugin-sdk/host/components/ui/confirm-dialog";
import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { Archive, Calendar04, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Mail, MailOpen, Star, Trash2, X } from "@mailflare/plugin-sdk/host/components/icons";
import { useLanguage } from "@mailflare/plugin-sdk/host/components/language-provider";
import { Button } from "@mailflare/plugin-sdk/host/components/ui/button";
import { Checkbox } from "@mailflare/plugin-sdk/host/components/ui/checkbox";
import { Tooltip } from "@mailflare/plugin-sdk/host/components/ui/tooltip";
import { EmptyState, ToolbarButton, ToolbarDivider } from "@mailflare/plugin-sdk/host/design-system";
import { useMailSearch } from "@mailflare/plugin-sdk/host/components/mail-search/mail-search-context";
import { useSelectedMailbox } from "@mailflare/plugin-sdk/host/components/mailbox-provider";
import { SELECTED_MAILBOX_STORAGE_KEY } from "@mailflare/plugin-sdk/host/components/mailbox-provider-utils";
import { fetchMessageList, getMessageQueryParams } from "@mailflare/plugin-sdk/host/hooks/utils";
import { usePageLoading } from "@mailflare/plugin-sdk/host/components/page-loading";
import { formatScheduledSendTime } from "@mailflare/plugin-sdk/host/components/messages/scheduled-send-utils";
import { useHasHover, useIsMobile } from "@mailflare/plugin-sdk/host/components/sidebar-mobile-utils";
import { useMessageCounts } from "@mailflare/plugin-sdk/host/hooks/use-message-counts";
import { useMessages } from "../../hooks/use-messages";
import type { BulkMessageAction } from "@mailflare/plugin-sdk/host/app/api/messages/bulk/types";
import type { Message } from "@mailflare/plugin-sdk/host/hooks/types";
import { setMessageDragData } from "@mailflare/plugin-sdk/host/lib/messages/drag-utils";
import { BulkMessageToolbar } from "./bulk-message-toolbar";
import { MessageListRefreshButton } from "./message-list-refresh-button";
import { useMessageListState } from "./message-list-state";
import { MessageListPages } from "./message-list-pages";
import { MessageListSkeleton } from "./message-list-skeleton";
import type { MessageListPageData } from "./message-list-pages-types";
import { getEmptyPageOffset } from "./page-offset";
import { SwipeableRow } from "./swipeable-row";
import { MessageListRowActions } from "./message-list-row-actions";
import { dispatchMessageCountsDelta, toggleMessageStar } from "./message-list-row-actions-utils";
import { useMessageNavigation } from "./message-navigation";
import { rememberOpenedUnreadMessage } from "./message-detail-navigation-utils";
import { ReadingLayoutMenu, useReaderHeaderEnd } from "./reading-layout-menu";
import { useConversationView } from "@mailflare/plugin-sdk/host/components/messages/use-conversation-view";
import { PluginListIndicators } from "../../plugins/list-indicators";
import { LabelChips } from "../labels/label-chips";
import { setConversationLabel } from "../../lib/labels/client";
import type { MessageFolderConfig, MessageFolderPageProps, MessageListRowProps, RowMessageAction } from "@mailflare/plugin-sdk/host/components/messages/types";
import {
	formatMessageListTimestamp,
	getMessageParty,
	getMessagePartyClassName,
	getMessagePreview,
	getUnreadFlipCount,
	isMessageListRowUnread,
	formatEmailPageTitle,
	getMailboxAddress,
	runBulkMessageAction,
	emptyMessageFolder,
} from "@mailflare/plugin-sdk/host/components/messages/utils";
import {
	getEmptyFolderConfirmText,
	getEmptyFolderLabel,
	getPermanentDeleteFolderLabel,
	getPermanentDeleteConfirmText,
	PartialDeleteError,
	supportsPermanentDelete,
} from "@mailflare/plugin-sdk/host/lib/messages/permanent-delete-utils";
import clsx from "clsx";
import { DueFollowUps } from "../follow-ups/due-follow-ups";
import { getUserTimeZone, zonedDateFields } from "@mailflare/plugin-sdk/host/lib/time/utils";
import { moveMessagesToCategory } from "../../lib/promotions/move-client";
import { canMoveCategory, moveTargetFor, showsPromotionChip } from "@mailflare/plugin-sdk/host/lib/promotions/move-utils";
import { hasActivePromotions, mergeUnreadDeltas, negateUnreadDeltas, unreadDeltas, type UnreadDeltas } from "@mailflare/plugin-sdk/host/lib/promotions/ui-utils";
import { isPreviewMode } from "./preview-mode";

const pageSize = 25;

type MessageSectionPagerProps = {
	offset: number;
	shown: number;
	total: number;
	/** Leave out for a list that scrolls instead of paging. */
	onOffsetChange?: (offset: number) => void;
	disabled: boolean;
};

/** Splashes a section header each time its section opens or closes, however it was toggled. */
function useSectionFlash(open: boolean, section: "unread" | "rest") {
	const ref = useRef<HTMLDivElement>(null);
	const previous = useRef({ open, section });
	useEffect(() => {
		const last = previous.current;
		previous.current = { open, section };
		// A header that only switched to the other section was not toggled.
		if (last.section !== section || last.open === open) return;
		ref.current?.animate([{ backgroundColor: "var(--color-surface-muted)" }, { backgroundColor: "transparent" }], { duration: 500, easing: "ease-out" });
	}, [open, section]);
	return ref;
}

/** Range and page arrows of an Inbox section. */
function MessageSectionPager({ offset, shown, total, onOffsetChange, disabled }: MessageSectionPagerProps) {
	const { t } = useLanguage();
	// A paged section that fits on one page needs no range or arrows.
	if (total === 0 || (onOffsetChange && total <= pageSize)) return null;
	return (
		<div className="flex items-center gap-1 text-neutral-500">
			<span className="whitespace-nowrap text-xs">
				{onOffsetChange ? t("list.range", { from: offset + 1, to: offset + shown, total }) : total}
			</span>
			{onOffsetChange && (
				<>
					<Button variant="round" size="round" disabled={disabled || offset === 0} onClick={() => onOffsetChange(Math.max(offset - pageSize, 0))} aria-label={t("list.previousPage")}>
						<ChevronLeft size={18} />
					</Button>
					<Button variant="round" size="round" disabled={disabled || offset + shown >= total} onClick={() => onOffsetChange(offset + pageSize)} aria-label={t("list.nextPage")}>
						<ChevronRight size={18} />
					</Button>
				</>
			)}
		</div>
	);
}

/**
 * Title of an Inbox section. The caret sits where the row checkboxes are and
 * turns into one on hover, which selects the section's messages.
 */
function MessageSectionToggle({ title, count, showTitle = true, open, onToggle, messages, selectedIds, onSelect, compact }: {
	title: string;
	/** Shown right after the title; the narrow list has no room for it on the far side. */
	count?: number;
	showTitle?: boolean;
	open: boolean;
	onToggle: () => void;
	messages: Message[];
	selectedIds: Set<string>;
	onSelect: (selected: boolean) => void;
	compact: boolean;
}) {
	const { t } = useLanguage();
	const Chevron = open ? ChevronUp : ChevronDown;
	const someSelected = messages.some((message) => selectedIds.has(message.id));
	const allSelected = messages.length > 0 && messages.every((message) => selectedIds.has(message.id));
	return (
		// The gap puts the title over the row's star, or over its text in the narrow list, both in line with the search text.
		<div className={clsx("group/section flex min-w-0 items-center", compact ? "gap-4" : "gap-5")}>
			<span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
				{/* An empty section has nothing to select, so only the caret shows. */}
				{messages.length > 0 && (
					<Checkbox
						checked={allSelected}
						onChange={(event) => onSelect(event.target.checked)}
						className={clsx("peer absolute opacity-0 focus-visible:opacity-100 group-hover/section:opacity-100", someSelected && "opacity-100")}
						aria-label={`${t("list.selectAll")}: ${title}`}
					/>
				)}
				<Chevron size={18} aria-hidden="true" className={clsx("pointer-events-none absolute", someSelected ? "opacity-0" : messages.length > 0 && "peer-focus-visible:opacity-0 group-hover/section:opacity-0")} />
			</span>
			{showTitle && (
				<span className="flex min-w-0 items-center gap-2">
					<Button type="button" variant="ghost" size="sm" aria-expanded={open} onClick={onToggle} className="min-w-0 px-0 text-base font-medium text-neutral-900 hover:bg-transparent">
						<span className="truncate">{title}</span>
					</Button>
					{!!count && <span className="text-xs text-neutral-500">{count}</span>}
				</span>
			)}
		</div>
	);
}

function supportsRowActions(folder: MessageFolderConfig["folder"]): boolean {
	return folder === "inbox" || folder === "promotions" || folder === "snoozed" || folder === "archived" || folder === "spam" || folder === "trash";
}

/** Whether the action takes the row out of the folder that is on screen. */
function removesMessageFromFolder(config: MessageFolderConfig, action: RowMessageAction): boolean {
	if (action === "archive" || action === "trash") return true;
	if (action === "inbox") {
		return config.folder === "archived" || config.folder === "spam" || config.folder === "trash" || !!config.folderId;
	}
	if (action === "delete") return config.folder === "trash" || config.folder === "spam";
	return false;
}

function getRowMessageIds(message: Message): string[] {
	return message.threadMessageIds ?? [message.id];
}

/** Whether the browser is still showing this message in this folder's reader. */
function isCurrentMessageRoute(hrefPrefix: string, messageId: string): boolean {
	if (typeof window === "undefined") return false;
	const pathname = window.location.pathname.replace(/\/+$/, "");
	const prefix = hrefPrefix.replace(/\/+$/, "");
	return pathname === `${prefix}/${encodeURIComponent(messageId)}`;
}

let todayCacheZone = "";
let todayCacheValue = "";
let todayCacheExpiresAt = 0;

function getTodayKey(): string {
	const zone = getUserTimeZone();
	const now = Date.now();
	if (todayCacheZone !== zone || now >= todayCacheExpiresAt) {
		todayCacheZone = zone;
		todayCacheExpiresAt = now + 60_000;
		todayCacheValue = zonedDateFields(new Date(now), zone).toISOString().slice(0, 10);
	}
	return todayCacheValue;
}

function MessageListRowComponent({
	message,
	config,
	selected,
	active = false,
	opening = false,
	compact = false,
	currentAccountName,
	onSelectedChange,
	onMessageAction,
	onOpening,
	onSnoozeChange,
	showCompactRowActions = false,
	dragMessageIds,
	todayKey,
	promotionMode,
	canMovePromotions = false,
}: MessageListRowProps) {
	const { t } = useLanguage();
	const [read, setRead] = useState(message.read);
	const [threadUnread, setThreadUnread] = useState(message.threadUnread);
	const [starred, setStarred] = useState(message.starred);
	// Follow server updates to each flag independently, keeping local optimistic values otherwise.
	const [prevFlags, setPrevFlags] = useState({ read: message.read, threadUnread: message.threadUnread, starred: message.starred });
	if (message.read !== prevFlags.read || message.threadUnread !== prevFlags.threadUnread || message.starred !== prevFlags.starred) {
		setPrevFlags({ read: message.read, threadUnread: message.threadUnread, starred: message.starred });
		if (message.read !== prevFlags.read) setRead(message.read);
		if (message.threadUnread !== prevFlags.threadUnread) setThreadUnread(message.threadUnread);
		if (message.starred !== prevFlags.starred) setStarred(message.starred);
	}
	const rowMessage = useMemo(
		() => ({ ...message, read, starred, threadUnread }),
		[message, read, starred, threadUnread],
	);
	const unread = isMessageListRowUnread(rowMessage);
	const draggable = config.folder === "inbox" && message.direction === "inbound";
	const party = getMessageParty(rowMessage, config.folder, currentAccountName, t);
	const preview = getMessagePreview(rowMessage, config.folder, t);
	const href = `${config.hrefPrefix}/${message.id}`;
	const navigation = useMessageNavigation(href, rowMessage);

	// Which folder counts a read flip on this row moves; see unreadDeltas.
	const rowDeltas = useCallback((flip: number) => unreadDeltas({ folder: config.folder, folderId: config.folderId, mode: promotionMode, category: message.category }, flip), [config.folder, config.folderId, promotionMode, message.category]);

	const runRowAction = useCallback(async (action: RowMessageAction) => {
		const previousRead = read;
		const previousThreadUnread = threadUnread;
		const unreadDelta = action !== "read" && action !== "unread"
			? null
			: rowDeltas(getUnreadFlipCount(rowMessage, action === "read") * (action === "read" ? -1 : 1));
		if (action === "read") setRead(true);
		if (action === "unread") setRead(false);
		// Grouped rows derive their unread styling from the thread count, so it must change with the row.
		if (message.threadMessageIds) {
			if (action === "read") setThreadUnread(0);
			if (action === "unread") setThreadUnread(message.threadMessageIds.length);
		}
		if (unreadDelta) dispatchMessageCountsDelta(unreadDelta);
		try {
			await onMessageAction(message.id, action);
		} catch (error) {
			if (action === "read" || action === "unread") {
				setRead(previousRead);
				setThreadUnread(previousThreadUnread);
				if (unreadDelta) dispatchMessageCountsDelta(negateUnreadDeltas(unreadDelta)!);
			}
			throw error;
		}
	}, [message.id, message.threadMessageIds, onMessageAction, read, rowDeltas, rowMessage, threadUnread]);

	const promotionTarget = canMovePromotions ? moveTargetFor(message.category) : undefined;
	const moveToCategory = useCallback(() => {
		if (!promotionTarget) return;
		void moveMessagesToCategory({ messageIds: getRowMessageIds(message), target: promotionTarget, mailboxId: message.mailboxId, senderAddress: message.senderAddress });
	}, [message, promotionTarget]);
	const promotionChip = showsPromotionChip({ folder: config.folder, folderId: config.folderId, mode: promotionMode, category: message.category })
		? <span className="ms-2 inline-flex shrink-0 items-center rounded-md bg-amber-50 px-1.5 text-[11px] font-medium leading-5 text-amber-800 ring-1 ring-inset ring-amber-200">{t("promotions.chip")}</span>
		: null;

	const swipeable = compact && (config.folder === "inbox" || config.folder === "snoozed") && message.direction === "inbound";

	function onMessageNavigate(event: MouseEvent<HTMLAnchorElement>) {
		const plainClick = !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
		if (plainClick) onOpening?.(message.id);
		const marksRead = !isPreviewMode();
		if (!read && plainClick && marksRead) {
			rememberOpenedUnreadMessage(message.id);
			const previousThreadUnread = threadUnread;
			setRead(true);
			if (previousThreadUnread !== undefined) setThreadUnread(Math.max(0, previousThreadUnread - 1));
			const openDelta = message.direction === "inbound" ? rowDeltas(-1) : null;
			if (openDelta) dispatchMessageCountsDelta(openDelta);
			void runBulkMessageAction([message.id], "read", false, undefined, { undo: false }).catch(() => {
				setRead(false);
				setThreadUnread(previousThreadUnread);
				if (openDelta) dispatchMessageCountsDelta(negateUnreadDeltas(openDelta)!);
			});
		}
		navigation.onNavigate(event, !read && marksRead);
	}

	if (compact) {
		const compactRow = (
			<div
				role={swipeable ? undefined : "listitem"}
				className={`group relative grid grid-cols-[20px_minmax(0,1fr)] gap-3 border-l-2 py-3 pl-6 pr-4 bg-(--row-bg) transition-colors ${active || opening
					? "border-l-blue-600 [--row-bg:var(--color-blue-50)]"
					: selected
						? "border-l-transparent [--row-bg:var(--color-neutral-50)]"
						: unread
							? "border-l-transparent [--row-bg:var(--color-white)] hover:[--row-bg:var(--color-neutral-50)] hover:shadow-sm focus-within:[--row-bg:var(--color-neutral-50)]"
							: "border-l-transparent [--row-bg:var(--color-neutral-50)] hover:shadow-sm"
					} ${draggable ? "cursor-grab active:cursor-grabbing" : ""}`}
				draggable={draggable}
				onDragStart={(event) => {
					if (!draggable) return;
					setMessageDragData(event.dataTransfer, { messageIds: dragMessageIds ?? message.threadMessageIds ?? [message.id] });
				}}
			>
				<Checkbox
					checked={selected}
					onChange={(event) => onSelectedChange(message.id, event.target.checked)}
					className="mt-1 h-4 w-4 rounded border-neutral-300"
					aria-label={t("list.selectFrom", { sender: party })}
				/>
				<Link
					href={href}
					onClick={config.folder === "drafts" ? undefined : onMessageNavigate}
					onPointerEnter={config.folder === "drafts" ? undefined : navigation.prefetch}
					onPointerLeave={config.folder === "drafts" ? undefined : navigation.cancelPrefetch}
					onFocus={config.folder === "drafts" ? undefined : navigation.prefetch}
					onBlur={config.folder === "drafts" ? undefined : navigation.cancelPrefetch}
					onTouchStart={config.folder === "drafts" ? undefined : navigation.prefetchNow}
					aria-current={active ? "true" : undefined}
					className="min-w-0"
				>
					<span className="flex items-baseline justify-between gap-3">
						<span className={clsx(unread && "font-semibold", getMessagePartyClassName(rowMessage, config.folder))}>
							{unread && <span className="sr-only">{t("list.unread")} </span>}
							{party}

							{(message.threadCount ?? 1) > 1 && (
								<span className="ml-2 text-xs font-normal text-neutral-500">{message.threadCount}</span>
							)}
							<PluginSlot name="mail.list.note" variant="badge" messageId={message.id} conversationKey={JSON.stringify([message.mailboxId, message.threadId ?? message.id])} count={message.noteCount} />
							{promotionChip}
						</span>
						<span className={clsx(unread ? "font-medium" : "text-neutral-500", "shrink-0 text-[11px]", "flex flex-row items-center gap-2")}>
							{starred && <Star role="img" aria-label={t("list.starred")} weight="fill" className="h-3 w-3 text-amber-400" />}
							<PluginListIndicators plugins={message.plugins} />
							{message.hasInvite && <Calendar04 role="img" aria-label={t("list.hasInvite")} className="inline-block align-text-bottom" size={12} />}
							{message.scheduledAt ? formatScheduledSendTime(message.scheduledAt, t) : formatMessageListTimestamp(message.createdAt, todayKey)}
						</span>
					</span>
					<span
						className={`mt-1 block truncate text-sm ${unread ? "font-semibold text-neutral-900" : "text-neutral-700"
							}`}
					>
						<span className="inline-flex min-w-0 items-center gap-1">
							<LabelChips labels={message.labels} />
							<span className="truncate">{message.subject ?? t("list.noSubject")}</span>
						</span>
					</span>
					<span className="mt-0.5 block truncate text-xs leading-5 text-neutral-500">
						{preview}
					</span>
				</Link>
				{showCompactRowActions && supportsRowActions(config.folder) && message.direction === "inbound" && (
					<MessageListRowActions
						message={rowMessage}
						folder={config.folder}
						folderId={config.folderId}
						onAction={runRowAction}
						compact
						onSnoozeChange={onSnoozeChange}
						promotionTarget={promotionTarget}
						onPromotionMove={moveToCategory}
					/>
				)}
			</div>
		);
		if (!swipeable) return compactRow;
		return (
			<SwipeableRow
				role="listitem"
				startAction={{
					label: read ? t("list.markUnread") : t("list.markRead"),
					icon: read ? Mail : MailOpen,
					className: "bg-blue-600",
					onTrigger: () => void runRowAction(read ? "unread" : "read").catch(() => undefined),
				}}
				endAction={{
					label: t("common.archive"),
					icon: Archive,
					className: "bg-emerald-600",
					onTrigger: () => void runRowAction("archive").catch(() => undefined),
				}}
			>
				{compactRow}
			</SwipeableRow>
		);
	}

	const className =
		`group relative grid min-h-10 w-full grid-cols-[16px_32px_minmax(160px,80px)_1fr_auto] items-center gap-3 pl-5.5 pr-6 text-left text-sm hover:z-10 hover:bg-[#f2f6fc] hover:shadow-sm has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-inset has-[a:focus-visible]:ring-blue-600 ${active || selected || opening ? "bg-blue-50" : unread ? "bg-white" : "bg-[#f2f6fc]"
		} ${draggable ? "cursor-grab active:cursor-grabbing" : ""}`;
	const content = (
		<>
			<Tooltip label={starred ? t("list.starred") : t("list.notStarred")}>
				<Button
					type="button"
					variant="round"
					size="round"
					className="relative z-10"
					onClick={() => {
						void toggleMessageStar(message.id, !starred).then((result) => setStarred(result.starred)).catch(() => alertDialog(t("message.error.star")));
					}}
					aria-label={t("message.star")}
					aria-pressed={starred}
				>
					<Star weight={starred ? "fill" : undefined} className={`h-4 w-4 ${starred ? "text-amber-400" : "text-neutral-300"}`} />
				</Button>
			</Tooltip>
			<span className={clsx(unread && "font-semibold", getMessagePartyClassName(rowMessage, config.folder))}>
				{unread && <span className="sr-only">{t("list.unread")} </span>}
				{party}

				{(message.threadCount ?? 1) > 1 && (
					<span className="ml-2 text-xs text-neutral-500">{message.threadCount}</span>
				)}
			</span>
			<span className="flex min-w-0 items-center text-neutral-700">
				{/* A fixed slot keeps every subject aligned, with or without notes. */}
				<span className="w-11 shrink-0">
					{message.noteCount ? <PluginSlot name="mail.list.note" variant="popover" messageId={message.id} conversationKey={JSON.stringify([message.mailboxId, message.threadId ?? message.id])} count={message.noteCount} preview={message.notePreview} /> : null}
				</span>
				<Link
					href={href}
					onClick={config.folder === "drafts" ? undefined : onMessageNavigate}
					onPointerEnter={config.folder === "drafts" ? undefined : navigation.prefetch}
					onPointerLeave={config.folder === "drafts" ? undefined : navigation.cancelPrefetch}
					onFocus={config.folder === "drafts" ? undefined : navigation.prefetch}
					onBlur={config.folder === "drafts" ? undefined : navigation.cancelPrefetch}
					onTouchStart={config.folder === "drafts" ? undefined : navigation.prefetchNow}
					aria-current={active ? "true" : undefined}
					className="min-w-0 truncate focus-visible:outline-none after:absolute after:inset-0"
				>
					<span className={`inline-flex min-w-0 items-center gap-1 ${unread ? "font-semibold text-neutral-900" : ""}`}>
						<LabelChips labels={rowMessage.labels} />
						<span className="truncate">{rowMessage.subject ?? t("list.noSubject")}</span>
					</span>
					<span className="text-neutral-500"> - {getMessagePreview(rowMessage, config.folder, t)}</span>
				</Link>
				{promotionChip}
			</span>
			<time
				dateTime={message.createdAt}
				className={`min-w-[96px] whitespace-nowrap text-right text-xs group-hover:opacity-0 ${unread ? "font-semibold text-neutral-800" : "text-neutral-500"
					}`}
			>
				<PluginListIndicators plugins={message.plugins} />
				{message.hasInvite && <Calendar04 role="img" aria-label={t("list.hasInvite")} className="mr-1 inline-block h-3.5 w-3.5 align-text-bottom" />}
				{message.scheduledAt ? formatScheduledSendTime(message.scheduledAt, t) : formatMessageListTimestamp(message.createdAt, todayKey)}
			</time>
		</>
	);

	if (config.folder === "drafts") {
		return (
			<div role="listitem" className={className}>
				<Checkbox
					checked={selected}
					onChange={(event) => onSelectedChange(message.id, event.target.checked)}
					className="relative z-10 h-4 w-4 rounded border-neutral-300"
					aria-label={t("list.selectMessage")}
				/>
				{content}
			</div>
		);
	}

	return (
		<div
			role="listitem"
			className={className}
			draggable={draggable}
			onDragStart={(event) => {
				if (!draggable) return;
				setMessageDragData(event.dataTransfer, { messageIds: dragMessageIds ?? message.threadMessageIds ?? [message.id] });
			}}
		>
			<Checkbox
				checked={selected}
				onChange={(event) => onSelectedChange(message.id, event.target.checked)}
				className="relative z-10 h-4 w-4 rounded border-neutral-300"
				aria-label={t("list.selectFrom", { sender: party })}
			/>
			{content}
			{supportsRowActions(config.folder) && message.direction === "inbound" && (
				<MessageListRowActions
					message={rowMessage}
					folder={config.folder}
					folderId={config.folderId}
					onAction={runRowAction}
					onSnoozeChange={onSnoozeChange}
					promotionTarget={promotionTarget}
					onPromotionMove={moveToCategory}
				/>
			)}
		</div>
	);
}

const MessageListRow = memo(MessageListRowComponent);

export function MessageFolderPage({
	config,
	compact = false,
	selectedMessageId,
}: MessageFolderPageProps) {
	const { t } = useLanguage();
	const title = config.titleKey ? t(config.titleKey) : config.title;
	const { selectedMailbox, isLoading: mailboxesLoading } = useSelectedMailbox();
	const { query } = useMailSearch();
	const router = useRouter();
	const isMobile = useIsMobile();
	const hasHover = useHasHover();
	const compactRowActions = compact && hasHover;
	// Row actions can resolve after the reader has moved. Compare against the
	// message that is open now, not the one that was open when the request began.
	const selectedMessageIdRef = useRef(selectedMessageId);
	const listState = useMessageListState();

	useLayoutEffect(() => {
		selectedMessageIdRef.current = selectedMessageId;
	}, [selectedMessageId]);
	const usesSharedListState = listState !== null;
	const [internalOffset, setInternalOffset] = useState(0);
	const [internalSelectedMessages, setInternalSelectedMessages] = useState<
		Array<{ id: string; read: boolean }>
	>([]);
	const [internalUnreadOnly] = useState(false);
	const [pendingBulkAction, setPendingBulkAction] = useState(false);
	const [emptyingFolder, setEmptyingFolder] = useState(false);
	const [actionError, setActionError] = useState<string | null>(null);
	const [openingMessageId, setOpeningMessageId] = useState<string | null>(null);
	const openingTimer = useRef<number | null>(null);
	const [conversationView] = useConversationView();
	// In two columns the layout menu sits in the reader's header instead.
	const menuInReader = !!useReaderHeaderEnd();
	// Padded like the reader's header, so the button stays put when the layout changes.
	const showsLayoutMenu = !isMobile && !menuInReader;
	const visibleOpeningMessageId = openingMessageId === selectedMessageId ? null : openingMessageId;
	const todayKey = getTodayKey();

	useEffect(() => () => {
		if (openingTimer.current) window.clearTimeout(openingTimer.current);
	}, []);

	const markMessageOpening = useCallback((messageId: string) => {
		setOpeningMessageId(messageId);
		if (openingTimer.current) window.clearTimeout(openingTimer.current);
		openingTimer.current = window.setTimeout(() => setOpeningMessageId(null), 3000);
	}, []);
	const grouped = conversationView && config.folder !== "drafts";
	const offset = listState?.offset ?? internalOffset;
	const setOffset = listState?.setOffset ?? setInternalOffset;
	const selectedMessages = listState?.selectedMessages ?? internalSelectedMessages;
	const setSelectedMessages = listState?.setSelectedMessages ?? setInternalSelectedMessages;
	const unreadOnly = listState?.unreadOnly ?? internalUnreadOnly;
	// The split-view list scrolls continuously; the full-width list is paged.
	const lazy = compact;
	// The plain Inbox is split into Unread and Everything else; searching or filtering shows one list.
	const sectioned = config.folder === "inbox" && !config.folderId && !config.labelId && !unreadOnly && !query.trim();
	const plainInbox = config.folder === "inbox" && !config.folderId && !config.labelId;
	const readFilter = unreadOnly ? "unread" as const : sectioned ? "read" as const : "all" as const;
	const [unreadOpen, setUnreadOpen] = useState(true);
	const [readOpen, setReadOpen] = useState(true);
	/** Everything else has scrolled to the top, so the list header shows it in place of Unread. */
	const [restStuck, setRestStuck] = useState(false);
	const readHeaderRef = useSectionFlash(readOpen, "rest");
	const unreadKey = [selectedMailbox?.id ?? "", grouped].join("\u0000");
	const [unreadPage, setUnreadPage] = useState({ key: unreadKey, offset: 0 });
	const unreadOffset = unreadPage.key === unreadKey ? unreadPage.offset : 0;
	const setUnreadOffset = useCallback((next: number) => setUnreadPage({ key: unreadKey, offset: next }), [unreadKey]);
	const listFilters = {
		query,
		limit: pageSize,
		offset: lazy ? 0 : offset,
		read: readFilter,
		group: grouped ? "thread" as const : undefined,
		labelId: config.labelId,
	};
	useEffect(() => {
		if (!mailboxesLoading || config.folder !== "inbox" || config.folderId) return;
		const rememberedMailbox = localStorage.getItem(SELECTED_MAILBOX_STORAGE_KEY);
		if (!rememberedMailbox) return;
		const params = getMessageQueryParams(config.folder, rememberedMailbox, {
			query,
			limit: pageSize,
			offset: lazy ? 0 : offset,
			read: readFilter,
			group: grouped ? "thread" : undefined,
			labelId: config.labelId,
		});
		void fetchMessageList(params).catch(() => {});
	}, [config.folder, config.folderId, config.labelId, grouped, lazy, mailboxesLoading, offset, query, readFilter]);
	const { messages: firstPage, isLoading, total, messageTotal, limit, updateMessages: updateFirstPage } = useMessages(config.folder, selectedMailbox?.id, listFilters, !mailboxesLoading, config.folderId);
	// Beside the reader, an opened message is read but stays under Unread until the view changes.
	const keptUnreadRef = useRef(new Set<string>());
	useLayoutEffect(() => {
		keptUnreadRef.current.clear();
	}, [unreadKey, unreadOffset, query, sectioned, compact]);
	const { messages: unreadMessages, isLoading: unreadLoading, total: unreadTotal, messageTotal: unreadMessageTotal, updateMessages: updateUnread } = useMessages(config.folder, selectedMailbox?.id, { ...listFilters, read: "unread", offset: unreadOffset }, sectioned && !mailboxesLoading, config.folderId, keptUnreadRef);
	const unreadIdSet = useMemo(() => new Set(sectioned ? unreadMessages.map((message) => message.id) : []), [sectioned, unreadMessages]);
	const keepUnread = useCallback((messageId: string) => {
		if (compact && unreadIdSet.has(messageId)) keptUnreadRef.current.add(messageId);
	}, [compact, unreadIdSet]);
	// Also covers opening by keyboard or auto-advance, not only a click on the row.
	useLayoutEffect(() => {
		if (selectedMessageId) keepUnread(selectedMessageId);
	}, [selectedMessageId, keepUnread]);
	const listLoading = isLoading || (sectioned && unreadLoading);
	// A section with no mail is not shown. Rows kept under Unread do not count for Everything else.
	const unreadEmpty = sectioned && !listLoading && unreadTotal === 0 && unreadMessages.length === 0;
	const restEmpty = sectioned && !listLoading && total <= firstPage.length && firstPage.every((message) => unreadIdSet.has(message.id));
	const inboxEmpty = unreadEmpty && restEmpty;
	/** The list header stands for Everything else: it scrolled to the top, or there is no Unread. */
	const headerIsRest = restStuck || (unreadEmpty && !restEmpty);
	const headerOpen = headerIsRest ? readOpen : unreadOpen;
	const setHeaderOpen = headerIsRest ? setReadOpen : setUnreadOpen;
	const topHeaderRef = useSectionFlash(headerOpen, headerIsRest ? "rest" : "unread");
	const viewKey = [query, selectedMailbox?.id ?? "", config.folder, config.folderId ?? "", config.labelId ?? "", grouped, unreadOnly].join("\u0000");
	const [loadedPages, setLoadedPages] = useState<{ key: string; pages: Record<number, MessageListPageData> }>({ key: viewKey, pages: {} });
	const pages = useMemo(() => lazy && loadedPages.key === viewKey ? loadedPages.pages : {}, [lazy, loadedPages, viewKey]);
	const setPageData = useCallback((index: number, data: MessageListPageData | null) => {
		setLoadedPages((current) => {
			const next = { ...(current.key === viewKey ? current.pages : {}) };
			if (data) next[index] = data;
			else delete next[index];
			return { key: viewKey, pages: next };
		});
	}, [viewKey]);
	/** The loaded rows of the main list (Everything else, when the Inbox is split). */
	const restMessages = useMemo(() => {
		const later = Object.keys(pages).map(Number).sort((a, b) => a - b).flatMap((index) => pages[index].messages);
		return later.length === 0 ? firstPage : [...firstPage, ...later];
	}, [firstPage, pages]);
	/** Every loaded message. A page boundary can briefly repeat a row while pages refetch. */
	const messages = useMemo(() => {
		// A collapsed section is not on screen, so it is not part of select-all.
		const unreadShown = sectioned && unreadOpen ? unreadMessages : [];
		const rest = !sectioned || readOpen ? restMessages : [];
		if (rest === firstPage && unreadShown.length === 0) return rest;
		return Array.from(new Map([...unreadShown, ...rest].map((message) => [message.id, message])).values());
	}, [firstPage, restMessages, sectioned, unreadOpen, readOpen, unreadMessages]);
	const updateMessages = useCallback((updater: (current: Message[]) => Message[]) => {
		updateFirstPage(updater);
		updateUnread(updater);
		for (const page of Object.values(pages)) page.updateMessages(updater);
	}, [updateFirstPage, updateUnread, pages]);
	const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(null);
	const [listScrolled, setListScrolled] = useState(false);
	useEffect(() => {
		if (scrollElement) scrollElement.scrollTop = 0;
	}, [viewKey, scrollElement]);
	const { counts, isLoading: countsLoading } = useMessageCounts(selectedMailbox?.id, !mailboxesLoading);
	const { mailboxes: accessibleMailboxes } = useSelectedMailbox();
	const getPromotionMode = useCallback((message: Message): "show" | "separate" | undefined => counts.promotionModes?.[message.mailboxId ?? ""], [counts.promotionModes]);
	// Only received mail in Inbox or Promotions moves between them, in mailboxes with Promotions on that the user manages.
	const canMovePromotions = useCallback((message: Message) => (config.folder === "promotions" || (config.folder === "inbox" && !config.folderId)) && canMoveCategory({
		mode: counts.promotionModes?.[message.mailboxId ?? ""],
		permission: accessibleMailboxes.find((mailbox) => mailbox.id === message.mailboxId)?.permission,
		direction: message.direction,
		status: message.status,
	}), [accessibleMailboxes, config.folder, config.folderId, counts.promotionModes]);
	// Promotions with every mailbox off is empty by design; say so and point at the setting.
	const promotionsOff = config.folder === "promotions" && !mailboxesLoading && !countsLoading && !hasActivePromotions(counts.promotionModes);
	usePageLoading(mailboxesLoading || listLoading, true);
	const headerIcons = config.headerIcons ?? [];
	const hasActiveFilters = !!query.trim();
	const labelKey = config.labelId ?? config.folderId;
	const folderCount = labelKey
		? counts.customFolders[labelKey]
		: counts.folders[config.folder];
	const titleTotal = folderCount?.total ?? total;
	const titleUnread = folderCount?.unread ?? 0;
	const mailboxAddress = getMailboxAddress(selectedMailbox);
	const currentAccountName = selectedMailbox?.displayName ?? selectedMailbox?.localPart;
	const selectedIds = useMemo(
		() => selectedMessages.map((message) => message.id),
		[selectedMessages],
	);
	const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
	const hasUnreadSelection = selectedMessages.some((message) => !message.read);
	const allVisibleSelected = messages.length > 0 && messages.every((message) => selectedIdSet.has(message.id));
	// In conversation view a row stands for every message of its thread in this
	// folder, so actions and drags carry all of them.
	const expandSelectedIds = useCallback(
		(ids: string[]) =>
			ids.flatMap((id) => getRowMessageIds(messages.find((message) => message.id === id) ?? { id } as Message)),
		[messages],
	);
	const selectedDragIds = useMemo(() => expandSelectedIds(selectedIds), [expandSelectedIds, selectedIds]);

	// A split-layout list keeps this state in MessageSplitLayout, which resets
	// it when the list view changes. Standalone lists (drafts) own it here.
	useEffect(() => {
		if (usesSharedListState) return;
		setOffset(0);
		setSelectedMessages([]);
	}, [usesSharedListState, query, selectedMailbox?.id, config.folder, config.folderId, unreadOnly, grouped, setOffset, setSelectedMessages]);

	const previousOffset = useRef(offset);
	useEffect(() => {
		if (previousOffset.current === offset) return;
		previousOffset.current = offset;
		setSelectedMessages([]);
	}, [offset, setSelectedMessages]);

	useEffect(() => {
		const originalTitle = document.title;
		return () => {
			document.title = originalTitle;
		};
	}, []);

	useEffect(() => {
		if (mailboxesLoading) return;
		document.title = formatEmailPageTitle({
			location: title,
			inbox: config.folder === "inbox" && !config.folderId,
			total: titleTotal,
			unread: titleUnread,
			emailAddress: mailboxAddress,
		});
	}, [title, config.folder, config.folderId, mailboxAddress, mailboxesLoading, titleTotal, titleUnread]);

	useEffect(() => {
		if (listLoading) return;
		setSelectedMessages((current) => {
			const remaining = current.filter((item) => messages.some((message) => message.id === item.id));
			return remaining.length === current.length ? current : remaining;
		});
	}, [messages, listLoading, setSelectedMessages]);

	useEffect(() => {
		if (lazy || isLoading || firstPage.length > 0) return;
		const nextOffset = getEmptyPageOffset(offset, total, limit);
		if (nextOffset === null) return;
		setOffset(nextOffset);
	}, [lazy, isLoading, offset, firstPage.length, total, limit, setOffset]);

	useEffect(() => {
		if (!sectioned || unreadLoading || unreadMessages.length > 0) return;
		const nextOffset = getEmptyPageOffset(unreadOffset, unreadTotal, pageSize);
		if (nextOffset !== null) setUnreadOffset(nextOffset);
	}, [sectioned, unreadLoading, unreadMessages.length, unreadOffset, unreadTotal, setUnreadOffset]);

	const updateSelectedMessage = useCallback((messageId: string, selected: boolean) => {
		const message = messages.find((item) => item.id === messageId);
		if (!message) return;

		setSelectedMessages((current) => {
			if (!selected) return current.filter((item) => item.id !== messageId);
			if (current.some((item) => item.id === messageId)) return current;
			return [...current, { id: message.id, read: message.read && !(message.threadUnread ?? 0), threadMessageIds: message.threadMessageIds }];
		});
	}, [messages, setSelectedMessages]);

	const handleMessageAction = useCallback((messageId: string, action: RowMessageAction) => {
		setActionError(null);
		const affectedIds = expandSelectedIds([messageId]);
		return runBulkMessageAction(affectedIds, action, action !== "read" && action !== "unread").then(() => {
			const currentSelectedMessageId = selectedMessageIdRef.current;
			if (!currentSelectedMessageId || !removesMessageFromFolder(config, action)) return;
			if (!affectedIds.includes(currentSelectedMessageId)) return;
			if (isCurrentMessageRoute(config.hrefPrefix, currentSelectedMessageId)) router.push(config.hrefPrefix);
		}).catch((error) => {
			setActionError(error instanceof PartialDeleteError ? t("actions.error.deleteSkipped") : t("actions.error.update"));
			throw error;
		});
	}, [config, expandSelectedIds, router, t]);

	const handleSnoozeChange = useCallback((messageId: string, snoozed: boolean) => {
		const currentSelectedMessageId = selectedMessageIdRef.current;
		if (!currentSelectedMessageId || messageId !== currentSelectedMessageId) return;
		const removesOpenMessage = snoozed
			? config.folder === "inbox" && !config.folderId
			: config.folder === "snoozed";
		if (removesOpenMessage && isCurrentMessageRoute(config.hrefPrefix, currentSelectedMessageId)) router.push(config.hrefPrefix);
	}, [config.folder, config.folderId, config.hrefPrefix, router]);

	function toggleAllVisible(selected: boolean, rows: Message[] = messages) {
		const visibleIds = new Set(rows.map((message) => message.id));
		setSelectedMessages((current) => {
			if (!selected) {
				return current.filter((message) => !visibleIds.has(message.id));
			}

			const next = new Map(current.map((message) => [message.id, message]));
			for (const message of rows) {
				next.set(message.id, { id: message.id, read: message.read && !(message.threadUnread ?? 0), threadMessageIds: message.threadMessageIds });
			}
			return Array.from(next.values());
		});
	}

	const permanentDeleteFolder = !config.folderId && supportsPermanentDelete(config.folder) ? config.folder : null;
	async function emptyFolder() {
		if (!permanentDeleteFolder || !selectedMailbox?.id) return;
		if (!await confirmDestructive(getEmptyFolderConfirmText(permanentDeleteFolder, titleTotal, t))) return;
		setEmptyingFolder(true);
		try {
			await emptyMessageFolder(selectedMailbox.id, permanentDeleteFolder);
			setOffset(0);
		} catch (error) {
			console.error(error);
			void alertDialog(t("list.emptyFailed", { folder: getPermanentDeleteFolderLabel(permanentDeleteFolder, t) }));
		} finally {
			setEmptyingFolder(false);
		}
	}

	useEffect(() => {
		if (!actionError) return;
		const timer = setTimeout(() => setActionError(null), 6000);
		return () => clearTimeout(timer);
	}, [actionError]);

	async function runSelectedActionReportingErrors(action: BulkMessageAction, folderId?: string) {
		setActionError(null);
		try {
			await runSelectedAction(action, folderId);
		} catch (error) {
			setActionError(error instanceof PartialDeleteError ? t("actions.error.deleteSkipped") : t("actions.error.update"));
		}
	}

	async function runSelectedAction(action: BulkMessageAction, folderId?: string) {
		if (selectedIds.length === 0) return;
		if (action === "folder" && folderId) {
			setPendingBulkAction(true);
			try {
				await Promise.all(expandSelectedIds(selectedIds).map((id) => setConversationLabel(id, folderId, true)));
				setSelectedMessages([]);
			} finally {
				setPendingBulkAction(false);
			}
			return;
		}
		if (action === "delete") {
			const ids = expandSelectedIds(selectedIds);
			if (!await confirmDestructive(getPermanentDeleteConfirmText(ids.length, t))) return;
		}

		setPendingBulkAction(true);
		const previousReadStates = new Map(messages
			.filter((message) => selectedIdSet.has(message.id))
			.map((message) => [message.id, { read: message.read, threadUnread: message.threadUnread }]));
		const previousSelectedRead = new Map(selectedMessages.map((message) => [message.id, message.read]));
		const readValue = action === "read" ? true : action === "unread" ? false : null;
		const countsDelta = readValue === null
			? null
			: messages
				.filter((message) => selectedIdSet.has(message.id))
				.reduce<UnreadDeltas | null>((total, message) => mergeUnreadDeltas(total, unreadDeltas(
					{ folder: config.folder, folderId: config.folderId, mode: getPromotionMode(message), category: message.category },
					getUnreadFlipCount(message, readValue) * (readValue ? -1 : 1),
				)), null);
		if (readValue !== null) {
			updateMessages((current) => current.map((message) =>
				selectedIdSet.has(message.id)
					? { ...message, read: readValue, ...(message.threadMessageIds ? { threadUnread: readValue ? 0 : message.threadMessageIds.length } : {}) }
					: message,
			));
			setSelectedMessages((current) => current.map((message) => ({ ...message, read: readValue })));
			if (countsDelta) dispatchMessageCountsDelta(countsDelta);
		}
		try {
			await runBulkMessageAction(expandSelectedIds(selectedIds), action, true, folderId);
			setSelectedMessages([]);
		} catch (error) {
			if (readValue !== null) {
				// Roll back only the fields this action optimistically changed, and only
				// on the rows it touched; another action must not be clobbered.
				updateMessages((current) => current.map((message) => {
					const previous = previousReadStates.get(message.id);
					if (!previous) return message;
					return {
						...message,
						read: previous.read,
						...(message.threadMessageIds ? { threadUnread: previous.threadUnread } : {}),
					};
				}));
				setSelectedMessages((current) => current.map((message) => {
					const previous = previousSelectedRead.get(message.id);
					return previous === undefined ? message : { ...message, read: previous };
				}));
				if (countsDelta) dispatchMessageCountsDelta(negateUnreadDeltas(countsDelta)!);
			}
			throw error;
		} finally {
			setPendingBulkAction(false);
		}
	}

	const refreshButton = (
		<MessageListRefreshButton
			disabled={mailboxesLoading}
			onError={() => setActionError(t("list.refreshFailed"))}
		/>
	);

	/** A click on a header's empty space opens or closes its section; its buttons and menus keep their own job. */
	function onHeaderClick(event: MouseEvent<HTMLDivElement>, toggle: (next: (current: boolean) => boolean) => void) {
		const target = event.target as Element;
		// Menus render outside the header but their clicks still bubble here.
		if (!event.currentTarget.contains(target) || target.closest("button, input, a")) return;
		toggle((current) => !current);
	}

	const renderRow = (message: Message) => (
		<MessageListRow
			key={message.id}
			message={message}
			config={config}
			selected={selectedIdSet.has(message.id)}
			active={message.id === selectedMessageId}
			opening={message.id === visibleOpeningMessageId}
			onOpening={(messageId) => { keepUnread(messageId); markMessageOpening(messageId); }}
			compact={compact || isMobile}
			currentAccountName={currentAccountName}
			onSelectedChange={updateSelectedMessage}
			onMessageAction={handleMessageAction}
			onSnoozeChange={handleSnoozeChange}
			showCompactRowActions={compactRowActions}
			dragMessageIds={selectedIdSet.has(message.id) ? selectedDragIds : undefined}
			todayKey={todayKey}
			promotionMode={getPromotionMode(message)}
			canMovePromotions={canMovePromotions(message)}
		/>
	);

	function updateRestStuck() {
		const header = readHeaderRef.current;
		setRestStuck(!!scrollElement && !!header && scrollElement.scrollTop > 0 && header.getBoundingClientRect().top <= scrollElement.getBoundingClientRect().top);
	}
	// Rows can load or a section close without a scroll event.
	useLayoutEffect(updateRestStuck);

	/** A row kept under Unread is not repeated under Everything else. */
	const renderRestRow = (message: Message) => unreadIdSet.has(message.id) ? null : renderRow(message);

	const headerMessages = headerIsRest ? restMessages : unreadMessages;
	const restPager = readOpen && <MessageSectionPager offset={offset} shown={firstPage.length} total={total} onOffsetChange={lazy ? undefined : setOffset} disabled={isLoading} />;

	return (
		<div className="flex h-full min-h-0 flex-col">
			<div ref={topHeaderRef} className={`relative z-20 flex h-12 shrink-0 items-center justify-between transition-shadow ${sectioned && !inboxEmpty && !headerOpen ? "border-b border-neutral-200" : ""} ${listScrolled ? "shadow-sm" : ""} ${compact ? "pl-6.5" : "pl-4.5 md:pl-5.5"} ${showsLayoutMenu ? "pr-2" : compact ? "pr-4.5" : "pr-4.5 md:pr-6"} ${sectioned && !inboxEmpty && selectedIds.length === 0 ? "cursor-pointer" : ""}`}
				// Not while rows are ticked: closing the section would drop the selection.
				onClick={sectioned && !inboxEmpty && selectedIds.length === 0 ? (event) => onHeaderClick(event, setHeaderOpen) : undefined}
			>
				{selectedMessageId ? <h2 className="sr-only">{title}</h2> : <h1 className="sr-only">{title}</h1>}
				<div className="flex min-w-0 flex-1 items-center gap-2">
					{!sectioned && (
						<Tooltip label={t("list.selectAll")}>
							<Checkbox
								checked={allVisibleSelected}
								disabled={messages.length === 0}
								onChange={(event) => toggleAllVisible(event.target.checked)}
								className="h-4 w-4 shrink-0 rounded border-neutral-300"
								aria-label={t("list.selectAll")}
							/>
						</Tooltip>
					)}
					{/* The margins below put the first action icon over the row's star. */}
					{sectioned && !inboxEmpty && (
						<MessageSectionToggle
							title={t(headerIsRest ? "list.sectionRest" : "list.sectionUnread")}
							count={compact && headerIsRest && readOpen ? total : undefined}
							showTitle={selectedIds.length === 0 || compact}
							open={headerOpen}
							onToggle={() => setHeaderOpen((current) => !current)}
							messages={headerMessages}
							selectedIds={selectedIdSet}
							// A tick on a closed section opens it, so the selection is visible.
							onSelect={(selected) => { setHeaderOpen(true); toggleAllVisible(selected, headerMessages); }}
							compact={compact || isMobile}
						/>
					)}
					{/* {!compact && refreshButton} */}
					{selectedIds.length > 0 && !compact ? (
						<div className={clsx("flex min-w-0 flex-1", !isMobile && (sectioned ? "ml-3" : "ml-2"))}>
							<BulkMessageToolbar
								selectedCount={selectedIds.length}
								hideSelectedCount
								hasUnreadSelection={hasUnreadSelection}
								onAction={runSelectedActionReportingErrors}
								onClearSelection={() => setSelectedMessages([])}
								pending={pendingBulkAction}
								folder={config.folderId ? undefined : config.folder}
							/>
						</div>
					) : (
						// The plain Inbox is named by its sections; on a narrow list it still needs a title when it has none.
						((!sectioned && !plainInbox) || ((!sectioned || inboxEmpty) && (compact || isMobile))) && (
							// The margin puts the title where a section title sits, with or without the checkbox before it.
							<p aria-hidden="true" className={clsx("flex min-w-0 items-center gap-2 text-base font-medium text-neutral-900", compact || isMobile ? (sectioned ? "ml-8" : "ml-2") : (sectioned ? "ml-9" : "ml-3"))}>
								{config.labelId && <config.icon size={18} weight="fill" aria-hidden="true" className="shrink-0" style={{ color: config.iconColor }} />}
								<span className="truncate">{title}</span>
								{compact && !sectioned && messageTotal > 0 && <span className="text-xs font-normal text-neutral-500">{messageTotal}</span>}
							</p>
						)
					)}
				</div>
				<div className="flex shrink-0 items-center gap-1 pl-2 text-neutral-500">
					{/* Its own box so the divider can tell whether anything is here: the pagers may render nothing. */}
					<div className="peer flex items-center gap-1 empty:hidden">
						{(selectedIds.length === 0 || compact) && (
							<>
								{headerIsRest && !compact && restPager}
								{sectioned && !headerIsRest && !inboxEmpty && unreadOpen && <MessageSectionPager offset={unreadOffset} shown={unreadMessages.length} total={unreadTotal} onOffsetChange={setUnreadOffset} disabled={unreadLoading} />}
								{!compact && !sectioned && !(isLoading && messageTotal === 0) && (
									<span className="text-xs text-neutral-500 whitespace-nowrap">
										{messageTotal === 1 ? t("list.totalOne") : t("list.total", { total: messageTotal })}
									</span>
								)}
								{!lazy && !sectioned && (
									<>
										<Tooltip label={t("list.previousPage")}>
											<Button
												variant="round"
												size="round"
												disabled={offset === 0 || isLoading}
												onClick={() => setOffset(Math.max(offset - limit, 0))}
												aria-label={t("list.previousPage")}
											>
												<ChevronLeft size={18} />
											</Button>
										</Tooltip>
										<Tooltip label={t("list.nextPage")}>
											<Button
												variant="round"
												size="round"
												disabled={offset + firstPage.length >= total || isLoading}
												onClick={() => setOffset(offset + limit)}
												aria-label={t("list.nextPage")}
											>
												<ChevronRight size={18} />
											</Button>
										</Tooltip>
									</>
								)}
							</>
						)}
					</div>
					<ToolbarDivider className="peer-empty:hidden" />
					{selectedIds.length > 0 && !compact && (
						<>
							<span className="whitespace-nowrap text-xs text-neutral-500">{t("common.selectedCount", { count: selectedIds.length })}</span>
							<ToolbarButton label={t("common.clearSelection")} icon={<X size={14} />} onClick={() => setSelectedMessages([])} disabled={pendingBulkAction} />
							<ToolbarDivider />
						</>
					)}
					{refreshButton}
					{(selectedIds.length === 0 || compact) && (
						<>
							{permanentDeleteFolder && (
								<Tooltip label={getEmptyFolderLabel(permanentDeleteFolder, t)}>
									<Button
										type="button"
										variant="round"
										size="round"
										aria-label={getEmptyFolderLabel(permanentDeleteFolder, t)}
										disabled={emptyingFolder || isLoading || total === 0}
										onClick={() => void emptyFolder()}
										className={clsx("gap-1.5 font-medium text-red-600 hover:text-red-700", !compact && "md:w-auto md:px-3")}
									>
										<Trash2 size={18} />
										{!compact && <span className="max-md:hidden">{emptyingFolder ? t("list.emptying") : getEmptyFolderLabel(permanentDeleteFolder, t)}</span>}
									</Button>
								</Tooltip>
							)}
							{!compact && headerIcons.map((Icon, index) => (
								<Icon key={index} className="h-4 w-4" />
							))}
						</>
					)}
					{showsLayoutMenu && (
						<ReadingLayoutMenu />
					)}
				</div>
			</div>

			{actionError && (
				<p role="alert" className="shrink-0 border-b border-red-100 bg-red-50 px-6 py-2 text-sm font-medium text-red-700">
					{actionError}
				</p>
			)}

			<div ref={setScrollElement} onScroll={(event) => { setListScrolled(event.currentTarget.scrollTop > 0); updateRestStuck(); }} className="min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-gutter-stable">
				{config.folder === "inbox" && !config.folderId && !config.labelId && (lazy || offset === 0) && !mailboxesLoading && <DueFollowUps mailboxId={selectedMailbox?.id} />}
				{sectioned && (
					<>
						{unreadOpen && !unreadEmpty && (
							<div className={restEmpty ? undefined : "mb-8"}>
								{unreadMessages.length > 0 && (
									<div role="list" aria-label={t("list.sectionUnread")} className="divide-y divide-neutral-200 border-b border-neutral-200">
										{unreadMessages.map(renderRow)}
									</div>
								)}
							</div>
						)}
						{!unreadEmpty && !restEmpty && (
							<div ref={readHeaderRef} className={`flex h-11 cursor-pointer items-center justify-between gap-2 ${restStuck ? "invisible" : ""} ${compact ? "pl-6.5 pr-4.5" : "pl-4.5 pr-4.5 md:pl-5.5 md:pr-6"}`} onClick={(event) => onHeaderClick(event, setReadOpen)}>
								<MessageSectionToggle
									title={t("list.sectionRest")}
									count={compact && readOpen ? total : undefined}
									open={readOpen}
									onToggle={() => setReadOpen((current) => !current)}
									messages={restMessages}
									selectedIds={selectedIdSet}
									onSelect={(selected) => { setReadOpen(true); toggleAllVisible(selected, restMessages); }}
									compact={compact || isMobile}
								/>
								{!compact && restPager}
							</div>
						)}
					</>
				)}
				{(!sectioned || readOpen) && (
					<div role="list" aria-label={title} className="divide-y divide-neutral-200">
						{lazy ? (
							<MessageListPages
								key={viewKey}
								query={{ folder: config.folder, mailboxId: selectedMailbox?.id, folderId: config.folderId, filters: listFilters, enabled: !mailboxesLoading }}
								pageSize={pageSize}
								total={total}
								firstPage={firstPage}
								pages={pages}
								onPageData={setPageData}
								selectedIds={selectedIdSet}
								scrollElement={scrollElement}
								renderRow={renderRestRow}
							/>
						) : restMessages.map(renderRestRow)}
					</div>
				)}
				{listLoading && messages.length === 0 && <MessageListSkeleton compact={compact || isMobile} />}
				{!listLoading && messages.length === 0 && promotionsOff && (
					<p className="px-6 py-4 text-sm text-neutral-500">
						{t("folder.empty.promotionsOff")}{" "}
						<Link href="?settings=inbox" className="font-medium text-blue-700 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
							{t("folder.empty.promotionsOffLink")}
						</Link>
					</p>
				)}
				{inboxEmpty && (
					<EmptyState className="flex flex-col items-center gap-3 px-6 py-16">
						<MailOpen size={40} aria-hidden="true" />
						<p>{config.emptyTextKey ? t(config.emptyTextKey) : config.emptyText}</p>
					</EmptyState>
				)}
				{!listLoading && messages.length === 0 && !promotionsOff && !sectioned && (
					<p className="px-6 py-4 text-sm text-neutral-500">
						{hasActiveFilters ? t("list.noMatch") : config.emptyTextKey ? t(config.emptyTextKey) : config.emptyText}
					</p>
				)}
			</div>
		</div>
	);
}
