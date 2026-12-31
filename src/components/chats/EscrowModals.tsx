
'use client';

import { FormEvent } from 'react';
import { DISPUTE_REASONS } from '@/types/chats';

type EscrowModalsProps = {
  disputeOpen: boolean;
  onCloseDispute: () => void;
  disputeReason: string;
  onDisputeReasonChange: (v: string) => void;
  disputeDetails: string;
  onDisputeDetailsChange: (v: string) => void;
  submittingDispute: boolean;
  onSubmitDispute: (e: FormEvent) => void;

  ratingOpen: boolean;
  onCloseRating: () => void;
  ratingValue: number;
  onRatingValueChange: (v: number) => void;
  ratingComment: string;
  onRatingCommentChange: (v: string) => void;
  submittingRating: boolean;
  onSubmitRating: (e: FormEvent) => void;
};

const Star = ({ filled }: { filled: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    fill={filled ? 'currentColor' : 'none'}
    stroke="currentColor"
    strokeWidth="1.7"
    className="h-8 w-8"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.9L12 3Z"
    />
  </svg>
);

const ModalClose = ({ onClick }: { onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label="Close modal"
    className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/10 text-white/70 transition hover:bg-white/20 hover:text-white"
  >
    <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
      <path
        d="m6 6 12 12M18 6 6 18"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  </button>
);

export function EscrowModals({
  disputeOpen,
  onCloseDispute,
  disputeReason,
  onDisputeReasonChange,
  disputeDetails,
  onDisputeDetailsChange,
  submittingDispute,
  onSubmitDispute,
  ratingOpen,
  onCloseRating,
  ratingValue,
  onRatingValueChange,
  ratingComment,
  onRatingCommentChange,
  submittingRating,
  onSubmitRating,
}: EscrowModalsProps) {
  const ratingLabel =
    ratingValue >= 90
      ? 'Excellent experience'
      : ratingValue >= 70
      ? 'Good experience'
      : ratingValue >= 40
      ? 'Average experience'
      : 'Needs improvement';

  return (
    <>
      {/* DISPUTE MODAL */}
      {disputeOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#06132f]/70 p-3 backdrop-blur-md sm:p-5"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submittingDispute) {
              onCloseDispute();
            }
          }}
        >
          <form
            onSubmit={onSubmitDispute}
            className="w-full max-w-[460px] overflow-hidden rounded-[26px] border border-slate-200/80 bg-white shadow-[0_30px_100px_rgba(0,0,0,0.25)]"
          >
            {/* Header */}
            <div className="relative overflow-hidden bg-[#0b1e5b] px-6 py-6 text-white">
              <div className="absolute -right-10 -top-16 h-40 w-40 rounded-full bg-white/[0.05]" />
              <div className="absolute -right-2 top-12 h-24 w-24 rounded-full bg-white/[0.04]" />

              <div className="relative flex items-start justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-red-300/20 bg-red-500/15 text-red-300">
                    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
                      <path
                        d="M12 9v4m0 3h.01M10.3 3.8 2.9 17a2 2 0 0 0 1.75 3h14.7a2 2 0 0 0 1.75-3L13.7 3.8a2 2 0 0 0-3.4 0Z"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>

                  <div>
                    <h3 className="text-lg font-extrabold tracking-tight">
                      Raise a dispute
                    </h3>
                    <p className="mt-1 text-xs text-blue-100/65">
                      Transaction resolution center
                    </p>
                  </div>
                </div>

                <ModalClose onClick={onCloseDispute} />
              </div>

              <div className="relative mt-5 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2.5">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                <p className="text-[11px] leading-5 text-blue-100/80">
                  Your escrow transaction will be placed on hold while this case is reviewed.
                </p>
              </div>
            </div>

            {/* Body */}
            <div className="space-y-5 p-5 sm:p-6">
              <div className="space-y-2">
                <label
                  htmlFor="dispute-reason"
                  className="block text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#0b1e5b]"
                >
                  Dispute category
                </label>

                <select
                  id="dispute-reason"
                  required
                  value={disputeReason}
                  onChange={(e) => onDisputeReasonChange(e.target.value)}
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-semibold text-[#0b1e5b] outline-none transition focus:border-[#0b1e5b] focus:bg-white focus:ring-4 focus:ring-blue-100"
                >
                  {DISPUTE_REASONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="dispute-details"
                    className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#0b1e5b]"
                  >
                    What happened?
                  </label>
                  <span className="text-[10px] font-semibold text-slate-400">
                    Be specific
                  </span>
                </div>

                <textarea
                  id="dispute-details"
                  required
                  rows={4}
                  value={disputeDetails}
                  onChange={(e) => onDisputeDetailsChange(e.target.value)}
                  placeholder="Explain the issue and what resolution you expect..."
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm font-medium text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#0b1e5b] focus:bg-white focus:ring-4 focus:ring-blue-100"
                />
              </div>

              <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 p-3">
                <svg viewBox="0 0 24 24" fill="none" className="mt-0.5 h-4 w-4 shrink-0 text-amber-600">
                  <path
                    d="M12 9v4m0 3h.01M10.3 3.8 2.9 17a2 2 0 0 0 1.75 3h14.7a2 2 0 0 0 1.75-3L13.7 3.8a2 2 0 0 0-3.4 0Z"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <p className="text-[11px] leading-5 text-amber-800">
                  Provide accurate information. Our moderation team may review the conversation and transaction evidence.
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="flex gap-2.5 border-t border-slate-100 bg-slate-50/80 p-4 sm:px-6">
              <button
                type="button"
                onClick={onCloseDispute}
                disabled={submittingDispute}
                className="flex-1 rounded-xl border border-slate-200 bg-white py-3 text-xs font-bold text-slate-600 transition hover:bg-slate-100 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={submittingDispute}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 py-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submittingDispute ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    Submitting
                  </>
                ) : (
                  <>
                    Submit dispute
                    <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
                      <path
                        d="M5 12h14m-6-6 6 6-6 6"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* RATING MODAL */}
      {ratingOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#06132f]/70 p-3 backdrop-blur-md sm:p-5"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submittingRating) {
              onCloseRating();
            }
          }}
        >
          <form
            onSubmit={onSubmitRating}
            className="w-full max-w-[420px] overflow-hidden rounded-[26px] border border-slate-200/80 bg-white shadow-[0_30px_100px_rgba(0,0,0,0.25)]"
          >
            {/* Header */}
            <div className="relative overflow-hidden bg-[#0b1e5b] px-6 py-6 text-white">
              <div className="absolute -right-12 -top-14 h-40 w-40 rounded-full bg-white/[0.05]" />

              <div className="relative flex items-start justify-between">
                <div>
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300">
                    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
                      <path
                        d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.9L12 3Z"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                  <h3 className="text-lg font-extrabold tracking-tight">
                    Rate this transaction
                  </h3>
                  <p className="mt-1 text-xs text-blue-100/65">
                    Help the community trade with confidence.
                  </p>
                </div>

                <ModalClose onClick={onCloseRating} />
              </div>
            </div>

            {/* Body */}
            <div className="p-6">
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-5 text-center">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-400">
                  Your transaction score
                </p>

                <div className="mt-2 text-4xl font-black tracking-tight text-[#0b1e5b]">
                  {ratingValue}
                  <span className="text-lg font-bold text-slate-400">/100</span>
                </div>

                <div className="mt-2 inline-flex rounded-full bg-blue-100 px-3 py-1 text-[11px] font-bold text-[#0b1e5b]">
                  {ratingLabel}
                </div>

                {/* Star rating */}
                <div className="mt-5 flex justify-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const threshold = star * 20;
                    const filled = ratingValue >= threshold;

                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() => onRatingValueChange(threshold)}
                        aria-label={`Rate ${threshold} percent`}
                        className={`rounded-lg p-1 transition active:scale-90 ${
                          filled
                            ? 'text-amber-400'
                            : 'text-slate-300 hover:text-amber-300'
                        }`}
                      >
                        <Star filled={filled} />
                      </button>
                    );
                  })}
                </div>

                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={ratingValue}
                  onChange={(e) => onRatingValueChange(Number(e.target.value))}
                  className="mt-5 w-full cursor-pointer accent-[#0b1e5b]"
                />

                <div className="mt-2 flex justify-between text-[10px] font-semibold text-slate-400">
                  <span>0 · Poor</span>
                  <span>100 · Excellent</span>
                </div>
              </div>

              <div className="mt-5 space-y-2">
                <label
                  htmlFor="rating-comment"
                  className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#0b1e5b]"
                >
                  Feedback <span className="font-medium normal-case text-slate-400">(optional)</span>
                </label>

                <textarea
                  id="rating-comment"
                  rows={3}
                  value={ratingComment}
                  onChange={(e) => onRatingCommentChange(e.target.value)}
                  placeholder="Share a few words about your experience..."
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm font-medium text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#0b1e5b] focus:bg-white focus:ring-4 focus:ring-blue-100"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="border-t border-slate-100 bg-slate-50/80 p-4 sm:px-6">
              <button
                type="submit"
                disabled={submittingRating}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0b1e5b] py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#162d78] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submittingRating ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    Submitting feedback
                  </>
                ) : (
                  <>
                    Submit feedback
                    <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
                      <path
                        d="M5 12h14m-6-6 6 6-6 6"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
