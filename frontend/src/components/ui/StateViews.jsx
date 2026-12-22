import React from 'react';
import { AlertCircle, Inbox, Loader2 } from 'lucide-react';
import { translateStatus, useLanguage } from '../../i18n';

export function LoadingState({ label }) {
  const { t } = useLanguage();
  return (
    <div className="civic-card flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <Loader2 className="h-6 w-6 animate-spin text-forest-700 dark:text-marigold-400" />
      <p className="text-sm font-medium text-charcoal-600 dark:text-sage-200">
        {label || t('app.loading')}
      </p>
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  const { t } = useLanguage();
  if (!message) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-300/70 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span className="break-words">{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-full border border-red-300 bg-white px-3 py-1 text-xs font-semibold text-red-800 whitespace-normal hover:bg-red-100 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {t('app.retry')}
        </button>
      )}
    </div>
  );
}

export function SuccessBanner({ message, onDismiss }) {
  const { t } = useLanguage();
  if (!message) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-forest-600/30 bg-sage-50 px-4 py-3 text-sm font-medium text-forest-900 dark:border-forest-500/40 dark:bg-forest-900/40 dark:text-sage-100">
      <span className="break-words">{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-semibold underline opacity-80 hover:opacity-100"
        >
          {t('app.dismiss')}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, description }) {
  const { t } = useLanguage();
  return (
    <div className="civic-card flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <Inbox className="h-6 w-6 text-sage-400" />
      <h3 className="text-sm font-bold text-forest-900 dark:text-cream-50">
        {title || t('app.noRecords')}
      </h3>
      <p className="max-w-md text-xs text-charcoal-600 dark:text-sage-300">
        {description || t('app.noMatches')}
      </p>
    </div>
  );
}

const BADGE_STYLES = {
  completed: 'bg-sage-100 text-forest-800 dark:bg-forest-900/60 dark:text-sage-200',
  active: 'bg-sage-100 text-forest-800 dark:bg-forest-900/60 dark:text-sage-200',
  cleared: 'bg-sage-100 text-forest-800 dark:bg-forest-900/60 dark:text-sage-200',
  resolved: 'bg-sage-100 text-forest-800 dark:bg-forest-900/60 dark:text-sage-200',
  flagged: 'bg-marigold-300/30 text-marigold-600 dark:bg-marigold-500/20 dark:text-marigold-300',
  pending_review: 'bg-marigold-300/30 text-marigold-600 dark:bg-marigold-500/20 dark:text-marigold-300',
  under_review: 'bg-marigold-300/30 text-marigold-600 dark:bg-marigold-500/20 dark:text-marigold-300',
  open: 'bg-marigold-300/30 text-marigold-600 dark:bg-marigold-500/20 dark:text-marigold-300',
  medium: 'bg-marigold-300/30 text-marigold-600 dark:bg-marigold-500/20 dark:text-marigold-300',
  low: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200',
  high: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200',
  escalated: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200',
  disputed: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200',
  rejected: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200',
  suspended: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200',
  refunded_dispute: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200',
};

export function StatusBadge({ value }) {
  const { lang } = useLanguage();
  const key = String(value || '').toLowerCase();
  const cls = BADGE_STYLES[key] || 'bg-sage-100 text-charcoal-700 dark:bg-charcoal-700 dark:text-sage-200';
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-snug whitespace-normal break-words capitalize ${cls}`}>
      {translateStatus(value, lang)}
    </span>
  );
}

export function StatCard({ label, value, helper, icon: Icon, accent = false }) {
  return (
    <div
      className={`civic-card p-5 ${
        accent ? 'border-forest-700/40 bg-forest-900 text-cream-50 dark:border-marigold-400/30 dark:bg-forest-900' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className={`text-xs font-semibold uppercase tracking-wider leading-snug break-words ${
            accent ? 'text-sage-200' : 'text-charcoal-600 dark:text-sage-300'
          }`}
        >
          {label}
        </span>
        {Icon && (
          <Icon
            className={`h-4 w-4 shrink-0 ${accent ? 'text-marigold-300' : 'text-forest-600 dark:text-marigold-300'}`}
          />
        )}
      </div>
      <div
        className={`mt-2.5 font-extrabold tracking-tight tabular-nums break-words ${
          String(value ?? '').length > 10
            ? 'text-xl sm:text-2xl lg:text-xl xl:text-2xl'
            : 'text-2xl sm:text-3xl'
        }`}
      >
        {value}
      </div>
      {helper && (
        <div
          className={`mt-1 text-xs leading-snug break-words ${
            accent ? 'text-sage-200/80' : 'text-charcoal-600/85 dark:text-sage-300/80'
          }`}
        >
          {helper}
        </div>
      )}
    </div>
  );
}
