import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FileText,
  Info,
  Lock,
  RotateCcw,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import {
  formatDisplayDate,
  useEventRequests,
} from '../../context/EventRequestsContext';
import {
  formatMl,
  formatMlRaw,
  mlToUnits,
  unitsToMl,
} from '../../utils/volumeDisplay';
import {
  translateBackendMessage,
  translateEventType,
  translateStatus,
  translateZone,
  useLanguage,
} from '../../i18n';

function formatIst(iso) {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return `${dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })} IST`;
}

function StatusBadge({ status, approvedDate }) {
  const { tr } = useLanguage();
  if (status === 'Approved') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold leading-snug text-emerald-800 whitespace-normal break-words dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        {tr(`Approved (${formatDisplayDate(approvedDate)})`, `ಅನುಮೋದಿತ (${formatDisplayDate(approvedDate)})`)}
      </span>
    );
  }
  if (status === 'More Proof Requested') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold leading-snug text-amber-900 whitespace-normal break-words dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        <Info className="h-3 w-3 shrink-0" />
        {tr('More Proof Requested', 'ಹೆಚ್ಚಿನ ಪುರಾವೆ ಕೇಳಲಾಗಿದೆ')}
      </span>
    );
  }
  if (status === 'Revoked') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 text-[11px] font-bold leading-snug text-red-900 whitespace-normal break-words dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
        <XCircle className="h-3 w-3 shrink-0" />
        {tr('Revoked', 'ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ')}
      </span>
    );
  }
  if (status === 'Rejected') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-bold leading-snug text-red-800 whitespace-normal break-words dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
        <XCircle className="h-3 w-3 shrink-0" />
        {tr('Rejected', 'ತಿರಸ್ಕರಿಸಲಾಗಿದೆ')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#D6D3C8] bg-[#F3F2EC] px-2.5 py-0.5 text-[11px] font-bold leading-snug text-charcoal-700 whitespace-normal break-words dark:border-charcoal-600 dark:bg-charcoal-700 dark:text-sage-200">
      <Clock className="h-3 w-3 shrink-0" />
      {tr('Pending Review', 'ಪರಿಶೀಲನೆಗೆ ಬಾಕಿ')}
    </span>
  );
}

function ProofPreviewModal({ modalData, onClose }) {
  const { lang, tr } = useLanguage();
  if (!modalData) return null;
  const { proof, label, request } = modalData;
  const isImage = Boolean(proof?.previewUrl && proof?.type?.startsWith('image/'));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${tr('Preview', 'ಪೂರ್ವವೀಕ್ಷಣೆ')} ${label}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#E5E3DA] bg-white shadow-elevated dark:border-charcoal-700 dark:bg-charcoal-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#E5E3DA] bg-[#FAF9F5] px-5 py-3.5 dark:border-charcoal-700 dark:bg-charcoal-800">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-500 dark:text-sage-300">
              {label} · {request.refId}
            </div>
            <div className="truncate text-sm font-bold text-[#0B3423] dark:text-cream-50">
              {proof.name}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-charcoal-600 hover:bg-[#E5E3DA] dark:text-sage-200 dark:hover:bg-charcoal-700"
            aria-label={tr('Close proof preview', 'ಪುರಾವೆ ಪೂರ್ವವೀಕ್ಷಣೆ ಮುಚ್ಚಿ')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          {isImage ? (
            <img
              src={proof.previewUrl}
              alt={proof.name}
              className="max-h-[360px] w-full rounded-xl border border-[#E5E3DA] object-contain dark:border-charcoal-700"
            />
          ) : (
            <div className="space-y-3 rounded-xl border border-dashed border-[#C7D6CA] bg-[#FAF9F5] p-6 text-center dark:border-charcoal-600 dark:bg-charcoal-800/70">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E5E3DA] bg-white text-[#0B3423] dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-marigold-300">
                <FileText className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#0B3423] dark:text-cream-50">
                  {tr('Mock Document Preview (Demo File)', 'ನಕಲಿ ದಾಖಲೆ ಪೂರ್ವವೀಕ್ಷಣೆ (ಡೆಮೊ ಫೈಲ್)')}
                </p>
                <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
                  {proof.name} · {proof.sizeLabel || 'PDF'} · {tr('Held in browser memory only', 'ಬ್ರೌಸರ್ ಮೆಮೊರಿಯಲ್ಲಿ ಮಾತ್ರ ಇಡಲಾಗಿದೆ')}
                </p>
              </div>
              <div className="mx-auto max-w-sm rounded-xl border border-[#E5E3DA] bg-white p-3.5 text-left text-xs text-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-200">
                <div className="font-bold text-[#0B3423] dark:text-cream-50">
                  {translateEventType(request.eventType, lang)} — {tr('Simulated Verification Copy', 'ಸಿಮ್ಯುಲೇಟೆಡ್ ಪರಿಶೀಲನಾ ಪ್ರತಿ')}
                </div>
                <div className="mt-1 space-y-0.5 text-[11px]">
                  <div>{tr('Date:', 'ದಿನಾಂಕ:')} {formatDisplayDate(request.eventDate)}</div>
                  <div>{tr('Area:', 'ಪ್ರದೇಶ:')} {translateZone(request.venueArea, lang)}</div>
                  <div>{tr('Expected 21+ Guests:', 'ನಿರೀಕ್ಷಿತ 21+ ಅತಿಥಿಗಳು:')} {request.adultGuests}</div>
                  <div>{tr('Requested Total Limit:', 'ಕೇಳಿದ ಒಟ್ಟು ಮಿತಿ:')} {formatMl(request.requestedUnits)}</div>
                </div>
              </div>
            </div>
          )}

          <p className="mt-3 text-[11px] leading-relaxed text-charcoal-500 dark:text-sage-300/80">
            {tr(
              'Visible exclusively in this simulated Human / Excise Reviewer view. Never displayed to shopkeepers during checkout.',
              'ಈ ಸಿಮ್ಯುಲೇಟೆಡ್ ಮಾನವ / ಅಬಕಾರಿ ಪರಿಶೀಲನಾ ವೀಕ್ಷಣೆಯಲ್ಲಿ ಮಾತ್ರ ಕಾಣಿಸುತ್ತದೆ. ಚೆಕ್‌ಔಟ್ ಸಮಯದಲ್ಲಿ ಅಂಗಡಿಯವರಿಗೆ ಎಂದಿಗೂ ತೋರಿಸಲಾಗುವುದಿಲ್ಲ.'
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

function ReviewerRequestCard({ request, activeDemoDate, onDecision, onRevoke, onPreviewProof }) {
  const { lang, tr } = useLanguage();
  const [checkInvite, setCheckInvite] = useState(false);
  const [checkVenue, setCheckVenue] = useState(false);
  const [checkReasonable, setCheckReasonable] = useState(false);
  const [approvedMl, setApprovedMl] = useState(String(unitsToMl(request.requestedUnits)));
  const [reviewerNote, setReviewerNote] = useState(request.reviewerNote || '');
  const [showRevokeForm, setShowRevokeForm] = useState(false);
  const [revokeReason, setRevokeReason] = useState('');

  const allChecked = checkInvite && checkVenue && checkReasonable;
  const isApproved = request.status === 'Approved';
  const isProcessed = isApproved || request.status === 'Rejected' || request.status === 'Revoked';
  const isFutureDate = request.eventDate > activeDemoDate;
  const requestedMl = unitsToMl(request.requestedUnits);
  const DEMO_WEEKLY_REMAINING_ML = 296; // Matches primary token rolling 7d seed (540 - 244 ml)

  const proofList = [
    { key: 'invitation', label: tr('Proof 1 · Event Invitation', 'ಪುರಾವೆ 1 · ಕಾರ್ಯಕ್ರಮದ ಆಹ್ವಾನ ಪತ್ರಿಕೆ'), proof: request.proofs?.invitation },
    { key: 'venue', label: tr('Proof 2 · Venue / Residence Proof', 'ಪುರಾವೆ 2 · ಸ್ಥಳ / ನಿವಾಸದ ಪುರಾವೆ'), proof: request.proofs?.venue },
    { key: 'supporting', label: tr('Proof 3 · Supporting Document', 'ಪುರಾವೆ 3 · ಪೂರಕ ದಾಖಲೆ'), proof: request.proofs?.supporting },
  ].filter((item) => Boolean(item.proof));

  return (
    <article className="rounded-2xl border border-[#E5E3DA] bg-white p-5 shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-extrabold text-[#0B3423] dark:text-marigold-300">
              {request.refId}
            </span>
            <span className="text-sm font-extrabold text-[#0B3423] dark:text-cream-50">
              {translateEventType(request.eventType, lang)}
            </span>
            <span className="rounded-full border border-[#E5E3DA] bg-[#FAF9F5] px-2.5 py-0.5 font-mono text-[10px] font-bold text-charcoal-600 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200">
              {tr('Token:', 'ಟೋಕನ್:')} {request.token}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
            <strong>{tr('Date:', 'ದಿನಾಂಕ:')}</strong> {formatDisplayDate(request.eventDate)} ·{' '}
            <strong>{tr('Guests (21+):', 'ಅತಿಥಿಗಳು (21+):')}</strong> {request.adultGuests} ·{' '}
            <strong>{tr('Area:', 'ಪ್ರದೇಶ:')}</strong> {translateZone(request.venueArea, lang)} ·{' '}
            <strong>{tr('Requested:', 'ಕೇಳಿದ ಮಿತಿ:')}</strong>{' '}
            <span className="font-bold text-[#0B3423] dark:text-cream-50">
              {formatMlRaw(requestedMl)}
            </span>
          </p>
        </div>
        <StatusBadge status={request.status} approvedDate={request.approvedDate} />
      </div>

      {/* Requirement Explanation */}
      <div className="mt-3 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3.5 py-2.5 text-xs leading-relaxed text-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-800/70 dark:text-sage-200">
        <span className="font-bold text-[#0B3423] dark:text-cream-50">{tr('Requirement: ', 'ವಿವರಣೆ: ')}</span>
        {translateBackendMessage(request.explanation, lang)}
      </div>

      {/* Attached Proofs */}
      <div className="mt-3 space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-charcoal-500 dark:text-sage-300/80">
          {tr(`Attached Proofs (${proofList.length})`, `ಲಗತ್ತಿಸಿದ ಪುರಾವೆಗಳು (${proofList.length})`)}
        </div>
        <div className="flex flex-wrap gap-2">
          {proofList.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => onPreviewProof({ proof: item.proof, label: item.label, request })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6D3C8] bg-white px-3 py-1.5 text-xs font-semibold leading-snug text-[#0B3423] whitespace-normal break-words transition hover:bg-[#F1F5F2] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-cream-100 dark:hover:bg-charcoal-700"
            >
              <Eye className="h-3.5 w-3.5 shrink-0" />
              <span className="max-w-[200px] truncate">{item.proof.name}</span>
              <span className="text-[10px] font-medium text-charcoal-500 dark:text-sage-300">
                {tr('Preview Proof', 'ಪುರಾವೆ ನೋಡಿ')}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Weekly Cap Advisory for Pending Requests */}
      {!isProcessed && requestedMl > DEMO_WEEKLY_REMAINING_ML && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300/80 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-100">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
          <span>
            {tr(
              <>
                <strong>Weekly Cap Advisory:</strong> Requested{' '}
                <strong className="tabular-nums">{formatMlRaw(requestedMl)}</strong> exceeds this token&apos;s current rolling weekly remaining allowance (
                <strong className="tabular-nums">{formatMlRaw(DEMO_WEEKLY_REMAINING_ML)}</strong> left). Shop checkout will still enforce the lower of daily, weekly, and monthly caps.
              </>,
              <>
                <strong>ಸಾಪ್ತಾಹಿಕ ಮಿತಿ ಸೂಚನೆ:</strong> ಕೇಳಿದ{' '}
                <strong className="tabular-nums">{formatMlRaw(requestedMl)}</strong> ಈ ಟೋಕನ್‌ನ ಪ್ರಸ್ತುತ ಸಾಪ್ತಾಹಿಕ ಉಳಿದ ಮಿತಿಯನ್ನು (
                <strong className="tabular-nums">{formatMlRaw(DEMO_WEEKLY_REMAINING_ML)}</strong> ಬಾಕಿ) ಮೀರಿದೆ. ಅಂಗಡಿ ಚೆಕ್‌ಔಟ್‌ನಲ್ಲಿ ದೈನಂದಿನ, ಸಾಪ್ತಾಹಿಕ ಮತ್ತು ಮಾಸಿಕ ಮಿತಿಗಳಲ್ಲಿ ಕಡಿಮೆ ಇರುವುದನ್ನು ಜಾರಿಗೊಳಿಸಲಾಗುತ್ತದೆ.
              </>
            )}
          </span>
        </div>
      )}

      {/* Reviewer Verification Checklist (Read-Only when processed) */}
      {isApproved ? (
        <div className="mt-4 space-y-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/25">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
              {tr('Verified Summary (Read-Only)', 'ಪರಿಶೀಲಿಸಿದ ಸಾರಾಂಶ (ಓದಲು ಮಾತ್ರ)')}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-charcoal-700 dark:border-emerald-800 dark:bg-charcoal-900 dark:text-sage-200">
                {tr('Requested:', 'ಕೇಳಿದ ಮಿತಿ:')} {formatMlRaw(requestedMl)}
              </span>
              <span className="rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:border-emerald-800 dark:bg-charcoal-900 dark:text-emerald-300">
                {tr('Approved Cap:', 'ಅನುಮೋದಿತ ಮಿತಿ:')} {formatMl(request.approvedDailyCap ?? request.requestedUnits)}
              </span>
            </div>
          </div>
          <div className="text-[11px] leading-relaxed text-emerald-900/80 dark:text-emerald-200/80">
            <strong>{tr('Checklist:', 'ಪರಿಶೀಲನಾ ಪಟ್ಟಿ:')}</strong> {tr('All 3 checks verified', 'ಎಲ್ಲಾ 3 ಪರಿಶೀಲನೆಗಳು ಪೂರ್ಣ')} ·{' '}
            <strong>{tr('Decision Time:', 'ನಿರ್ಧಾರದ ಸಮಯ:')}</strong> {formatIst(request.reviewedAt)} ·{' '}
            {isFutureDate ? (
              <span className="font-semibold text-amber-800 dark:text-amber-300">
                {tr(
                  `Scheduled for ${formatDisplayDate(request.approvedDate)} only (activates on that date)`,
                  `${formatDisplayDate(request.approvedDate)} ಕ್ಕೆ ಮಾತ್ರ ನಿಗದಿಪಡಿಸಲಾಗಿದೆ (ಆ ದಿನಾಂಕದಂದು ಸಕ್ರಿಯವಾಗುತ್ತದೆ)`
                )}
              </span>
            ) : (
              <span className="font-semibold">
                {tr(
                  `Active for ${formatDisplayDate(request.approvedDate)} only`,
                  `${formatDisplayDate(request.approvedDate)} ಕ್ಕೆ ಮಾತ್ರ ಸಕ್ರಿಯವಾಗಿದೆ`
                )}
              </span>
            )}
          </div>
          <ul className="space-y-1 text-xs text-emerald-900/90 dark:text-emerald-200/90">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              {tr('Invitation card matches event date & function', 'ಆಹ್ವಾನ ಪತ್ರಿಕೆ ಕಾರ್ಯಕ್ರಮದ ದಿನಾಂಕ ಮತ್ತು ಸಮಾರಂಭಕ್ಕೆ ಹೊಂದಿಕೆಯಾಗುತ್ತದೆ')}
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              {tr('Venue booking / host residence proof verified', 'ಸ್ಥಳ ಬುಕಿಂಗ್ / ಆತಿಥೇಯರ ನಿವಾಸದ ಪುರಾವೆ ಪರಿಶೀಲಿಸಲಾಗಿದೆ')}
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              {tr('Requested limit is reasonable for expected 21+ guests', 'ನಿರೀಕ್ಷಿತ 21+ ಅತಿಥಿಗಳಿಗೆ ಕೇಳಿದ ಮಿತಿ ಸಮಂಜಸವಾಗಿದೆ')}
            </li>
          </ul>
          {request.reviewerNote && (
            <p className="rounded-lg border border-emerald-200/70 bg-white px-3 py-2 text-xs text-charcoal-700 dark:border-emerald-900/50 dark:bg-charcoal-900 dark:text-sage-200">
              <strong>{tr('Reviewer note:', 'ಪರಿಶೀಲಕರ ಟಿಪ್ಪಣಿ:')}</strong> {translateBackendMessage(request.reviewerNote, lang)}
            </p>
          )}

          {/* Revoke Approval Control */}
          {!showRevokeForm ? (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowRevokeForm(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-white px-3.5 py-1.5 text-[11px] font-bold leading-snug text-red-700 whitespace-normal break-words transition hover:bg-red-50 dark:border-red-800 dark:bg-charcoal-900 dark:text-red-300"
              >
                <XCircle className="h-3.5 w-3.5 shrink-0" />
                {tr('Revoke Approval', 'ಅನುಮೋದನೆ ರದ್ದುಗೊಳಿಸಿ')}
              </button>
            </div>
          ) : (
            <div className="space-y-2 rounded-xl border border-red-200 bg-white p-3 dark:border-red-900/60 dark:bg-charcoal-900">
              <label className="block text-[11px] font-bold text-red-800 dark:text-red-300">
                {tr(
                  `Reason required to revoke approval for ${request.refId}`,
                  `${request.refId} ಅನುಮೋದನೆಯನ್ನು ರದ್ದುಗೊಳಿಸಲು ಕಾರಣ ಅಗತ್ಯವಿದೆ`
                )}
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  placeholder={tr('e.g., Venue booking cancelled or document discrepancy', 'ಉದಾ., ಸ್ಥಳ ಬುಕಿಂಗ್ ರದ್ದಾಗಿದೆ ಅಥವಾ ದಾಖಲೆ ವ್ಯತ್ಯಾಸ')}
                  className="min-w-[220px] flex-1 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-cream-100"
                />
                <button
                  type="button"
                  disabled={revokeReason.trim().length < 3}
                  onClick={() => {
                    onRevoke(request.refId, revokeReason.trim());
                    setShowRevokeForm(false);
                    setRevokeReason('');
                  }}
                  className="rounded-full bg-red-700 px-3.5 py-1.5 text-xs font-bold leading-snug text-white whitespace-normal break-words hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {tr('Confirm Revoke', 'ರದ್ದತಿ ದೃಢೀಕರಿಸಿ')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowRevokeForm(false);
                    setRevokeReason('');
                  }}
                  className="rounded-full border border-sage-200 px-3 py-1.5 text-xs font-semibold text-charcoal-600 dark:border-charcoal-600 dark:text-sage-200"
                >
                  {tr('Cancel', 'ರದ್ದುಮಾಡಿ')}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : isProcessed ? (
        <div className="mt-4 space-y-1.5 rounded-xl border border-red-200/80 bg-red-50/40 p-4 text-xs dark:border-red-900/50 dark:bg-red-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold text-red-900 dark:text-red-200">
            <span>{translateStatus(request.status, lang)} {tr('Summary (Read-Only)', 'ಸಾರಾಂಶ (ಓದಲು ಮಾತ್ರ)')}</span>
            <span className="text-[11px] font-semibold tabular-nums">
              {tr('Decision Time:', 'ನಿರ್ಧಾರದ ಸಮಯ:')} {formatIst(request.reviewedAt)}
            </span>
          </div>
          <div className="text-[11px] text-charcoal-700 dark:text-sage-200">
            {tr('Requested:', 'ಕೇಳಿದ ಮಿತಿ:')} <strong>{formatMlRaw(requestedMl)}</strong> · {tr('Approved Cap:', 'ಅನುಮೋದಿತ ಮಿತಿ:')}{' '}
            <strong>0 ml</strong> · {tr('Checklist: Not approved', 'ಪರಿಶೀಲನಾ ಪಟ್ಟಿ: ಅನುಮೋದಿಸಲಾಗಿಲ್ಲ')}
          </div>
          {request.reviewerNote && (
            <p className="rounded-lg border border-red-200/70 bg-white px-3 py-2 text-xs text-charcoal-700 dark:border-red-900/40 dark:bg-charcoal-900 dark:text-sage-200">
              <strong>{tr('Reviewer note:', 'ಪರಿಶೀಲಕರ ಟಿಪ್ಪಣಿ:')}</strong> {translateBackendMessage(request.reviewerNote, lang)}
            </p>
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-2.5 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-4 dark:border-charcoal-700 dark:bg-charcoal-800/60">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#0B3423] dark:text-cream-50">
            <ClipboardCheck className="h-4 w-4 shrink-0" />
            {tr('Reviewer Verification Checklist (All 3 required to Approve)', 'ಪರಿಶೀಲಕರ ದೃಢೀಕರಣ ಪಟ್ಟಿ (ಅನುಮೋದನೆಗೆ ಎಲ್ಲಾ 3 ಅಗತ್ಯ)')}
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-charcoal-800 dark:text-sage-100">
            <input
              type="checkbox"
              checked={checkInvite}
              onChange={(e) => setCheckInvite(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#0B3423]"
            />
            <span>{tr('Invitation card matches event date & function', 'ಆಹ್ವಾನ ಪತ್ರಿಕೆ ಕಾರ್ಯಕ್ರಮದ ದಿನಾಂಕ ಮತ್ತು ಸಮಾರಂಭಕ್ಕೆ ಹೊಂದಿಕೆಯಾಗುತ್ತದೆ')}</span>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-charcoal-800 dark:text-sage-100">
            <input
              type="checkbox"
              checked={checkVenue}
              onChange={(e) => setCheckVenue(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#0B3423]"
            />
            <span>{tr('Venue booking / host residence proof verified', 'ಸ್ಥಳ ಬುಕಿಂಗ್ / ಆತಿಥೇಯರ ನಿವಾಸದ ಪುರಾವೆ ಪರಿಶೀಲಿಸಲಾಗಿದೆ')}</span>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-charcoal-800 dark:text-sage-100">
            <input
              type="checkbox"
              checked={checkReasonable}
              onChange={(e) => setCheckReasonable(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#0B3423]"
            />
            <span>{tr('Requested limit is reasonable for expected 21+ guests', 'ನಿರೀಕ್ಷಿತ 21+ ಅತಿಥಿಗಳಿಗೆ ಕೇಳಿದ ಮಿತಿ ಸಮಂಜಸವಾಗಿದೆ')}</span>
          </label>

          <div className="grid gap-3 pt-2 sm:grid-cols-3">
            <div>
              <label
                htmlFor={`approved-ml-${request.refId}`}
                className="mb-1 block text-[11px] font-semibold text-charcoal-600 dark:text-sage-300"
              >
                {tr('Approved Limit (ml eq., 1-Day Cap)', 'ಅನುಮೋದಿತ ಮಿತಿ (ml ಸಮಾನ, 1-ದಿನ)')}
              </label>
              <input
                id={`approved-ml-${request.refId}`}
                type="number"
                step="30"
                min="180"
                max="1800"
                value={approvedMl}
                onChange={(e) => setApprovedMl(e.target.value)}
                className="w-full rounded-xl border border-[#D6D3C8] bg-white px-3 py-1.5 text-xs font-bold tabular-nums text-[#0B3423] dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-cream-100"
              />
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor={`rev-note-${request.refId}`}
                className="mb-1 block text-[11px] font-semibold text-charcoal-600 dark:text-sage-300"
              >
                {tr('Optional Reviewer Note', 'ಐಚ್ಛಿಕ ಪರಿಶೀಲಕರ ಟಿಪ್ಪಣಿ')}
              </label>
              <input
                id={`rev-note-${request.refId}`}
                type="text"
                value={reviewerNote}
                onChange={(e) => setReviewerNote(e.target.value)}
                placeholder={tr('e.g., Hall receipt & date verified for 28 adult guests.', 'ಉದಾ., 28 ವಯಸ್ಕ ಅತಿಥಿಗಳಿಗಾಗಿ ಹಾಲ್ ರಸೀದಿ ಮತ್ತು ದಿನಾಂಕ ಪರಿಶೀಲಿಸಲಾಗಿದೆ.')}
                className="w-full rounded-xl border border-[#D6D3C8] bg-white px-3 py-1.5 text-xs text-charcoal-900 dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-cream-100"
              />
            </div>
          </div>
        </div>
      )}

      {/* Action Buttons (only for Pending / More Proof requests) */}
      {!isProcessed && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={!allChecked}
              onClick={() =>
                onDecision(request.refId, {
                  decision: 'Approved',
                  approvedUnits: mlToUnits(Number(approvedMl)),
                  reviewerNote,
                })
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0B3423] px-4 py-2 text-xs font-bold leading-snug text-white whitespace-normal break-words transition hover:bg-[#134631] disabled:cursor-not-allowed disabled:bg-[#C8CEC9] disabled:text-charcoal-600 dark:bg-marigold-400 dark:text-charcoal-950 dark:hover:bg-marigold-300 dark:disabled:bg-charcoal-700 dark:disabled:text-sage-400"
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              {tr(`Approve for ${formatDisplayDate(request.eventDate)}`, `${formatDisplayDate(request.eventDate)} ಕ್ಕೆ ಅನುಮೋದಿಸಿ`)}
            </button>

            <button
              type="button"
              onClick={() =>
                onDecision(request.refId, {
                  decision: 'More Proof Requested',
                  reviewerNote,
                })
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-amber-400 bg-white px-4 py-2 text-xs font-bold leading-snug text-amber-800 whitespace-normal break-words transition hover:bg-amber-50 dark:border-amber-700 dark:bg-charcoal-800 dark:text-amber-300 dark:hover:bg-amber-950/30"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              {tr('Request More Proof', 'ಹೆಚ್ಚಿನ ಪುರಾವೆ ಕೇಳಿ')}
            </button>

            <button
              type="button"
              onClick={() =>
                onDecision(request.refId, {
                  decision: 'Rejected',
                  reviewerNote,
                })
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-red-300 bg-white px-4 py-2 text-xs font-bold leading-snug text-red-700 whitespace-normal break-words transition hover:bg-red-50 dark:border-red-800 dark:bg-charcoal-800 dark:text-red-300 dark:hover:bg-red-950/30"
            >
              <XCircle className="h-3.5 w-3.5 shrink-0" />
              {tr('Reject Request', 'ವಿನಂತಿ ತಿರಸ್ಕರಿಸಿ')}
            </button>
          </div>

          {!allChecked && (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-charcoal-500 dark:text-sage-300/80">
              <Lock className="h-3 w-3 shrink-0" />
              {tr('Tick all 3 verification checklist boxes above to unlock Approve.', 'ಅನುಮೋದನೆ ಅನ್‌ಲಾಕ್ ಮಾಡಲು ಮೇಲಿನ ಎಲ್ಲಾ 3 ಪರಿಶೀಲನಾ ಪಟ್ಟಿಗಳನ್ನು ಟಿಕ್ ಮಾಡಿ.')}
            </p>
          )}
        </>
      )}
    </article>
  );
}

export function EventApprovalsView({ onAuditLogged }) {
  const { tr } = useLanguage();
  const {
    eventRequests,
    activeDemoDate,
    reviewEventRequest,
    revokeEventApproval,
    resetEventDemoState,
  } = useEventRequests();
  const [previewModal, setPreviewModal] = useState(null);
  const [localNotice, setLocalNotice] = useState('');

  const pendingRequests = eventRequests.filter(
    (r) => r.status === 'Pending Review' || r.status === 'More Proof Requested'
  );
  const processedRequests = eventRequests.filter(
    (r) => r.status === 'Approved' || r.status === 'Rejected' || r.status === 'Revoked'
  );

  const postAuditLog = async (action, targetId, summary, details) => {
    try {
      await apiRequest('/api/admin/audit-logs', {
        method: 'POST',
        body: JSON.stringify({ action, target_id: targetId, summary, details }),
      });
      onAuditLogged?.();
    } catch {
      // Keep UI responsive even if backend audit endpoint is temporarily unreachable
    }
  };

  const handleDecision = (refId, payload) => {
    const updated = reviewEventRequest(refId, payload);
    if (!updated) return;
    if (payload.decision === 'Approved') {
      const isFuture = updated.approvedDate > activeDemoDate;
      const isPast = updated.approvedDate < activeDemoDate;
      const capLabel = formatMl(updated.approvedDailyCap);
      const msg = isFuture
        ? tr(
            `Approved ${refId}: ${capLabel} scheduled for ${formatDisplayDate(updated.approvedDate)} only (activates on that date in Verify Customer).`,
            `${refId} ಅನುಮೋದಿಸಲಾಗಿದೆ: ${formatDisplayDate(updated.approvedDate)} ಕ್ಕೆ ಮಾತ್ರ ${capLabel} ನಿಗದಿಪಡಿಸಲಾಗಿದೆ (ಆ ದಿನಾಂಕದಂದು ಗ್ರಾಹಕರ ಪರಿಶೀಲನೆಯಲ್ಲಿ ಸಕ್ರಿಯವಾಗುತ್ತದೆ).`
          )
        : isPast
          ? tr(
              `Approved ${refId}: ${capLabel} expired (${formatDisplayDate(updated.approvedDate)} is before active demo date ${formatDisplayDate(activeDemoDate)}).`,
              `${refId} ಅನುಮೋದಿಸಲಾಗಿದೆ: ${capLabel} ಅವಧಿ ಮೀರಿದೆ (${formatDisplayDate(updated.approvedDate)} ಸಕ್ರಿಯ ಡೆಮೊ ದಿನಾಂಕ ${formatDisplayDate(activeDemoDate)} ಗಿಂತ ಹಿಂದಿನದು).`
            )
          : tr(
              `Approved ${refId}: 1-day event cap set to ${capLabel} for ${formatDisplayDate(updated.approvedDate)} (is now live in Verify Customer).`,
              `${refId} ಅನುಮೋದಿಸಲಾಗಿದೆ: ${formatDisplayDate(updated.approvedDate)} ಕ್ಕೆ 1-ದಿನದ ಈವೆಂಟ್ ಮಿತಿಯನ್ನು ${capLabel} ಗೆ ನಿಗದಿಪಡಿಸಲಾಗಿದೆ (ಈಗ ಗ್ರಾಹಕರ ಪರಿಶೀಲನೆಯಲ್ಲಿ ಸಕ್ರಿಯವಾಗಿದೆ).`
            );
      setLocalNotice(msg);
      postAuditLog('event.approved', refId, msg, {
        approved_daily_cap: updated.approvedDailyCap,
        approved_date: updated.approvedDate,
        note: updated.reviewerNote,
      });
    } else if (payload.decision === 'More Proof Requested') {
      const msg = tr(
        `Updated ${refId}: More proof requested. Citizen notification sent.`,
        `${refId} ನವೀಕರಿಸಲಾಗಿದೆ: ಹೆಚ್ಚಿನ ಪುರಾವೆ ಕೇಳಲಾಗಿದೆ. ನಾಗರಿಕರಿಗೆ ಅಧಿಸೂಚನೆ ಕಳುಹಿಸಲಾಗಿದೆ.`
      );
      setLocalNotice(msg);
      postAuditLog('event.more_proof_requested', refId, msg, { note: updated.reviewerNote });
    } else {
      const msg = tr(
        `Updated ${refId}: Request rejected. Citizen notification sent.`,
        `${refId} ನವೀಕರಿಸಲಾಗಿದೆ: ವಿನಂತಿಯನ್ನು ತಿರಸ್ಕರಿಸಲಾಗಿದೆ. ನಾಗರಿಕರಿಗೆ ಅಧಿಸೂಚನೆ ಕಳುಹಿಸಲಾಗಿದೆ.`
      );
      setLocalNotice(msg);
      postAuditLog('event.rejected', refId, msg, { note: updated.reviewerNote });
    }
  };

  const handleRevoke = (refId, reason) => {
    const updated = revokeEventApproval(refId, reason);
    if (!updated) return;
    const msg = tr(
      `Revoked approval for ${refId}. Reason: ${updated.reviewerNote}`,
      `${refId} ಅನುಮೋದನೆಯನ್ನು ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ. ಕಾರಣ: ${updated.reviewerNote}`
    );
    setLocalNotice(msg);
    postAuditLog('event.revoked', refId, msg, { note: updated.reviewerNote });
  };

  const handleResetDemo = () => {
    resetEventDemoState();
    const msg = tr(
      'Event demo queue reset to initial seed (EVT-SIM-204 Pending, EVT-SIM-201 Approved).',
      'ಈವೆಂಟ್ ಡೆಮೊ ಸರದಿಯನ್ನು ಆರಂಭಿಕ ಸ್ಥಿತಿಗೆ ಮರುಹೊಂದಿಸಲಾಗಿದೆ (EVT-SIM-204 ಬಾಕಿ, EVT-SIM-201 ಅನುಮೋದಿತ).'
    );
    setLocalNotice(msg);
    postAuditLog('event.demo_reset', 'event_queue', msg, {});
  };

  return (
    <div className="space-y-6">
      {/* Independent Reviewer Disclaimer Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/80 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-100">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
          <span>
            {tr(
              <><strong>Simulated Human / Excise Reviewer View (Demo Only)</strong> · In production, an independent government/excise officer approves requests — shopkeepers cannot approve their own customers.</>,
              <><strong>ಸಿಮ್ಯುಲೇಟೆಡ್ ಮಾನವ / ಅಬಕಾರಿ ಪರಿಶೀಲಕರ ವೀಕ್ಷಣೆ (ಡೆಮೊ ಮಾತ್ರ)</strong> · ನೈಜ ಬಳಕೆಯಲ್ಲಿ ಸ್ವತಂತ್ರ ಸರ್ಕಾರಿ/ಅಬಕಾರಿ ಅಧಿಕಾರಿಗಳು ವಿನಂತಿಗಳನ್ನು ಅನುಮೋದಿಸುತ್ತಾರೆ — ಅಂಗಡಿಯವರು ತಮ್ಮ ಗ್ರಾಹಕರನ್ನು ಅನುಮೋದಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ.</>
            )}
          </span>
        </div>
        <button
          type="button"
          onClick={handleResetDemo}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-400 bg-white px-3 py-1.5 text-[11px] font-bold leading-snug text-amber-900 whitespace-normal break-words transition hover:bg-amber-100/60 dark:border-amber-700 dark:bg-charcoal-900 dark:text-amber-200"
        >
          <RotateCcw className="h-3 w-3 shrink-0" />
          {tr('Reset Event Demo State', 'ಈವೆಂಟ್ ಡೆಮೊ ಮರುಹೊಂದಿಸಿ')}
        </button>
      </div>

      {localNotice && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-200">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            {localNotice}
          </span>
          <button
            type="button"
            onClick={() => setLocalNotice('')}
            className="rounded-full p-1 text-emerald-800 hover:bg-emerald-100 dark:text-emerald-300"
            aria-label={tr('Dismiss notice', 'ಸೂಚನೆ ಮುಚ್ಚಿ')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Pending Review Section */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50">
              {tr(`Pending Review (${pendingRequests.length})`, `ಪರಿಶೀಲನೆಗೆ ಬಾಕಿ (${pendingRequests.length})`)}
            </h2>
            <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
              {tr(
                'Verify all 3 checklist points before approving a temporary 1-day allowance.',
                'ತಾತ್ಕಾಲಿಕ 1-ದಿನದ ಮಿತಿಯನ್ನು ಅನುಮೋದಿಸುವ ಮೊದಲು ಎಲ್ಲಾ 3 ಪರಿಶೀಲನಾ ಅಂಶಗಳನ್ನು ದೃಢೀಕರಿಸಿ.'
              )}
            </p>
          </div>
        </div>

        {pendingRequests.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D6D3C8] bg-[#FAF9F5] p-6 text-center text-xs font-medium text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-800/40 dark:text-sage-300">
            {tr('No pending event requests awaiting review.', 'ಪರಿಶೀಲನೆಗೆ ಬಾಕಿ ಇರುವ ಯಾವುದೇ ಈವೆಂಟ್ ವಿನಂತಿಗಳಿಲ್ಲ.')}
          </div>
        ) : (
          <div className="space-y-4">
            {pendingRequests.map((request) => (
              <ReviewerRequestCard
                key={request.refId}
                request={request}
                activeDemoDate={activeDemoDate}
                onDecision={handleDecision}
                onRevoke={handleRevoke}
                onPreviewProof={setPreviewModal}
              />
            ))}
          </div>
        )}
      </section>

      {/* Processed / Approved Section */}
      <section className="space-y-3">
        <div>
          <h3 className="text-base font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50">
            {tr(`Processed / Approved (${processedRequests.length})`, `ಪ್ರಕ್ರಿಯೆಗೊಳಿಸಿದ / ಅನುಮೋದಿಸಿದ (${processedRequests.length})`)}
          </h3>
          <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
            {tr(
              'Read-only audit summaries for previously approved, rejected, or revoked requests.',
              'ಹಿಂದೆ ಅನುಮೋದಿಸಲಾದ, ತಿರಸ್ಕರಿಸಿದ ಅಥವಾ ರದ್ದುಗೊಳಿಸಿದ ವಿನಂತಿಗಳ ಓದಲು-ಮಾತ್ರ ಆಡಿಟ್ ಸಾರಾಂಶಗಳು.'
            )}
          </p>
        </div>

        <div className="space-y-4">
          {processedRequests.map((request) => (
            <ReviewerRequestCard
              key={request.refId}
              request={request}
              activeDemoDate={activeDemoDate}
              onDecision={handleDecision}
              onRevoke={handleRevoke}
              onPreviewProof={setPreviewModal}
            />
          ))}
        </div>
      </section>

      <ProofPreviewModal modalData={previewModal} onClose={() => setPreviewModal(null)} />
    </div>
  );
}
