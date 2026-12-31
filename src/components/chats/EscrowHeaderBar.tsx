'use client';

import Link from 'next/link';
import {
  ConversationItem,
  PLATFORM_LOGOS,
  ProfileLite,
  formatPresence,
} from '@/types/chats';
import { TrustBadge } from './ChatSidebar';

type EscrowHeaderBarProps = {
  chat: ConversationItem;
  partnerProfile?: ProfileLite | null;
  isBuyer?: boolean;
  isSeller?: boolean;
  isAssignedAdmin?: boolean;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onBackToList: () => void;
  onConfirmDelivery: () => void;
  isConfirmingDelivery: boolean;
  onReleaseFunds: () => void;
  isReleasingFunds: boolean;
  onCancelDeal: () => void;
  onOpenDispute: () => void;
  onAdminResolution: (action: 'refund' | 'release') => void;
};

function ActionIcon({
  name,
  className = 'h-4 w-4',
}: {
  name: 'delivery' | 'release' | 'cancel' | 'dispute' | 'refund' | 'menu' | 'listing';
  className?: string;
}) {
  const paths: Record<string, React.ReactNode> = {
    delivery: (
      <>
        <path d="M3 12.5 8.5 18 21 5" />
      </>
    ),
    release: (
      <>
        <rect x="3" y="6" width="18" height="13" rx="2.5" />
        <path d="M7 10h10M7 15h4" />
      </>
    ),
    cancel: (
      <>
        <path d="M18 6 6 18M6 6l12 12" />
      </>
    ),
    dispute: (
      <>
        <path d="M12 3 22 20H2L12 3Z" />
        <path d="M12 9v4m0 3h.01" />
      </>
    ),
    refund: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7" />
        <path d="M3 4v5h5" />
        <path d="M12 8v8m-3-2 3 2 3-2" />
      </>
    ),
    menu: (
      <>
        <path d="m7 10 5 5 5-5" />
      </>
    ),
    listing: (
      <>
        <path d="M14 3h7v7m0-7-9 9" />
        <path d="M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6" />
      </>
    ),
  };

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {paths[name]}
    </svg>
  );
}

function EscrowStep({
  number,
  label,
  completed,
  active,
}: {
  number: number;
  label: string;
  completed: boolean;
  active: boolean;
}) {
  return (
    <div className="flex items-center gap-2 min-w-0">
      <div
        className={`h-[25px] w-[25px] shrink-0 rounded-full flex items-center justify-center
          text-[10px] font-extrabold transition-colors
          ${
            completed
              ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-100'
              : active
              ? 'bg-[#0b1e5b] text-white shadow-sm shadow-blue-100'
              : 'bg-[#f1f4f8] text-[#9aa4b2]'
          }`}
      >
        {completed ? '✓' : number}
      </div>

      <span
        className={`text-[10px] sm:text-[11px] font-bold whitespace-nowrap
          ${
            completed
              ? 'text-emerald-600'
              : active
              ? 'text-[#0b1e5b]'
              : 'text-[#a0a9b7]'
          }`}
      >
        {label}
      </span>
    </div>
  );
}

export function EscrowHeaderBar({
  chat,
  partnerProfile,
  isBuyer,
  isSeller,
  isAssignedAdmin,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onBackToList,
  onConfirmDelivery,
  isConfirmingDelivery,
  onReleaseFunds,
  isReleasingFunds,
  onCancelDeal,
  onOpenDispute,
  onAdminResolution,
}: EscrowHeaderBarProps) {
  const presence = formatPresence(partnerProfile);
  const platformKey = (chat.product_name || '').toLowerCase().trim();
  const productLogo = PLATFORM_LOGOS[platformKey] || '/images/default-platform.png';
  const step = chat.escrow_step || 1;
  const status = chat.status || 'active';

  const isCompleted = status === 'completed';
  const isCancelled = status === 'cancelled';
  const isDisputed = status === 'disputed';

  const stage = isCompleted ? 3 : isCancelled ? 0 : step;

  const statusConfig = isCompleted
    ? {
        label: 'Transaction completed',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-100',
        dot: 'bg-emerald-500',
      }
    : isCancelled
    ? {
        label: 'Transaction cancelled',
        className: 'bg-slate-100 text-slate-600 border-slate-200',
        dot: 'bg-slate-400',
      }
    : isDisputed
    ? {
        label: 'Dispute in progress',
        className: 'bg-rose-50 text-rose-700 border-rose-100',
        dot: 'bg-rose-500',
      }
    : {
        label: 'Funds secured in escrow',
        className: 'bg-blue-50 text-blue-700 border-blue-100',
        dot: 'bg-blue-500',
      };

  return (
    <>
      {/* TOP CHAT HEADER */}
      <header className="relative z-20 shrink-0 bg-white border-b border-[#edf0f5]">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5">
          {/* User profile */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBackToList}
              className="md:hidden h-9 w-9 flex items-center justify-center
                rounded-xl border border-[#e8edf3] text-[#64748b]
                hover:bg-slate-50 transition shrink-0"
              aria-label="Back to conversations"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
              >
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>

            <div className="relative shrink-0">
              <img
                src={
                  partnerProfile?.avatar_url ||
                  `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(
                    partnerProfile?.username || 'user'
                  )}`
                }
                alt={partnerProfile?.username || 'User'}
                className="h-[42px] w-[42px] rounded-full object-cover
                  bg-[#f0f3f8] ring-2 ring-white"
              />

              <span
                className={`absolute bottom-0 right-0 h-[11px] w-[11px]
                  rounded-full ring-2 ring-white
                  ${presence.online ? 'bg-emerald-500' : 'bg-slate-300'}`}
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="text-[13px] sm:text-[14px] font-extrabold
                  tracking-tight text-[#172033] truncate">
                  {partnerProfile?.username || 'User'}
                </h2>
                <TrustBadge score={partnerProfile?.trust_score} />
              </div>

              <p
                className={`text-[10px] sm:text-[11px] font-medium mt-0.5 truncate
                  ${presence.online ? 'text-emerald-600' : 'text-[#9aa4b2]'}`}
              >
                {presence.text}
              </p>
            </div>
          </div>

          {/* Escrow menu */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={onToggleMenu}
              aria-expanded={menuOpen}
              className={`inline-flex items-center gap-2 h-9 sm:h-10 px-3 sm:px-3.5
                rounded-xl border text-[11px] sm:text-xs font-bold transition-all
                ${
                  menuOpen
                    ? 'bg-[#0b1e5b] text-white border-[#0b1e5b]'
                    : 'bg-white text-[#263754] border-[#e7ebf1] hover:bg-[#f8fafc]'
                }`}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                className="h-4 w-4"
              >
                <rect x="3" y="5" width="18" height="14" rx="3" />
                <path d="M7 9h10M7 13h5" />
              </svg>

              <span className="hidden sm:inline">Escrow actions</span>
              <span className="sm:hidden">Actions</span>

              <ActionIcon
                name="menu"
                className={`h-3.5 w-3.5 transition-transform ${
                  menuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {/* Dropdown */}
            {menuOpen && (
              <>
                <button
                  type="button"
                  aria-label="Close escrow menu"
                  onClick={onCloseMenu}
                  className="fixed inset-0 z-30 cursor-default"
                />

                <div
                  className="absolute right-0 top-full mt-2 w-[230px] z-40
                    rounded-2xl border border-[#e8edf3] bg-white p-1.5
                    shadow-[0_16px_45px_rgba(15,23,42,0.13)]
                    animate-in fade-in slide-in-from-top-1 duration-150"
                >
                  <div className="px-3 py-2">
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#a0a9b7]">
                      Transaction controls
                    </p>
                  </div>

                  {isAssignedAdmin && status === 'disputed' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onAdminResolution('refund')}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl
                          text-left text-xs font-semibold text-rose-600
                          hover:bg-rose-50 transition-colors"
                      >
                        <ActionIcon name="refund" className="h-4 w-4" />
                        Refund buyer
                      </button>

                      <button
                        type="button"
                        onClick={() => onAdminResolution('release')}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl
                          text-left text-xs font-semibold text-emerald-700
                          hover:bg-emerald-50 transition-colors"
                      >
                        <ActionIcon name="release" className="h-4 w-4" />
                        Release to seller
                      </button>
                    </>
                  ) : (
                    status !== 'cancelled' &&
                    status !== 'completed' && (
                      <>
                        {isSeller && step === 1 && (
                          <button
                            type="button"
                            disabled={isConfirmingDelivery}
                            onClick={onConfirmDelivery}
                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl
                              text-left text-xs font-semibold text-[#263754]
                              hover:bg-blue-50 hover:text-blue-700 transition-colors disabled:opacity-50"
                          >
                            <ActionIcon name="delivery" className="h-4 w-4" />
                            {isConfirmingDelivery
                              ? 'Confirming delivery...'
                              : 'Confirm delivery'}
                          </button>
                        )}

                        {isBuyer && step === 2 && (
                          <button
                            type="button"
                            disabled={isReleasingFunds}
                            onClick={onReleaseFunds}
                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl
                              text-left text-xs font-semibold text-emerald-700
                              hover:bg-emerald-50 transition-colors disabled:opacity-50"
                          >
                            <ActionIcon name="release" className="h-4 w-4" />
                            {isReleasingFunds ? 'Releasing funds...' : 'Release funds'}
                          </button>
                        )}

                        {step === 1 && (
                          <button
                            type="button"
                            onClick={onCancelDeal}
                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl
                              text-left text-xs font-semibold text-rose-600
                              hover:bg-rose-50 transition-colors"
                          >
                            <ActionIcon name="cancel" className="h-4 w-4" />
                            Cancel deal
                          </button>
                        )}

                        <div className="my-1 border-t border-[#f0f2f6]" />

                        <button
                          type="button"
                          onClick={() => {
                            onCloseMenu();
                            onOpenDispute();
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl
                            text-left text-xs font-semibold text-rose-600
                            hover:bg-rose-50 transition-colors"
                        >
                          <ActionIcon name="dispute" className="h-4 w-4" />
                          Raise a dispute
                        </button>
                      </>
                    )
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* TRANSACTION CARD */}
      <div className="shrink-0 bg-white px-4 sm:px-5 pt-3 pb-3">
        <div
          className="flex items-center justify-between gap-3 rounded-2xl
            border border-[#edf0f5] bg-[#fafbfd] p-3 sm:px-4 sm:py-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="h-[42px] w-[42px] shrink-0 rounded-xl overflow-hidden
                border border-[#e9edf3] bg-white flex items-center justify-center"
            >
              <img
                src={productLogo}
                alt={chat.product_name || 'Listing'}
                className="h-full w-full object-cover"
                onError={(e) => {
                  e.currentTarget.src = '/images/default-platform.png';
                }}
              />
            </div>

            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#98a2b3">
                Escrow transaction
              </p>

              <h3 className="mt-0.5 text-[12px] sm:text-[13px] font-bold
                text-[#172033] truncate">
                {chat.product_name || 'Digital Account'}
              </h3>

              <p className="mt-0.5 text-[15px] sm:text-[17px] font-extrabold
                tracking-tight text-[#0b1e5b]">
                ₦{Number(chat.product_price || 0).toLocaleString('en-NG')}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-end gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border
                px-2.5 py-1 text-[9px] sm:text-[10px] font-bold
                ${statusConfig.className}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${statusConfig.dot}`} />
              {statusConfig.label}
            </span>

            {chat.product_id && (
              <Link
                href={`/platforms/${platformKey}?id=${chat.product_id}`}
                className="inline-flex items-center gap-1 text-[10px] font-bold
                  text-[#64748b] hover:text-[#0b1e5b] transition-colors"
              >
                View listing
                <ActionIcon name="listing" className="h-3 w-3" />
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* ESCROW PROGRESS */}
      <div className="shrink-0 bg-white px-4 sm:px-5 pb-3.5 space-y-2">
        <div className="rounded-xl border border-[#edf0f5] px-3.5 py-3">
          <div className="flex items-center justify-between gap-1.5">
            <EscrowStep
              number={1}
              label="Payment"
              completed={step >= 1 && !isCancelled}
              active={stage === 1}
            />

            <div
              className={`h-[2px] flex-1 min-w-2 rounded-full ${
                step >= 2 && !isCancelled ? 'bg-emerald-400' : 'bg-[#edf0f5]'
              }`}
            />

            <EscrowStep
              number={2}
              label="Delivery"
              completed={step >= 2 && !isCancelled}
              active={stage === 2}
            />

            <div
              className={`h-[2px] flex-1 min-w-2 rounded-full ${
                step >= 3 && !isCancelled ? 'bg-emerald-400' : 'bg-[#edf0f5]'
              }`}
            />

            <EscrowStep
              number={3}
              label="Release"
              completed={isCompleted || step >= 3}
              active={stage === 3}
            />
          </div>
        </div>

        {status === 'active' && step === 2 && (
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/90 px-3.5 py-2 text-[11px] font-semibold text-emerald-800">
            ✓ Delivery confirmed — waiting for buyer to verify and release funds.
          </div>
        )}
      </div>
    </>
  );
}
