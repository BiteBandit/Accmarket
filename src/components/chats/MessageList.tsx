
'use client';

import { RefObject } from 'react';
import { MessageItem, formatMessageTime } from '@/types/chats';
import { TrustBadge } from './ChatSidebar';

type MessageListProps = {
  messages: MessageItem[];
  currentUserId?: string;
  status: string;
  onReplyMessage: (msg: MessageItem) => void;
  onDeleteMessage: (msg: MessageItem) => void;
  messagesEndRef: RefObject<HTMLDivElement | null>;
};

function MessageIcon({
  name,
}: {
  name: 'shield' | 'alert' | 'check' | 'reply' | 'trash' | 'file';
}) {
  const icons = {
    shield: (
      <path
        d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
    alert: (
      <>
        <path d="M12 9v4m0 3h.01" strokeLinecap="round" />
        <path
          d="M10.3 3.8 2.9 17a2 2 0 0 0 1.75 3h14.7a2 2 0 0 0 1.75-3L13.7 3.8a2 2 0 0 0-3.4 0Z"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </>
    ),
    check: (
      <path
        d="m5 12 4 4L19 6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
    reply: (
      <path
        d="M9 17 4 12l5-5m-5 5h10a6 6 0 0 1 6 6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
    trash: (
      <path
        d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
    file: (
      <path
        d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Zm0 0v6h6M8 13h8m-8 4h8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  };

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      className="h-4 w-4"
    >
      {icons[name]}
    </svg>
  );
}

export function MessageList({
  messages,
  currentUserId,
  status,
  onReplyMessage,
  onDeleteMessage,
  messagesEndRef,
}: MessageListProps) {
  const isClosed = ['cancelled', 'completed'].includes(status);

  return (
    <div className="relative flex-1 overflow-y-auto bg-[#f7f8fb] px-3 py-5 sm:px-6 sm:py-6">
      {/* Chat background pattern */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.025]"
        style={{
          backgroundImage:
            'radial-gradient(#0b1e5b 0.7px, transparent 0.7px)',
          backgroundSize: '22px 22px',
        }}
      />

      <div className="relative mx-auto flex w-full max-w-4xl flex-col gap-4">
        {/* Safety notice */}
        {status === 'active' && (
          <div className="overflow-hidden rounded-2xl border border-amber-200/80 bg-white shadow-sm">
            <div className="flex items-start gap-3 p-3.5 sm:p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <MessageIcon name="shield" />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold text-[#0b1e5b]">
                  Protected transaction
                </p>
                <p className="mt-1 text-[11px] leading-5 text-slate-500 sm:text-xs">
                  Keep your discussions and payments inside AccMarket. Off-platform
                  deals are not protected by escrow.
                </p>
              </div>

              <span className="mt-1 flex h-2 w-2 shrink-0 rounded-full bg-amber-400" />
            </div>
          </div>
        )}

        {/* Messages */}
        {messages.map((msg) => {
          if (msg.type === 'system') {
            const isAlert =
              msg.content.includes('DISPUTE') ||
              msg.content.includes('CANCELLED') ||
              msg.content.includes('⚠️') ||
              msg.content.includes('❌');

            return (
              <div key={msg.id} className="flex justify-center py-1">
                <div
                  className={`flex max-w-[90%] items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 shadow-sm sm:max-w-[75%] ${
                    isAlert
                      ? 'border-rose-200 bg-white text-rose-700'
                      : 'border-emerald-100 bg-white text-emerald-700'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                      isAlert ? 'bg-rose-50' : 'bg-emerald-50'
                    }`}
                  >
                    <MessageIcon name={isAlert ? 'alert' : 'check'} />
                  </div>
                  <p className="whitespace-pre-line text-center text-[11px] font-semibold leading-5">
                    {msg.content}
                  </p>
                </div>
              </div>
            );
          }

          const isMe = msg.sender_id === currentUserId;

          const canDelete =
            isMe &&
            msg.type !== 'deleted' &&
            !['disputed', 'cancelled', 'completed'].includes(status);

          return (
            <div
              key={msg.id}
              className={`group flex w-full flex-col ${
                isMe ? 'items-end' : 'items-start'
              }`}
            >
              {/* Sender */}
              {!isMe && (
                <div className="mb-1.5 flex items-center gap-1.5 px-2">
                  <span className="text-[11px] font-extrabold text-slate-600">
                    {msg.sender?.username || 'User'}
                  </span>
                  {msg.sender && (
                    <TrustBadge score={msg.sender.trust_score} />
                  )}
                </div>
              )}

              {/* Bubble */}
              <div
                onDoubleClick={() => {
                  if (!isClosed && msg.type !== 'deleted') {
                    onReplyMessage(msg);
                  }
                }}
                className={`relative max-w-[88%] overflow-hidden rounded-[20px] px-3.5 py-3 shadow-sm transition sm:max-w-[75%] ${
                  isMe
                    ? 'rounded-br-[5px] bg-[#0b1e5b] text-white shadow-blue-900/5'
                    : 'rounded-bl-[5px] border border-slate-200/80 bg-white text-[#111827]'
                }`}
              >
                {/* Reply context */}
                {msg.reply_to_id && (
                  <div
                    className={`mb-2 overflow-hidden rounded-xl border-l-[3px] px-3 py-2 ${
                      isMe
                        ? 'border-blue-300/60 bg-white/10'
                        : 'border-[#0b1e5b]/40 bg-slate-50'
                    }`}
                  >
                    <p
                      className={`text-[10px] font-extrabold ${
                        isMe ? 'text-blue-200' : 'text-[#0b1e5b]'
                      }`}
                    >
                      {msg.reply_to?.sender_id === currentUserId
                        ? 'You'
                        : msg.reply_to?.sender?.username || 'User'}
                    </p>
                    <p
                      className={`mt-0.5 line-clamp-2 text-[11px] ${
                        isMe ? 'text-white/65' : 'text-slate-500'
                      }`}
                    >
                      {msg.reply_to?.content || 'Original message'}
                    </p>
                  </div>
                )}

                {/* Content */}
                {msg.type === 'deleted' ? (
                  <div className="flex items-center gap-1.5 text-xs italic opacity-65">
                    <MessageIcon name="trash" />
                    <p>{msg.content}</p>
                  </div>
                ) : msg.type === 'image' ? (
                  <div className="space-y-1.5">
                    <a
                      href={msg.content}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block overflow-hidden rounded-xl"
                    >
                      <img
                        src={msg.content}
                        alt="Message attachment"
                        loading="lazy"
                        className="max-h-[320px] min-h-[80px] w-full cursor-zoom-in rounded-xl object-contain sm:max-w-[340px]"
                      />
                    </a>
                  </div>
                ) : msg.type === 'file' ? (
                  <a
                    href={msg.content}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`flex items-center gap-3 rounded-xl p-3 transition ${
                      isMe
                        ? 'bg-white/10 hover:bg-white/15'
                        : 'bg-slate-50 hover:bg-slate-100'
                    }`}
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        isMe
                          ? 'bg-white/10 text-white'
                          : 'bg-[#0b1e5b]/5 text-[#0b1e5b]'
                      }`}
                    >
                      <MessageIcon name="file" />
                    </div>

                    <div className="min-w-0">
                      <p className="max-w-[200px] truncate text-xs font-bold">
                        {msg.file_name || 'Download attachment'}
                      </p>
                      <p
                        className={`mt-0.5 text-[10px] ${
                          isMe ? 'text-blue-200' : 'text-slate-400'
                        }`}
                      >
                        Attached file · Open
                      </p>
                    </div>
                  </a>
                ) : (
                  <p className="whitespace-pre-wrap break-words text-[13px] leading-[1.65] sm:text-sm">
                    {msg.content}
                  </p>
                )}

                {/* Timestamp / read receipts */}
                <div
                  className={`mt-2 flex items-center justify-end gap-1.5 text-[9px] font-medium ${
                    isMe ? 'text-blue-200/70' : 'text-slate-400'
                  }`}
                >
                  <span>{formatMessageTime(msg.created_at)}</span>

                  {isMe && (
                    <span
                      className={`font-bold tracking-[-2px] ${
                        msg.is_read ? 'text-sky-300' : 'opacity-70'
                      }`}
                      title={msg.is_read ? 'Read' : 'Sent'}
                    >
                      {msg.is_read ? '✓✓' : '✓'}
                    </span>
                  )}
                </div>
              </div>

              {/* Message actions */}
              {!isClosed && msg.type !== 'deleted' && (
                <div className="mt-1 flex items-center gap-1 px-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => onReplyMessage(msg)}
                    className="flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold text-slate-400 transition hover:bg-white hover:text-[#0b1e5b]"
                    title="Reply to message"
                  >
                    <MessageIcon name="reply" />
                    Reply
                  </button>

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => onDeleteMessage(msg)}
                      className="flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      title="Delete message"
                    >
                      <MessageIcon name="trash" />
                      Delete
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Empty chat */}
        {messages.length === 0 && (
          <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-200 bg-white text-[#0b1e5b] shadow-sm">
              <svg viewBox="0 0 24 24" fill="none" className="h-7 w-7">
                <path
                  d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 8.5 8.5 0 0 1-4.1-1.05L3 20l1.05-5.4A8.5 8.5 0 1 1 21 11.5Z"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            <h3 className="mt-4 text-sm font-extrabold text-[#0b1e5b]">
              Start the conversation
            </h3>
            <p className="mt-1 max-w-xs text-xs leading-5 text-slate-400">
              Send a message to keep your transaction moving safely.
            </p>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>
    </div>
  );
}
