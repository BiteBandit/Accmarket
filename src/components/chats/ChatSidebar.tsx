'use client';

import { useMemo, useState } from 'react';
import { ConversationItem, formatChatListTime } from '@/types/chats';

type ChatSidebarProps = {
  conversations: ConversationItem[];
  currentUserId?: string;
  activeChatId: string | null;
  mobileChatOpen: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectMode: boolean;
  selectedIds: Set<string>;
  onToggleSelectMode: () => void;
  onDeleteSelected: () => void;
  onSelectConversation: (conv: ConversationItem) => void;
};

export function TrustBadge({ score }: { score?: number | null }) {
  if (!score || score < 85 || score > 100) return null;

  return (
    <span
      title={`Verified Trust Score: ${score}%`}
      aria-label={`Verified, trust score ${score}%`}
      className="inline-flex shrink-0 text-[#2878E8]"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-[15px] w-[15px]"
        fill="currentColor"
      >
        <path d="M12 1.8 14.6 4l3.4-.2.9 3.3 2.9 1.8-1.1 3.2 1.1 3.2-2.9 1.8-.9 3.3-3.4-.2L12 22.2 9.4 20l-3.4.2-.9-3.3-2.9-1.8 1.1-3.2-1.1-3.2 2.9-1.8.9-3.3L9.4 4 12 1.8Z" />
        <path
          d="m8.6 12.2 2.3 2.3 4.5-4.7"
          fill="none"
          stroke="#fff"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function Icon({
  d,
  className = 'h-5 w-5',
  stroke = 1.8,
}: {
  d: string;
  className?: string;
  stroke?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5.5 12.5L21 21',
  close: 'M6 6l12 12M18 6 6 18',
  trash: 'M4 7h16M9 7V4.5h6V7m-8 0 1 13h8l1-13M10 11v5m4-5v5',
  check: 'm5 12.5 4.2 4.2L19 7',
  chat: 'M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3 21l1.9-5.2A8.5 8.5 0 1 1 21 11.5Z',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5Z',
  shield: 'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z',
};

export function ChatSidebar({
  conversations,
  currentUserId,
  activeChatId,
  mobileChatOpen,
  searchQuery,
  onSearchChange,
  selectMode,
  selectedIds,
  onToggleSelectMode,
  onDeleteSelected,
  onSelectConversation,
}: ChatSidebarProps) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const getUnread = (conv: ConversationItem) =>
    (conv.messages || []).filter(
      (m) =>
        m.is_read === false &&
        m.sender_id !== currentUserId &&
        conv.id !== activeChatId
    ).length;

  const unreadChats = useMemo(
    () => conversations.filter((c) => getUnread(c) > 0).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conversations, currentUserId, activeChatId]
  );

  const visible = useMemo(
    () =>
      filter === 'unread'
        ? conversations.filter((c) => getUnread(c) > 0)
        : conversations,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conversations, filter, currentUserId, activeChatId]
  );

  const isSearching = searchQuery.trim().length > 0;

  return (
    <aside
      className={`flex h-full w-full shrink-0 flex-col overflow-hidden bg-white
        md:w-[380px] lg:w-[400px] xl:w-[420px]
        md:border-r md:border-[#E8EDF4]
        ${mobileChatOpen ? 'hidden md:flex' : 'flex'}`}
    >
      {/* HEADER */}
      <div className="shrink-0 border-b border-[#EDF1F5] px-5 pb-4 pt-5 sm:px-6">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-[23px] font-bold tracking-[-0.7px] text-[#102347]">
                Messages
              </h1>

              {conversations.length > 0 && (
                <span className="rounded-md bg-[#F0F4FA] px-2 py-0.5 text-[11px] font-semibold text-[#61738F]">
                  {conversations.length}
                </span>
              )}
            </div>

            <p className="mt-1 text-[12.5px] text-[#8290A5]">
              Your marketplace conversations
            </p>
          </div>

          <button
            type="button"
            onClick={onToggleSelectMode}
            aria-label={selectMode ? 'Exit selection mode' : 'Select conversations'}
            className={`flex h-10 items-center gap-2 rounded-xl px-3 text-[13px] font-semibold
              transition-all duration-200
              ${
                selectMode
                  ? 'bg-[#102B60] text-white shadow-sm'
                  : 'border border-[#E6EAF0] bg-white text-[#425675] hover:border-[#CBD5E4] hover:bg-[#F7F9FC]'
              }`}
          >
            {selectMode ? (
              <>
                <Icon d={ICONS.close} className="h-4 w-4" />
                Done
              </>
            ) : (
              <>
                <Icon d={ICONS.check} className="h-4 w-4" />
                Select
              </>
            )}
          </button>
        </div>

        {/* SEARCH */}
        <div className="mt-5">
          <div
            className="group flex h-[46px] items-center gap-3 rounded-xl border border-[#E6EAF0]
              bg-[#F8FAFC] px-3.5 transition-all duration-200
              focus-within:border-[#A8BBDD] focus-within:bg-white focus-within:ring-[3px] focus-within:ring-[#173B7A]/[0.06]"
          >
            <Icon
              d={ICONS.search}
              className="h-[18px] w-[18px] shrink-0 text-[#91A0B4] transition-colors group-focus-within:text-[#244B86]"
            />

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search conversations..."
              aria-label="Search conversations"
              className="min-w-0 flex-1 bg-transparent text-[13.5px] text-[#172B4D]
                placeholder:text-[#9AA6B6] outline-none"
            />

            {isSearching && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#8795A7]
                  hover:bg-[#E9EEF5] hover:text-[#334968]"
              >
                <Icon d={ICONS.close} className="h-4 w-4" stroke={2.2} />
              </button>
            )}
          </div>
        </div>

        {/* FILTERS */}
        <div className="mt-4 flex items-center gap-2">
          {(['all', 'unread'] as const).map((key) => {
            const isActive = filter === key;

            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`inline-flex h-[34px] items-center gap-1.5 rounded-lg px-3.5
                  text-[12.5px] font-semibold transition-all duration-200
                  ${
                    isActive
                      ? 'bg-[#102B60] text-white shadow-[0_2px_5px_rgba(16,43,96,0.12)]'
                      : 'border border-[#E8EDF3] bg-white text-[#687B96] hover:bg-[#F7F9FC]'
                  }`}
              >
                {key === 'all' ? 'All chats' : 'Unread'}

                {key === 'unread' && unreadChats > 0 && (
                  <span
                    className={`flex h-[18px] min-w-[18px] items-center justify-center rounded-full
                      px-1 text-[10px] font-bold
                      ${
                        isActive
                          ? 'bg-white/15 text-white'
                          : 'bg-[#EAF1FA] text-[#31568A]'
                      }`}
                  >
                    {unreadChats}
                  </span>
                )}
              </button>
            );
          })}

          <div className="ml-auto hidden items-center gap-1.5 sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-[#20B47A]" />
            <span className="text-[11px] font-medium text-[#94A1B3]">
              Secure inbox
            </span>
          </div>
        </div>
      </div>

      {/* SELECTION TOOLBAR */}
      {selectMode && (
        <div className="flex shrink-0 items-center justify-between border-b border-[#E9EDF3] bg-[#F6F8FB] px-5 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E8EEF8] text-[#244B86]"
            >
              <Icon d={ICONS.check} className="h-4 w-4" stroke={2.2} />
            </div>

            <div>
              <p className="text-[12.5px] font-semibold text-[#203653]">
                {selectedIds.size > 0
                  ? `${selectedIds.size} selected`
                  : 'Select conversations'}
              </p>
              <p className="text-[10.5px] text-[#8A97A9]">
                Completed or cancelled only
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={selectedIds.size === 0}
            onClick={onDeleteSelected}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#FFF0F2] px-3
              text-[12px] font-semibold text-[#D53952] transition-colors
              hover:bg-[#FFE3E8] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Icon d={ICONS.trash} className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>
      )}

      {/* CONVERSATION LIST */}
      <nav
        aria-label="Conversations"
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain"
      >
        {visible.length === 0 ? (
          <div className="flex h-full min-h-[300px] flex-col items-center justify-center px-8 text-center">
            <div className="mb-4 flex h-[62px] w-[62px] items-center justify-center rounded-2xl border border-[#E8EDF3] bg-[#F7F9FC] text-[#96A4B7]">
              <Icon
                d={isSearching ? ICONS.search : ICONS.chat}
                className="h-6 w-6"
                stroke={1.6}
              />
            </div>

            <h3 className="text-[14px] font-semibold text-[#253A58]">
              {isSearching
                ? 'No conversations found'
                : filter === 'unread'
                  ? 'All caught up'
                  : 'Your inbox is empty'}
            </h3>

            <p className="mt-1.5 max-w-[230px] text-[12px] leading-5 text-[#8B98A9]">
              {isSearching
                ? 'Try another username or search term.'
                : filter === 'unread'
                  ? 'There are no unread messages at the moment.'
                  : 'Your buyer and seller conversations will appear here.'}
            </p>
          </div>
        ) : (
          <ul className="py-1.5">
            {visible.map((conv) => {
              const isAdmin = currentUserId === conv.admin_id;

              const partner = isAdmin
                ? conv.buyer
                : currentUserId === conv.buyer_id
                  ? conv.seller
                  : conv.buyer;

              const unreadCount = getUnread(conv);
              const hasUnread = unreadCount > 0;
              const isActive = conv.id === activeChatId;
              const isChecked = selectedIds.has(conv.id);

              const deletable =
                conv.status === 'cancelled' || conv.status === 'completed';

              return (
                <li key={conv.id} className="px-2 sm:px-2.5">
                  <div
                    className={`group relative flex items-center rounded-xl transition-all duration-150
                      ${
                        isActive
                          ? 'bg-[#F0F4FA]'
                          : 'hover:bg-[#F8FAFC] active:bg-[#F1F4F8]'
                      }
                      ${isChecked ? 'bg-[#F1F5FC]' : ''}`}
                  >
                    {/* SELECTION CHECKBOX */}
                    {selectMode && (
                      <label
                        className={`flex shrink-0 items-center justify-center pl-3
                          ${deletable ? 'cursor-pointer' : 'cursor-not-allowed opacity-40'}`}
                        title={
                          deletable
                            ? 'Select conversation'
                            : 'Only completed or cancelled conversations can be deleted'
                        }
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={!deletable}
                          onChange={() => onSelectConversation(conv)}
                          className="peer sr-only"
                        />

                        <span
                          className={`flex h-[19px] w-[19px] items-center justify-center rounded-[6px]
                            border transition-all
                            ${
                              isChecked
                                ? 'border-[#234B88] bg-[#234B88] text-white'
                                : 'border-[#CFD8E4] bg-white peer-hover:border-[#91A7C6]'
                            }`}
                        >
                          {isChecked && (
                            <Icon
                              d={ICONS.check}
                              className="h-3 w-3"
                              stroke={2.8}
                            />
                          )}
                        </span>
                      </label>
                    )}

                    {/* CHAT ROW */}
                    <button
                      type="button"
                      onClick={() => onSelectConversation(conv)}
                      aria-current={isActive ? 'true' : undefined}
                      className={`flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left
                        ${selectMode ? 'pl-2' : ''}
                      `}
                    >
                      {/* AVATAR */}
                      <div className="relative shrink-0">
                        <img
                          src={
                            partner?.avatar_url ||
                            `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                              partner?.username || 'user'
                            )}`
                          }
                          alt=""
                          loading="lazy"
                          className={`h-[46px] w-[46px] rounded-full border border-[#EDF0F4]
                            bg-[#F1F4F8] object-cover sm:h-[48px] sm:w-[48px]
                            ${hasUnread ? 'ring-2 ring-[#DCEEE8] ring-offset-1' : ''}`}
                        />

                        {hasUnread && (
                          <span
                            className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white
                              bg-[#19A879]"
                          />
                        )}
                      </div>

                      {/* MESSAGE DETAILS */}
                      <div
                        className={`min-w-0 flex-1 border-b border-[#F0F2F6] py-0.5
                          ${isActive ? 'border-transparent' : ''}`}
                      >
                        {/* NAME + TIME */}
                        <div className="flex min-w-0 items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span
                              className={`truncate text-[13.5px] tracking-[-0.1px]
                                ${
                                  hasUnread
                                    ? 'font-bold text-[#142744]'
                                    : 'font-semibold text-[#283C58]'
                                }`}
                            >
                              {partner?.username || 'User'}
                            </span>

                            <TrustBadge score={partner?.trust_score} />

                            {isAdmin && (
                              <span className="shrink-0 rounded-md border border-[#E5EAF1] bg-[#F6F8FB] px-1.5 py-[2px] text-[9px] font-semibold uppercase tracking-[0.3px] text-[#78889F]">
                                Staff
                              </span>
                            )}
                          </div>

                          <time
                            className={`shrink-0 text-[10.5px]
                              ${
                                hasUnread
                                  ? 'font-semibold text-[#15966A]'
                                  : 'text-[#98A3B3]'
                              }`}
                          >
                            {formatChatListTime(conv.updated_at)}
                          </time>
                        </div>

                        {/* MESSAGE PREVIEW + UNREAD COUNT */}
                        <div className="mt-1 flex min-w-0 items-center justify-between gap-2">
                          <p
                            className={`min-w-0 flex-1 truncate text-[12px] leading-[18px]
                              ${
                                hasUnread
                                  ? 'font-medium text-[#425675]'
                                  : 'text-[#8A97A8]'
                              }`}
                          >
                            {conv.last_message || 'Start a conversation'}
                          </p>

                          {hasUnread && !selectMode && (
                            <span
                              className="flex h-[19px] min-w-[19px] shrink-0 items-center justify-center
                                rounded-full bg-[#15966A] px-1 text-[10px] font-bold text-white"
                            >
                              {unreadCount > 99 ? '99+' : unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      {/* FOOTER */}
      <div className="flex shrink-0 items-center justify-center gap-2 border-t border-[#EDF1F5] bg-white px-4 py-3.5">
        <Icon d={ICONS.shield} className="h-[14px] w-[14px] text-[#7991B3]" />
        <span className="text-[10.5px] font-medium tracking-[0.1px] text-[#94A1B2]">
          Secure marketplace messaging
        </span>
      </div>
    </aside>
  );
}