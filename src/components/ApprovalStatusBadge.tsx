import React, {useState} from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  History,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {useApp} from '../hooks/useAppContext';
import {getReadingCopy} from '../lib/readingCopy';
import {
  getFriendlyApprovalMeta,
  getFriendlyReviewReasonMeta,
  getSupportiveFeedbackCopy,
  type ApprovalHistoryEntry,
  type ReviewReasonCategory,
} from '../types';
import {formatRelativeTime} from './MediaArtwork';
import {ReadAloudButton} from './ReadAloudButton';

interface ApprovalStatusBadgeProps {
  status: string | undefined | null;
  note?: string;
  reasonCategory?: ReviewReasonCategory;
  reviewerName?: string;
  reviewedAtMs?: number;
  history?: ApprovalHistoryEntry[];
  compact?: boolean;
  showNote?: boolean;
  showHistory?: boolean;
  className?: string;
}

export const ApprovalStatusBadge: React.FC<ApprovalStatusBadgeProps> = ({
  status,
  note,
  reasonCategory,
  reviewerName,
  reviewedAtMs,
  history = [],
  compact = false,
  showNote = true,
  showHistory = true,
  className = '',
}) => {
  const {readingLevel} = useApp();
  const copy = getReadingCopy(readingLevel);
  const [historyOpen, setHistoryOpen] = useState(false);

  const meta = getFriendlyApprovalMeta(status);
  const categoryMeta = getFriendlyReviewReasonMeta(reasonCategory);
  const supportive = getSupportiveFeedbackCopy({
    status,
    reasonCategory,
    note,
    readingLevel,
  });

  const Icon =
    meta.state === 'approved'
      ? CheckCircle2
      : meta.state === 'changes_requested'
        ? Edit3
        : meta.state === 'rejected' || meta.state === 'revoked'
          ? Lock
          : Clock;

  const trimmedNote = (note || '').trim();
  const isFeedbackState =
    meta.state === 'rejected' || meta.state === 'changes_requested' || meta.state === 'revoked';
  const showFeedbackBox = showNote && !compact && isFeedbackState;

  // Use calm, non-punitive colors for declined items instead of harsh red error styling
  const badgeClasses =
    meta.state === 'rejected' || meta.state === 'revoked'
      ? 'bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
      : `${meta.bgClass} ${meta.borderClass} ${meta.toneClass}`;

  const feedbackBoxClasses =
    meta.state === 'changes_requested'
      ? 'bg-blue-50/90 dark:bg-blue-950/35 border-blue-200 dark:border-blue-800/70 text-slate-800 dark:text-slate-100'
      : 'bg-amber-50/75 dark:bg-amber-950/25 border-amber-200/90 dark:border-amber-800/60 text-slate-800 dark:text-slate-100';

  const statusText =
    meta.state === 'rejected' || meta.state === 'revoked'
      ? supportive.headline
      : meta.state === 'changes_requested'
        ? supportive.headline
        : meta.state === 'approved'
          ? supportive.headline
          : supportive.headline;

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${
            compact ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
          } ${badgeClasses}`}
        >
          <Icon className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} />
          <span>{compact ? meta.shortLabel : statusText}</span>
        </span>

        {categoryMeta && isFeedbackState && (
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${categoryMeta.badgeClass}`}
          >
            {categoryMeta.childFriendlyLabel[readingLevel]}
          </span>
        )}
      </div>

      {showFeedbackBox && (
        <div className={`rounded-2xl border p-3.5 space-y-2.5 text-xs ${feedbackBoxClasses}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5 min-w-0 flex-1">
              <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
                <span>{supportive.headline}</span>
              </p>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                {supportive.encouragement}
              </p>
            </div>
            <ReadAloudButton
              text={supportive.spokenSummary}
              label={copy.review.listenLabel}
              showHighlightPreview
              compact
            />
          </div>

          {trimmedNote && (
            <div className="rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/70 px-3 py-2 space-y-1">
              <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {copy.review.adultNotePrefix}
                {reviewerName ? ` (${reviewerName})` : ''}
                {reviewedAtMs ? ` · ${formatRelativeTime(reviewedAtMs)}` : ''}
              </p>
              <p className="text-slate-900 dark:text-white leading-relaxed whitespace-pre-wrap">
                {trimmedNote}
              </p>
            </div>
          )}

          {supportive.guidanceTip && (
            <p className="text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed">
              <strong className="font-semibold">{copy.review.guidancePrefix} </strong>
              {supportive.guidanceTip}
            </p>
          )}

          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Lock className="h-3 w-3 shrink-0" />
            <span>{copy.review.privateOnlyHint}</span>
          </p>
        </div>
      )}

      {showHistory && !compact && history.length > 0 && (
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setHistoryOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <History className="h-3.5 w-3.5" />
            <span>
              {copy.review.historyBtnLabel} ({history.length})
            </span>
            {historyOpen ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>

          {historyOpen && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/50 divide-y divide-slate-200/80 dark:divide-slate-800 max-h-48 overflow-y-auto">
              {history.map((entry) => {
                const entryCat = getFriendlyReviewReasonMeta(entry.reasonCategory);
                const actionLabel =
                  entry.action === 'changes_requested'
                    ? 'Changes requested'
                    : entry.action === 'rejected'
                      ? 'Kept private'
                      : entry.action === 'approved'
                        ? 'Approved'
                        : entry.action === 'resubmitted'
                          ? 'Updated & resent'
                          : entry.action === 'submitted'
                            ? 'Sent for review'
                            : entry.action.replace('_', ' ');
                return (
                  <div key={entry.entryId} className="p-2.5 text-[11px] space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {actionLabel}
                        </span>
                        <span className="text-slate-400">· v{entry.version}</span>
                        {entryCat && (
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${entryCat.badgeClass}`}
                          >
                            {entryCat.childFriendlyLabel[readingLevel]}
                          </span>
                        )}
                      </div>
                      <span className="text-slate-400 tabular-nums">
                        {formatRelativeTime(entry.createdAtMs)}
                      </span>
                    </div>
                    {entry.note && (
                      <p className="text-slate-600 dark:text-slate-300 leading-snug">
                        {entry.note}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
