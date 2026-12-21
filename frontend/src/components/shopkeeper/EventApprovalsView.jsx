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
  if (status === 'Approved') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
        <CheckCircle2 className="h-3 w-3" />
        Approved ({formatDisplayDate(approvedDate)})
      </span>
    );
  }
  if (status === 'More Proof Requested') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        <Info className="h-3 w-3" />
        More Proof Requested
      </span>
    );
  }
  if (status === 'Revoked') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
        <XCircle className="h-3 w-3" />
        Revoked
      </span>
    );
  }
  if (status === 'Rejected') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
        <XCircle className="h-3 w-3" />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#D6D3C8] bg-[#F3F2EC] px-2.5 py-0.5 text-[11px] font-bold text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-700 dark:text-sage-200">
      <Clock className="h-3 w-3" />
      Pending Review
    </span>
  );
}

function ProofPreviewModal({ modalData, onClose }) {
  if (!modalData) return null;
  const { proof, label, request } = modalData;
  const isImage = Boolean(proof?.previewUrl && proof?.type?.startsWith('image/'));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${label}`}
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
            aria-label="Close proof preview"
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
                  Mock Document Preview (Demo File)
                </p>
                <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
                  {proof.name} · {proof.sizeLabel || 'PDF'} · Held in browser memory only
                </p>
              </div>
              <div className="mx-auto max-w-sm rounded-xl border border-[#E5E3DA] bg-white p-3.5 text-left text-xs text-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-200">
                <div className="font-bold text-[#0B3423] dark:text-cream-50">
                  {request.eventType} — Simulated Verification Copy
                </div>
                <div className="mt-1 space-y-0.5 text-[11px]">
                  <div>Date: {formatDisplayDate(request.eventDate)}</div>
                  <div>Area: {request.venueArea}</div>
                  <div>Expected 21+ Guests: {request.adultGuests}</div>
                  <div>Requested Total Limit: {formatMl(request.requestedUnits)}</div>
                </div>
              </div>
            </div>
          )}

          <p className="mt-3 text-[11px] text-charcoal-500 dark:text-sage-300/80">
            Visible exclusively in this simulated Human / Excise Reviewer view. Never displayed to shopkeepers during checkout.
          </p>
        </div>
      </div>
    </div>
  );
}

function ReviewerRequestCard({ request, activeDemoDate, onDecision, onRevoke, onPreviewProof }) {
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
    { key: 'invitation', label: 'Proof 1 · Event Invitation', proof: request.proofs?.invitation },
    { key: 'venue', label: 'Proof 2 · Venue / Residence Proof', proof: request.proofs?.venue },
    { key: 'supporting', label: 'Proof 3 · Supporting Document', proof: request.proofs?.supporting },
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
              {request.eventType}
            </span>
            <span className="rounded-full bg-[#FAF9F5] px-2.5 py-0.5 font-mono text-[10px] font-bold text-charcoal-600 border border-[#E5E3DA] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200">
              Token: {request.token}
            </span>
          </div>
          <p className="mt-1 text-xs text-charcoal-600 dark:text-sage-300">
            <strong>Date:</strong> {formatDisplayDate(request.eventDate)} ·{' '}
            <strong>Guests (21+):</strong> {request.adultGuests} ·{' '}
            <strong>Area:</strong> {request.venueArea} ·{' '}
            <strong>Requested:</strong>{' '}
            <span className="font-bold text-[#0B3423] dark:text-cream-50">
              {formatMlRaw(requestedMl)}
            </span>
          </p>
        </div>
        <StatusBadge status={request.status} approvedDate={request.approvedDate} />
      </div>

      {/* Requirement Explanation */}
      <div className="mt-3 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3.5 py-2.5 text-xs leading-relaxed text-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-800/70 dark:text-sage-200">
        <span className="font-bold text-[#0B3423] dark:text-cream-50">Requirement: </span>
        {request.explanation}
      </div>

      {/* Attached Proofs */}
      <div className="mt-3 space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-charcoal-500 dark:text-sage-300/80">
          Attached Proofs ({proofList.length})
        </div>
        <div className="flex flex-wrap gap-2">
          {proofList.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => onPreviewProof({ proof: item.proof, label: item.label, request })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6D3C8] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B3423] transition hover:bg-[#F1F5F2] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-cream-100 dark:hover:bg-charcoal-700"
            >
              <Eye className="h-3.5 w-3.5 shrink-0" />
              <span className="max-w-[200px] truncate">{item.proof.name}</span>
              <span className="text-[10px] font-medium text-charcoal-500 dark:text-sage-300">
                Preview Proof
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Weekly Cap Advisory for Pending Requests */}
      {!isProcessed && requestedMl > DEMO_WEEKLY_REMAINING_ML && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300/80 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-100">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
          <span>
            <strong>Weekly Cap Advisory:</strong> Requested{' '}
            <strong className="tabular-nums">{formatMlRaw(requestedMl)}</strong> exceeds
            this token&apos;s current rolling weekly remaining allowance (
            <strong className="tabular-nums">{formatMlRaw(DEMO_WEEKLY_REMAINING_ML)}</strong> left).
            Shop checkout will still enforce the lower of daily, weekly, and monthly caps.
          </span>
        </div>
      )}

      {/* Reviewer Verification Checklist (Read-Only when processed) */}
      {isApproved ? (
        <div className="mt-4 space-y-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/25">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              Verified Summary (Read-Only)
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-charcoal-700 dark:border-emerald-800 dark:bg-charcoal-900 dark:text-sage-200">
                Requested: {formatMlRaw(requestedMl)}
              </span>
              <span className="rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:border-emerald-800 dark:bg-charcoal-900 dark:text-emerald-300">
                Approved Cap: {formatMl(request.approvedDailyCap ?? request.requestedUnits)}
              </span>
            </div>
          </div>
          <div className="text-[11px] text-emerald-900/80 dark:text-emerald-200/80">
            <strong>Checklist:</strong> All 3 checks verified ·{' '}
            <strong>Decision Time:</strong> {formatIst(request.reviewedAt)} ·{' '}
            {isFutureDate ? (
              <span className="font-semibold text-amber-800 dark:text-amber-300">
                Scheduled for {formatDisplayDate(request.approvedDate)} only (activates on that date)
              </span>
            ) : (
              <span className="font-semibold">Active for {formatDisplayDate(request.approvedDate)} only</span>
            )}
          </div>
          <ul className="space-y-1 text-xs text-emerald-900/90 dark:text-emerald-200/90">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              Invitation card matches event date &amp; function
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              Venue booking / host residence proof verified
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              Requested limit is reasonable for expected 21+ guests
            </li>
          </ul>
          {request.reviewerNote && (
            <p className="rounded-lg border border-emerald-200/70 bg-white px-3 py-2 text-xs text-charcoal-700 dark:border-emerald-900/50 dark:bg-charcoal-900 dark:text-sage-200">
              <strong>Reviewer note:</strong> {request.reviewerNote}
            </p>
          )}

          {/* Revoke Approval Control */}
          {!showRevokeForm ? (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowRevokeForm(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-white px-3.5 py-1.5 text-[11px] font-bold text-red-700 transition hover:bg-red-50 dark:border-red-800 dark:bg-charcoal-900 dark:text-red-300"
              >
                <XCircle className="h-3.5 w-3.5" />
                Revoke Approval
              </button>
            </div>
          ) : (
            <div className="space-y-2 rounded-xl border border-red-200 bg-white p-3 dark:border-red-900/60 dark:bg-charcoal-900">
              <label className="block text-[11px] font-bold text-red-800 dark:text-red-300">
                Reason required to revoke approval for {request.refId}
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  placeholder="e.g., Venue booking cancelled or document discrepancy"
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
                  className="rounded-full bg-red-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Confirm Revoke
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowRevokeForm(false);
                    setRevokeReason('');
                  }}
                  className="rounded-full border border-sage-200 px-3 py-1.5 text-xs font-semibold text-charcoal-600 dark:border-charcoal-600 dark:text-sage-200"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      ) : isProcessed ? (
        <div className="mt-4 space-y-1.5 rounded-xl border border-red-200/80 bg-red-50/40 p-4 text-xs dark:border-red-900/50 dark:bg-red-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold text-red-900 dark:text-red-200">
            <span>{request.status} Summary (Read-Only)</span>
            <span className="text-[11px] font-semibold tabular-nums">
              Decision Time: {formatIst(request.reviewedAt)}
            </span>
          </div>
          <div className="text-[11px] text-charcoal-700 dark:text-sage-200">
            Requested: <strong>{formatMlRaw(requestedMl)}</strong> · Approved Cap:{' '}
            <strong>0 ml</strong> · Checklist: Not approved
          </div>
          {request.reviewerNote && (
            <p className="rounded-lg border border-red-200/70 bg-white px-3 py-2 text-xs text-charcoal-700 dark:border-red-900/40 dark:bg-charcoal-900 dark:text-sage-200">
              <strong>Reviewer note:</strong> {request.reviewerNote}
            </p>
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-2.5 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-4 dark:border-charcoal-700 dark:bg-charcoal-800/60">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#0B3423] dark:text-cream-50">
            <ClipboardCheck className="h-4 w-4" />
            Reviewer Verification Checklist (All 3 required to Approve)
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-charcoal-800 dark:text-sage-100">
            <input
              type="checkbox"
              checked={checkInvite}
              onChange={(e) => setCheckInvite(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#0B3423]"
            />
            <span>Invitation card matches event date &amp; function</span>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-charcoal-800 dark:text-sage-100">
            <input
              type="checkbox"
              checked={checkVenue}
              onChange={(e) => setCheckVenue(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#0B3423]"
            />
            <span>Venue booking / host residence proof verified</span>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-charcoal-800 dark:text-sage-100">
            <input
              type="checkbox"
              checked={checkReasonable}
              onChange={(e) => setCheckReasonable(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#0B3423]"
            />
            <span>Requested limit is reasonable for expected 21+ guests</span>
          </label>

          <div className="grid gap-3 pt-2 sm:grid-cols-3">
            <div>
              <label
                htmlFor={`approved-ml-${request.refId}`}
                className="mb-1 block text-[11px] font-semibold text-charcoal-600 dark:text-sage-300"
              >
                Approved Limit (ml eq., 1-Day Cap)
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
                Optional Reviewer Note
              </label>
              <input
                id={`rev-note-${request.refId}`}
                type="text"
                value={reviewerNote}
                onChange={(e) => setReviewerNote(e.target.value)}
                placeholder="e.g., Hall receipt & date verified for 28 adult guests."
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
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0B3423] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#134631] disabled:cursor-not-allowed disabled:bg-[#C8CEC9] disabled:text-charcoal-600 dark:bg-marigold-400 dark:text-charcoal-950 dark:hover:bg-marigold-300 dark:disabled:bg-charcoal-700 dark:disabled:text-sage-400"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Approve for {formatDisplayDate(request.eventDate)}
            </button>

            <button
              type="button"
              onClick={() =>
                onDecision(request.refId, {
                  decision: 'More Proof Requested',
                  reviewerNote,
                })
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-amber-400 bg-white px-4 py-2 text-xs font-bold text-amber-800 transition hover:bg-amber-50 dark:border-amber-700 dark:bg-charcoal-800 dark:text-amber-300 dark:hover:bg-amber-950/30"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Request More Proof
            </button>

            <button
              type="button"
              onClick={() =>
                onDecision(request.refId, {
                  decision: 'Rejected',
                  reviewerNote,
                })
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-red-300 bg-white px-4 py-2 text-xs font-bold text-red-700 transition hover:bg-red-50 dark:border-red-800 dark:bg-charcoal-800 dark:text-red-300 dark:hover:bg-red-950/30"
            >
              <XCircle className="h-3.5 w-3.5" />
              Reject Request
            </button>
          </div>

          {!allChecked && (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-charcoal-500 dark:text-sage-300/80">
              <Lock className="h-3 w-3 shrink-0" />
              Tick all 3 verification checklist boxes above to unlock Approve.
            </p>
          )}
        </>
      )}
    </article>
  );
}

export function EventApprovalsView({ onAuditLogged }) {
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
        ? `Approved ${refId}: ${capLabel} scheduled for ${formatDisplayDate(
            updated.approvedDate
          )} only (activates on that date in Verify Customer).`
        : isPast
          ? `Approved ${refId}: ${capLabel} expired (${formatDisplayDate(
              updated.approvedDate
            )} is before active demo date ${formatDisplayDate(activeDemoDate)}).`
          : `Approved ${refId}: 1-day event cap set to ${capLabel} for ${formatDisplayDate(
              updated.approvedDate
            )} (is now live in Verify Customer).`;
      setLocalNotice(msg);
      postAuditLog('event.approved', refId, msg, {
        approved_daily_cap: updated.approvedDailyCap,
        approved_date: updated.approvedDate,
        note: updated.reviewerNote,
      });
    } else if (payload.decision === 'More Proof Requested') {
      const msg = `Updated ${refId}: More proof requested. Citizen notification sent.`;
      setLocalNotice(msg);
      postAuditLog('event.more_proof_requested', refId, msg, { note: updated.reviewerNote });
    } else {
      const msg = `Updated ${refId}: Request rejected. Citizen notification sent.`;
      setLocalNotice(msg);
      postAuditLog('event.rejected', refId, msg, { note: updated.reviewerNote });
    }
  };

  const handleRevoke = (refId, reason) => {
    const updated = revokeEventApproval(refId, reason);
    if (!updated) return;
    const msg = `Revoked approval for ${refId}. Reason: ${updated.reviewerNote}`;
    setLocalNotice(msg);
    postAuditLog('event.revoked', refId, msg, { note: updated.reviewerNote });
  };

  const handleResetDemo = () => {
    resetEventDemoState();
    const msg = 'Event demo queue reset to initial seed (EVT-SIM-204 Pending, EVT-SIM-201 Approved).';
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
            <strong>Simulated Human / Excise Reviewer View (Demo Only)</strong> · In production, an
            independent government/excise officer approves requests — shopkeepers cannot approve
            their own customers.
          </span>
        </div>
        <button
          type="button"
          onClick={handleResetDemo}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-400 bg-white px-3 py-1.5 text-[11px] font-bold text-amber-900 transition hover:bg-amber-100/60 dark:border-amber-700 dark:bg-charcoal-900 dark:text-amber-200"
        >
          <RotateCcw className="h-3 w-3" />
          Reset Event Demo State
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
            aria-label="Dismiss notice"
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
              Pending Review ({pendingRequests.length})
            </h2>
            <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
              Verify all 3 checklist points before approving a temporary 1-day allowance.
            </p>
          </div>
        </div>

        {pendingRequests.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D6D3C8] bg-[#FAF9F5] p-6 text-center text-xs font-medium text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-800/40 dark:text-sage-300">
            No pending event requests awaiting review.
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
            Processed / Approved ({processedRequests.length})
          </h3>
          <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
            Read-only audit summaries for previously approved, rejected, or revoked requests.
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
