
'use client';

import { RefObject } from 'react';
import { MessageItem } from '@/types/chats';

type MessageComposerProps = {
  locked: boolean;
  lockMessage: string;
  replyingTo: MessageItem | null;
  currentUserId?: string;
  onCancelReply: () => void;
  messageText: string;
  onMessageTextChange: (val: string) => void;
  onSendMessage: () => void;
  sending: boolean;
  uploading: boolean;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onFileSelected: (file: File) => void;
};

function ComposerIcon({
  name,
  className = 'h-5 w-5',
}: {
  name: 'attachment' | 'send' | 'close' | 'lock';
  className?: string;
}) {
  const paths = {
    attachment: (
      <path
        d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.9-9.9a4 4 0 0 1 5.66 5.66l-9.9 9.9a2 2 0 0 1-2.83-2.83l8.49-8.49"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
    send: (
      <path
        d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
    close: (
      <path
        d="m6 6 12 12M18 6 6 18"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
    lock: (
      <>
        <rect x="4" y="10" width="16" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" strokeLinecap="round" />
      </>
    ),
  };

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className={className}
    >
      {paths[name]}
    </svg>
  );
}

export function MessageComposer({
  locked,
  lockMessage,
  replyingTo,
  currentUserId,
  onCancelReply,
  messageText,
  onMessageTextChange,
  onSendMessage,
  sending,
  uploading,
  fileInputRef,
  onFileSelected,
}: MessageComposerProps) {
  if (locked) {
    return (
      <div className="shrink-0 border-t border-slate-200 bg-white p-3 sm:p-4">
        <div className="mx-auto flex max-w-3xl items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0b1e5b]/5 text-[#0b1e5b]">
            <ComposerIcon name="lock" className="h-4 w-4" />
          </div>
          <p className="text-xs font-semibold leading-5 text-slate-500 sm:text-sm">
            {lockMessage}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="shrink-0 border-t border-slate-100 bg-white">
      {/* Reply preview */}
      {replyingTo && (
        <div className="px-3 pt-3 sm:px-5">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
            <div className="min-w-0 flex-1 border-l-[3px] border-[#0b1e5b] pl-3">
              <p className="text-[11px] font-extrabold text-[#0b1e5b]">
                Replying to{' '}
                {replyingTo.sender_id === currentUserId
                  ? 'yourself'
                  : replyingTo.sender?.username || 'User'}
              </p>
              <p className="mt-1 truncate text-xs text-slate-500">
                {replyingTo.content || 'Attachment'}
              </p>
            </div>

            <button
              type="button"
              onClick={onCancelReply}
              aria-label="Cancel reply"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white hover:text-slate-700"
            >
              <ComposerIcon name="close" className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Composer */}
      <div className="px-3 py-3 sm:px-5 sm:py-4">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onFileSelected(f);
            e.target.value = '';
          }}
        />

        <div className="mx-auto flex max-w-4xl items-end gap-2 rounded-[20px] border border-slate-200 bg-slate-50 p-2 shadow-sm transition focus-within:border-[#0b1e5b]/30 focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(11,30,91,0.05)]">
          {/* Attachment */}
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach image"
            title="Attach image"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-white hover:text-[#0b1e5b] disabled:cursor-wait disabled:opacity-50"
          >
            {uploading ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-[#0b1e5b]" />
            ) : (
              <ComposerIcon name="attachment" className="h-[19px] w-[19px]" />
            )}
          </button>

          {/* Input */}
          <input
            type="text"
            value={messageText}
            disabled={sending}
            onChange={(e) => onMessageTextChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                onSendMessage();
              }
            }}
            placeholder="Write a message..."
            className="min-h-10 flex-1 bg-transparent px-1.5 py-2.5 text-sm font-medium text-[#0b1e5b] outline-none placeholder:text-slate-400 disabled:opacity-60"
          />

          {/* Send */}
          <button
            type="button"
            disabled={sending || !messageText.trim()}
            onClick={onSendMessage}
            aria-label="Send message"
            className="flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0b1e5b] px-3.5 text-white transition hover:bg-[#162d78] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 sm:px-4"
          >
            {sending ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            ) : (
              <ComposerIcon name="send" className="h-[17px] w-[17px]" />
            )}
            <span className="hidden text-xs font-bold sm:inline">
              {sending ? 'Sending' : 'Send'}
            </span>
          </button>
        </div>

        <p className="mx-auto mt-2 max-w-4xl px-1 text-[10px] font-medium text-slate-400">
          Keep all transaction communication inside AccMarket for your protection.
        </p>
      </div>
    </div>
  );
}
