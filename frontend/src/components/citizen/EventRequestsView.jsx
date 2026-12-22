import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  Info,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  addDaysToIso,
  formatDisplayDate,
  useEventRequests,
} from '../../context/EventRequestsContext';
import {
  translateBackendMessage,
  translateEventType,
  translateStatus,
  translateZone,
  useLanguage,
} from '../../i18n';
import { formatMl, mlToUnits, unitsToMl } from '../../utils/volumeDisplay';

const EVENT_TYPES = [
  'Wedding / Reception',
  'Family Function',
  'Housewarming',
  'Private Party',
  'Corporate Event',
];

function translateEventTypeLocal(val, lang) {
  if (lang !== 'kn') return val;
  const extra = {
    'Wedding / Reception': 'ವಿವಾಹ / ಆರತಕ್ಷತೆ',
    'Private Party': 'ಖಾಸಗಿ ಕೂಟ',
    'Corporate Event': 'ಕಾರ್ಪೊರೇಟ್ ಕಾರ್ಯಕ್ರಮ',
  };
  return extra[val] || translateEventType(val, lang);
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function ProofPicker({ id, label, helper, required, proof, onSelect, onClear }) {
  const { tr } = useLanguage();
  const inputRef = useRef(null);
  const isImage = Boolean(proof?.previewUrl && proof?.type?.startsWith('image/'));

  const handleChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const previewUrl = file.type?.startsWith('image/') ? URL.createObjectURL(file) : null;
    onSelect({
      name: file.name,
      type: file.type || 'application/octet-stream',
      sizeLabel: formatBytes(file.size),
      isDemo: false,
      previewUrl,
    });
  };

  return (
    <div className="rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-3.5 dark:border-charcoal-700 dark:bg-charcoal-900/70">
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg"
        onChange={handleChange}
        className="hidden"
      />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-[#0B3423] dark:text-cream-50">{label}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide whitespace-normal ${
                required
                  ? 'bg-[#0B3423]/10 text-[#0B3423] dark:bg-marigold-400/20 dark:text-marigold-300'
                  : 'bg-[#E5E3DA] text-charcoal-600 dark:bg-charcoal-700 dark:text-sage-300'
              }`}
            >
              {required ? tr('Required', 'ಕಡ್ಡಾಯ') : tr('Optional', 'ಐಚ್ಛಿಕ')}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-charcoal-600 dark:text-sage-300">{helper}</p>
        </div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#D6D3C8] bg-white px-3 py-1.5 text-[11px] font-semibold whitespace-normal text-[#0B3423] transition hover:bg-[#F1F5F2] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-cream-100 dark:hover:bg-charcoal-700"
        >
          <Upload className="h-3 w-3 shrink-0" />
          {proof ? tr('Replace File', 'ಫೈಲ್ ಬದಲಿಸಿ') : tr('Choose File', 'ಫೈಲ್ ಆಯ್ಕೆಮಾಡಿ')}
        </button>
      </div>

      {proof && (
        <div className="mt-2.5 flex items-center justify-between gap-2.5 rounded-lg border border-emerald-200 bg-white px-3 py-2 dark:border-emerald-900/50 dark:bg-charcoal-800">
          <div className="flex min-w-0 items-center gap-2.5">
            {isImage ? (
              <img
                src={proof.previewUrl}
                alt={proof.name}
                className="h-9 w-9 shrink-0 rounded-md border border-[#E5E3DA] object-cover dark:border-charcoal-600"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                <FileText className="h-4 w-4" />
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-[#0B3423] dark:text-cream-50">
                {proof.name}
              </div>
              <div className="text-[10px] text-charcoal-500 dark:text-sage-300/80">
                {proof.sizeLabel} ·{' '}
                {proof.isDemo
                  ? tr('Simulated demo attachment', 'ಸಿಮ್ಯುಲೇಟೆಡ್ ಡೆಮೊ ಲಗತ್ತು')
                  : tr('In-browser only (never uploaded)', 'ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಮಾತ್ರ (ಅಪ್‌ಲೋಡ್ ಆಗುವುದಿಲ್ಲ)')}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClear}
            className="rounded-full p-1.5 text-charcoal-500 hover:bg-red-50 hover:text-red-700 dark:text-sage-300 dark:hover:bg-red-950/40"
            aria-label={tr(`Remove ${proof.name}`, `${proof.name} ತೆಗೆದುಹಾಕಿ`)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

function RequestStatusBadge({ status, approvedDate }) {
  const { lang, tr } = useLanguage();
  if (status === 'Approved') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold leading-snug whitespace-normal text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        {tr(
          `Approved · Valid ${formatDisplayDate(approvedDate)} Only`,
          `ಅನುಮೋದಿಸಲಾಗಿದೆ · ${formatDisplayDate(approvedDate)} ಕ್ಕೆ ಮಾತ್ರ`
        )}
      </span>
    );
  }
  if (status === 'More Proof Requested') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold leading-snug whitespace-normal text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        <Info className="h-3 w-3 shrink-0" />
        {translateStatus(status, lang)}
      </span>
    );
  }
  if (status === 'Revoked') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 text-[11px] font-bold leading-snug whitespace-normal text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
        <XCircle className="h-3 w-3 shrink-0" />
        {translateStatus(status, lang)}
      </span>
    );
  }
  if (status === 'Rejected') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-bold leading-snug whitespace-normal text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
        <XCircle className="h-3 w-3 shrink-0" />
        {translateStatus(status, lang)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#D6D3C8] bg-[#F3F2EC] px-2.5 py-0.5 text-[11px] font-bold leading-snug whitespace-normal text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-700 dark:text-sage-200">
      <Clock className="h-3 w-3 shrink-0" />
      {translateStatus(status, lang)}
    </span>
  );
}

export function EventRequestsView({ currentDailyCap = 6.0, onSubmitted }) {
  const navigate = useNavigate();
  const { lang, tr } = useLanguage();
  const { eventRequests, submitEventRequest, unifiedToken, activeDemoDate } = useEventRequests();
  const currentDailyCapMl = unitsToMl(currentDailyCap);

  const [eventType, setEventType] = useState(EVENT_TYPES[0]);
  const [eventDate, setEventDate] = useState(activeDemoDate);
  const [adultGuests, setAdultGuests] = useState('');
  const [venueArea, setVenueArea] = useState('');
  const [requestedMl, setRequestedMl] = useState('');
  const [explanation, setExplanation] = useState('');
  const [proofInvitation, setProofInvitation] = useState(null);
  const [proofVenue, setProofVenue] = useState(null);
  const [proofSupporting, setProofSupporting] = useState(null);
  const [formDirty, setFormDirty] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [lastSubmitted, setLastSubmitted] = useState(null);

  const todayIso = activeDemoDate;
  const missingItems = useMemo(() => {
    const missing = [];
    if (!eventType) missing.push(tr('Event Type', 'ಕಾರ್ಯಕ್ರಮದ ಪ್ರಕಾರ'));
    if (!eventDate) {
      missing.push(tr('Event Date', 'ಕಾರ್ಯಕ್ರಮದ ದಿನಾಂಕ'));
    } else if (eventDate < todayIso) {
      missing.push(
        tr(
          `Event Date (cannot be before ${formatDisplayDate(todayIso)})`,
          `ಕಾರ್ಯಕ್ರಮದ ದಿನಾಂಕ (${formatDisplayDate(todayIso)} ಕ್ಕಿಂತ ಮುಂಚಿನದಾಗಿರಬಾರದು)`
        )
      );
    }
    const guestsNum = Number(adultGuests);
    if (!adultGuests || !Number.isFinite(guestsNum) || guestsNum < 2) {
      missing.push(tr('Expected Adult Guests (21+)', 'ನಿರೀಕ್ಷಿತ ವಯಸ್ಕ ಅತಿಥಿಗಳು (21+)'));
    }
    if (!venueArea.trim()) missing.push(tr('Venue / Area', 'ಸ್ಥಳ / ಪ್ರದೇಶ'));
    const mlNum = Number(requestedMl);
    if (!requestedMl || !Number.isFinite(mlNum) || mlNum <= currentDailyCapMl) {
      missing.push(
        tr(`Requested Limit (> ${currentDailyCapMl} ml)`, `ವಿನಂತಿಸಿದ ಮಿತಿ (> ${currentDailyCapMl} ml)`)
      );
    } else if (Number.isFinite(guestsNum) && guestsNum >= 2 && mlNum > guestsNum * 30) {
      missing.push(
        tr(
          `Requested Limit (max 30 ml per 21+ guest: ${guestsNum * 30} ml)`,
          `ವಿನಂತಿಸಿದ ಮಿತಿ (21+ ಅತಿಥಿಗೆ ಗರಿಷ್ಠ 30 ml: ${guestsNum * 30} ml)`
        )
      );
    }
    if (!explanation.trim() || explanation.trim().length < 10) {
      missing.push(tr('Problem / Requirement Explanation', 'ಸಮಸ್ಯೆ / ಅಗತ್ಯದ ವಿವರಣೆ'));
    }
    if (!proofInvitation) missing.push(tr('Proof 1 (Invitation Card / Flyer)', 'ಪುರಾವೆ 1 (ಆಹ್ವಾನ ಪತ್ರಿಕೆ)'));
    if (!proofVenue) missing.push(tr('Proof 2 (Venue Booking / Residence Proof)', 'ಪುರಾವೆ 2 (ಸ್ಥಳ / ನಿವಾಸದ ಪುರಾವೆ)'));
    return missing;
  }, [
    eventType,
    eventDate,
    adultGuests,
    venueArea,
    requestedMl,
    explanation,
    proofInvitation,
    proofVenue,
    currentDailyCapMl,
    todayIso,
    tr,
  ]);

  const canSubmit = missingItems.length === 0;

  const handleDemoFill = () => {
    setEventType('Wedding / Reception');
    setEventDate(addDaysToIso(activeDemoDate, 7));
    setAdultGuests('30');
    setVenueArea('Koramangala, Bengaluru');
    setRequestedMl('1500');
    setExplanation(
      tr(
        'Hosting an evening wedding reception for 30 adult guests (21+) at a booked venue. Requesting a single-day temporary cap (1,500 ml / 2 Full bottles) while keeping permanent daily, weekly, and monthly limits unchanged.',
        'ಬುಕ್ ಮಾಡಿದ ಸ್ಥಳದಲ್ಲಿ 30 ವಯಸ್ಕ ಅತಿಥಿಗಳಿಗೆ (21+) ಸಂಜೆಯ ವಿವಾಹ ಆರತಕ್ಷತೆಯನ್ನು ಆಯೋಜಿಸುತ್ತಿದ್ದೇವೆ. ಶಾಶ್ವತ ದೈನಂದಿನ, ಸಾಪ್ತಾಹಿಕ ಮತ್ತು ಮಾಸಿಕ ಮಿತಿಗಳನ್ನು ಬದಲಾಯಿಸದೆ ಒಂದು ದಿನದ ತಾತ್ಕಾಲಿಕ ಮಿತಿ (1,500 ml / 2 ಫುಲ್ ಬಾಟಲಿಗಳು) ವಿನಂತಿಸುತ್ತಿದ್ದೇವೆ.'
      )
    );
    setProofInvitation({
      name: 'wedding-reception-invite-demo.pdf',
      type: 'application/pdf',
      sizeLabel: '445 KB',
      isDemo: true,
      previewUrl: null,
    });
    setProofVenue({
      name: 'koramangala-venue-booking-demo.pdf',
      type: 'application/pdf',
      sizeLabel: '620 KB',
      isDemo: true,
      previewUrl: null,
    });
    setProofSupporting({
      name: 'host-declaration-note-demo.pdf',
      type: 'application/pdf',
      sizeLabel: '215 KB',
      isDemo: true,
      previewUrl: null,
    });
    setFormDirty(true);
    setSubmitAttempted(false);
    setLastSubmitted(null);
  };

  const handleClearForm = () => {
    setEventType(EVENT_TYPES[0]);
    setEventDate(activeDemoDate);
    setAdultGuests('');
    setVenueArea('');
    setRequestedMl('');
    setExplanation('');
    setProofInvitation(null);
    setProofVenue(null);
    setProofSupporting(null);
    setFormDirty(false);
    setSubmitAttempted(false);
    setLastSubmitted(null);
  };

  const approvedCount = eventRequests.filter((r) => r.status === 'Approved').length;
  const pendingCount = eventRequests.filter((r) => r.status === 'Pending Review').length;
  const moreProofCount = eventRequests.filter((r) => r.status === 'More Proof Requested').length;
  const rejectedCount = eventRequests.filter((r) => r.status === 'Rejected' || r.status === 'Revoked').length;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canSubmit) {
      setSubmitAttempted(true);
      return;
    }
    const record = submitEventRequest({
      eventType,
      eventDate,
      adultGuests: Number(adultGuests),
      venueArea,
      requestedUnits: mlToUnits(Number(requestedMl)),
      explanation,
      proofs: {
        invitation: proofInvitation,
        venue: proofVenue,
        supporting: proofSupporting,
      },
    });
    setEventType(EVENT_TYPES[0]);
    setEventDate(activeDemoDate);
    setAdultGuests('');
    setVenueArea('');
    setRequestedMl('');
    setExplanation('');
    setProofInvitation(null);
    setProofVenue(null);
    setProofSupporting(null);
    setFormDirty(false);
    setSubmitAttempted(false);
    setLastSubmitted({
      refId: record.refId,
      eventDate: record.eventDate,
    });
    onSubmitted?.(
      tr(
        `Submitted! Request ${record.refId} sent to the Human Review Queue for ${formatDisplayDate(record.eventDate)}.`,
        `ಸಲ್ಲಿಸಲಾಗಿದೆ! ವಿನಂತಿ ${record.refId} ಅನ್ನು ${formatDisplayDate(record.eventDate)} ಗಾಗಿ ಮಾನವ ಪರಿಶೀಲನಾ ಸರದಿಗೆ ಕಳುಹಿಸಲಾಗಿದೆ.`
      )
    );
  };

  const handleOpenReviewQueue = () => {
    navigate('/login', {
      state: {
        initialTab: 'event_approvals',
        hint: tr(
          'Sign in with Govt / Excise Admin demo account to review Event Limit Approvals.',
          'ಈವೆಂಟ್ ಮಿತಿ ಅನುಮೋದನೆಗಳನ್ನು ಪರಿಶೀಲಿಸಲು ಸರ್ಕಾರಿ / ಅಬಕಾರಿ ಆಡಳಿತ ಡೆಮೊ ಖಾತೆಯೊಂದಿಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ.'
        ),
      },
    });
  };

  const showMissingBanner = !canSubmit && (formDirty || submitAttempted);

  const ConfirmationBanner = () =>
    lastSubmitted ? (
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#0B3423]/25 bg-[#0B3423] px-4 py-3 text-xs font-semibold text-white"
      >
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
          <span>
            {lang === 'kn' ? (
              <>
                ಸಲ್ಲಿಸಲಾಗಿದೆ! ವಿನಂತಿ <strong className="font-mono">{lastSubmitted.refId}</strong> ಅನ್ನು{' '}
                <strong>{formatDisplayDate(lastSubmitted.eventDate)}</strong> ಗಾಗಿ ಮಾನವ ಪರಿಶೀಲನಾ ಸರದಿಗೆ ಕಳುಹಿಸಲಾಗಿದೆ.
              </>
            ) : (
              <>
                Submitted! Request <strong className="font-mono">{lastSubmitted.refId}</strong> sent to
                the Human Review Queue for{' '}
                <strong>{formatDisplayDate(lastSubmitted.eventDate)}</strong>.
              </>
            )}
          </span>
        </div>
        <button
          type="button"
          onClick={handleOpenReviewQueue}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#0B3423] whitespace-normal transition hover:bg-[#F1F5F2]"
        >
          {tr('View in Govt / Excise Review', 'ಸರ್ಕಾರಿ / ಅಬಕಾರಿ ಪರಿಶೀಲನೆಯಲ್ಲಿ ನೋಡಿ')}
          <ArrowRight className="h-3 w-3 shrink-0" />
        </button>
      </div>
    ) : null;

  return (
    <div className="space-y-6">
      {/* Clear Top Note */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#D8E2DC] bg-[#F1F5F2] px-4 py-3 text-xs leading-relaxed text-[#0B3423] dark:border-charcoal-700 dark:bg-forest-900/30 dark:text-sage-100">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0B3423] dark:text-marigold-300" />
        <span>
          <strong>{tr('Temporary 1-Day Event Allowance', 'ತಾತ್ಕಾಲಿಕ 1-ದಿನದ ಈವೆಂಟ್ ಮಿತಿ')}</strong> ·{' '}
          {tr(
            'Requires exact proof & human review. Your permanent daily/weekly/monthly caps stay unchanged. (Simulated demo — real event permits require state excise rules.)',
            'ನಿಖರ ಪುರಾವೆ ಮತ್ತು ಮಾನವ ಪರಿಶೀಲನೆ ಅಗತ್ಯ. ನಿಮ್ಮ ಶಾಶ್ವತ ದೈನಂದಿನ/ಸಾಪ್ತಾಹಿಕ/ಮಾಸಿಕ ಮಿತಿಗಳು ಬದಲಾಗುವುದಿಲ್ಲ. (ಸಿಮ್ಯುಲೇಟೆಡ್ ಡೆಮೊ — ನಿಜವಾದ ಅನುಮತಿಗೆ ರಾಜ್ಯ ಅಬಕಾರಿ ನಿಯಮಗಳು ಅನ್ವಯಿಸುತ್ತವೆ.)'
          )}
        </span>
      </div>

      {/* Request Form */}
      <form
        noValidate
        onSubmit={handleSubmit}
        className="civic-card space-y-5 border-[#E5E3DA] bg-white p-5 sm:p-6 dark:border-charcoal-700 dark:bg-charcoal-800"
      >
        <ConfirmationBanner />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold leading-snug text-[#0B3423] dark:text-cream-50 sm:text-lg">
              <CalendarPlus className="h-5 w-5 shrink-0 text-[#0B3423] dark:text-marigold-300" />
              {tr('Request One-Day Higher Limit (Party / Function)', 'ಒಂದು ದಿನದ ಹೆಚ್ಚುವರಿ ಮಿತಿ ವಿನಂತಿಸಿ (ಸಮಾರಂಭ / ಕೂಟ)')}
            </h2>
            <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
              {tr('Linked to your unified anonymous token', 'ನಿಮ್ಮ ಏಕೀಕೃತ ಅನಾಮಧೇಯ ಟೋಕನ್‌ಗೆ ಸಂಪರ್ಕಿಸಲಾಗಿದೆ:')}{' '}
              <span className="font-mono font-bold text-[#0B3423] dark:text-marigold-300">
                {unifiedToken}
              </span>
              . {tr('Permanent daily cap:', 'ಶಾಶ್ವತ ದೈನಂದಿನ ಮಿತಿ:')} {currentDailyCapMl} ml.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDemoFill}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0B3423]/30 bg-white px-3.5 py-1.5 text-xs font-semibold whitespace-normal text-[#0B3423] transition hover:bg-[#F1F5F2] dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-cream-100 dark:hover:bg-charcoal-700"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              {tr('Demo Fill (Form + Proofs)', 'ಡೆಮೊ ಭರ್ತಿ (ಫಾರ್ಮ್ + ಪುರಾವೆ)')}
            </button>
            <button
              type="button"
              onClick={handleClearForm}
              className="inline-flex items-center gap-1 rounded-full border border-[#D6D3C8] bg-[#FAF9F5] px-3 py-1.5 text-xs font-semibold whitespace-normal text-charcoal-600 transition hover:bg-[#EFEEE7] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-300 dark:hover:bg-charcoal-700"
            >
              <RotateCcw className="h-3 w-3 shrink-0" />
              {tr('Clear Form', 'ಫಾರ್ಮ್ ತೆರವುಗೊಳಿಸಿ')}
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="evt-type" className="mb-1 block text-xs font-semibold text-charcoal-800 dark:text-sage-100">
              {tr('Event / Function Type *', 'ಕಾರ್ಯಕ್ರಮ / ಸಮಾರಂಭದ ಪ್ರಕಾರ *')}
            </label>
            <select
              id="evt-type"
              required
              value={eventType}
              onChange={(e) => {
                setEventType(e.target.value);
                setFormDirty(true);
                setLastSubmitted(null);
              }}
              className="w-full rounded-xl border border-[#D6D3C8] bg-[#FAF9F5] px-3 py-2 text-xs text-charcoal-900 dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-cream-100"
            >
              {EVENT_TYPES.map((et) => (
                <option key={et} value={et}>
                  {translateEventTypeLocal(et, lang)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="evt-date" className="mb-1 block text-xs font-semibold text-charcoal-800 dark:text-sage-100">
              {tr('Event Date (1-Day Only) *', 'ಕಾರ್ಯಕ್ರಮದ ದಿನಾಂಕ (1 ದಿನ ಮಾತ್ರ) *')}
            </label>
            <input
              id="evt-date"
              type="date"
              min={todayIso}
              required
              value={eventDate}
              onChange={(e) => {
                setEventDate(e.target.value);
                setFormDirty(true);
                setLastSubmitted(null);
              }}
              className="w-full rounded-xl border border-[#D6D3C8] bg-[#FAF9F5] px-3 py-2 text-xs text-charcoal-900 dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-cream-100"
            />
          </div>

          <div>
            <label htmlFor="evt-guests" className="mb-1 block text-xs font-semibold text-charcoal-800 dark:text-sage-100">
              {tr('Expected Adult Guests (21+) *', 'ನಿರೀಕ್ಷಿತ ವಯಸ್ಕ ಅತಿಥಿಗಳು (21+) *')}
            </label>
            <input
              id="evt-guests"
              type="number"
              min="2"
              max="500"
              required
              value={adultGuests}
              onChange={(e) => {
                setAdultGuests(e.target.value);
                setFormDirty(true);
                setLastSubmitted(null);
              }}
              placeholder={tr('e.g., 25', 'ಉದಾ: 25')}
              className="w-full rounded-xl border border-[#D6D3C8] bg-[#FAF9F5] px-3 py-2 text-xs tabular-nums text-charcoal-900 dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-cream-100"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="evt-area" className="mb-1 block text-xs font-semibold text-charcoal-800 dark:text-sage-100">
              {tr('Venue / Area *', 'ಸ್ಥಳ / ಪ್ರದೇಶ *')}
            </label>
            <input
              id="evt-area"
              type="text"
              required
              value={venueArea}
              onChange={(e) => {
                setVenueArea(e.target.value);
                setFormDirty(true);
                setLastSubmitted(null);
              }}
              placeholder={tr('e.g., Indiranagar, Bengaluru', 'ಉದಾ: ಇಂದಿರಾನಗರ, ಬೆಂಗಳೂರು')}
              className="w-full rounded-xl border border-[#D6D3C8] bg-[#FAF9F5] px-3 py-2 text-xs text-charcoal-900 dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-cream-100"
            />
          </div>

          <div>
            <label htmlFor="evt-units" className="mb-1 block text-xs font-semibold text-charcoal-800 dark:text-sage-100">
              {tr('Requested Total Limit (ml eq.) *', 'ವಿನಂತಿಸಿದ ಒಟ್ಟು ಮಿತಿ (ml ಸಮಾನ) *')}
            </label>
            <input
              id="evt-units"
              type="number"
              step="30"
              min={currentDailyCapMl + 30}
              max="1800"
              required
              value={requestedMl}
              onChange={(e) => {
                setRequestedMl(e.target.value);
                setFormDirty(true);
                setLastSubmitted(null);
              }}
              placeholder={tr('e.g., 750 or 1500', 'ಉದಾ: 750 ಅಥವಾ 1500')}
              className="w-full rounded-xl border border-[#D6D3C8] bg-[#FAF9F5] px-3 py-2 text-xs tabular-nums text-charcoal-900 dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-cream-100"
            />
          </div>
        </div>

        <div>
          <label htmlFor="evt-reason" className="mb-1 block text-xs font-semibold text-charcoal-800 dark:text-sage-100">
            {tr('Problem / Requirement Explanation *', 'ಸಮಸ್ಯೆ / ಅಗತ್ಯದ ವಿವರಣೆ *')}
          </label>
          <textarea
            id="evt-reason"
            required
            rows={3}
            value={explanation}
            onChange={(e) => {
              setExplanation(e.target.value);
              setFormDirty(true);
              setLastSubmitted(null);
            }}
            placeholder={tr(
              'Explain why extra volume (ml) is needed for this single-day event...',
              'ಈ ಒಂದು ದಿನದ ಕಾರ್ಯಕ್ರಮಕ್ಕೆ ಹೆಚ್ಚುವರಿ ಪ್ರಮಾಣ (ml) ಏಕೆ ಬೇಕು ಎಂದು ವಿವರಿಸಿ...'
            )}
            className="w-full rounded-xl border border-[#D6D3C8] bg-[#FAF9F5] px-3 py-2 text-xs text-charcoal-900 dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-cream-100"
          />
        </div>

        {/* Mandatory Exact Proofs */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider leading-snug text-[#0B3423] dark:text-cream-100">
            <FileCheck2 className="h-4 w-4 shrink-0" />
            {tr(
              'Mandatory Exact Proofs (PDF / PNG / JPG — Held In-Browser Only)',
              'ಕಡ್ಡಾಯ ನಿಖರ ಪುರಾವೆಗಳು (PDF / PNG / JPG — ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಮಾತ್ರ)'
            )}
          </div>

          <ProofPicker
            id="proof-invitation"
            label={tr('Proof 1 · Event Invitation Card / Flyer', 'ಪುರಾವೆ 1 · ಕಾರ್ಯಕ್ರಮದ ಆಹ್ವಾನ ಪತ್ರಿಕೆ')}
            helper={tr(
              'Must show the event type and matching date.',
              'ಕಾರ್ಯಕ್ರಮದ ಪ್ರಕಾರ ಮತ್ತು ಹೊಂದಿಕೆಯಾಗುವ ದಿನಾಂಕವನ್ನು ತೋರಿಸಬೇಕು.'
            )}
            required
            proof={proofInvitation}
            onSelect={(file) => {
              setProofInvitation(file);
              setFormDirty(true);
              setLastSubmitted(null);
            }}
            onClear={() => {
              setProofInvitation(null);
              setFormDirty(true);
            }}
          />

          <ProofPicker
            id="proof-venue"
            label={tr('Proof 2 · Venue Booking Receipt / Hall Invoice', 'ಪುರಾವೆ 2 · ಸ್ಥಳ ಬುಕ್ಕಿಂಗ್ ರಸೀದಿ / ಹಾಲ್ ಬಿಲ್')}
            helper={tr(
              'Or Host Residence Proof if hosted at home.',
              'ಮನೆಯಲ್ಲಿ ಆಯೋಜಿಸಿದರೆ ಆತಿಥೇಯರ ನಿವಾಸದ ಪುರಾವೆ.'
            )}
            required
            proof={proofVenue}
            onSelect={(file) => {
              setProofVenue(file);
              setFormDirty(true);
              setLastSubmitted(null);
            }}
            onClear={() => {
              setProofVenue(null);
              setFormDirty(true);
            }}
          />

          <ProofPicker
            id="proof-supporting"
            label={tr('Proof 3 · Supporting Document', 'ಪುರಾವೆ 3 · ಪೂರಕ ದಾಖಲೆ')}
            helper={tr(
              'e.g., Catering Invoice / Temporary Permit / Host Declaration.',
              'ಉದಾ: ಕ್ಯಾಟರಿಂಗ್ ಬಿಲ್ / ತಾತ್ಕಾಲಿಕ ಅನುಮತಿ / ಆತಿಥೇಯರ ಘೋಷಣೆ.'
            )}
            required={false}
            proof={proofSupporting}
            onSelect={(file) => {
              setProofSupporting(file);
              setFormDirty(true);
              setLastSubmitted(null);
            }}
            onClear={() => {
              setProofSupporting(null);
              setFormDirty(true);
            }}
          />
          <p className="text-[11px] text-charcoal-500 dark:text-sage-300/80">
            {tr(
              'Demo keeps proofs in-browser; production uses encrypted, officer-only storage auto-deleted post-audit.',
              'ಡೆಮೊ ಪುರಾವೆಗಳನ್ನು ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಇಡುತ್ತದೆ; ನಿಜವಾದ ವ್ಯವಸ್ಥೆಯಲ್ಲಿ ಆಡಿಟ್ ನಂತರ ಸ್ವಯಂ ಅಳಿಸುವ ಎನ್‌ಕ್ರಿಪ್ಟ್ ಅಧಿಕಾರಿ-ಮಾತ್ರ ಸಂಗ್ರಹ ಬಳಸಲಾಗುತ್ತದೆ.'
            )}
          </p>
        </div>

        {/* Inline Missing-Items Message */}
        {showMissingBanner && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-300/80 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-200">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
            <span>
              <strong>{tr('Required before submitting:', 'ಸಲ್ಲಿಸುವ ಮೊದಲು ಅಗತ್ಯವಿದೆ:')}</strong>{' '}
              {missingItems.join(' · ')}
            </span>
          </div>
        )}

        <ConfirmationBanner />

        <div className="space-y-2">
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0B3423] px-5 py-3 text-xs font-bold text-white whitespace-normal transition hover:bg-[#134631] disabled:cursor-not-allowed disabled:bg-[#C8CEC9] disabled:text-charcoal-600 dark:bg-marigold-400 dark:text-charcoal-950 dark:hover:bg-marigold-300 dark:disabled:bg-charcoal-700 dark:disabled:text-sage-400 sm:w-auto sm:min-w-[260px]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {tr('Submit Request for Human Review', 'ಮಾನವ ಪರಿಶೀಲನೆಗೆ ವಿನಂತಿ ಸಲ್ಲಿಸಿ')}
          </button>
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-charcoal-600 dark:text-sage-300">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#0B3423] dark:text-emerald-400" />
            {tr(
              'Proofs are visible only to the authorized human reviewer — never shared with shopkeepers.',
              'ಪುರಾವೆಗಳು ಅಧಿಕೃತ ಮಾನವ ಪರಿಶೀಲಕರಿಗೆ ಮಾತ್ರ ಕಾಣಿಸುತ್ತವೆ — ಅಂಗಡಿಯವರೊಂದಿಗೆ ಎಂದಿಗೂ ಹಂಚಿಕೊಳ್ಳಲಾಗುವುದಿಲ್ಲ.'
            )}
          </p>
        </div>
      </form>

      {/* My Event Requests Tracker */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-base font-extrabold text-[#0B3423] dark:text-cream-50">
              {tr(`My Event Requests (${eventRequests.length})`, `ನನ್ನ ಈವೆಂಟ್ ವಿನಂತಿಗಳು (${eventRequests.length})`)}
            </h3>
            <span className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-[#E5E3DA] bg-[#FAF9F5] px-2.5 py-0.5 text-[11px] font-semibold text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-300">
              {[
                tr(`${approvedCount} Approved`, `${approvedCount} ಅನುಮೋದಿತ`),
                tr(`${pendingCount} Pending Review`, `${pendingCount} ಪರಿಶೀಲನೆಗೆ ಬಾಕಿ`),
                ...(moreProofCount > 0 ? [tr(`${moreProofCount} More Proof`, `${moreProofCount} ಹೆಚ್ಚಿನ ಪುರಾವೆ`)] : []),
                ...(rejectedCount > 0 ? [tr(`${rejectedCount} Rejected`, `${rejectedCount} ತಿರಸ್ಕೃತ`)] : []),
              ].join(' · ')}
            </span>
          </div>
          <span className="text-[11px] text-charcoal-500 dark:text-sage-300/80">
            {tr('Live status synced with Human Review Queue', 'ಮಾನವ ಪರಿಶೀಲನಾ ಸರದಿಯೊಂದಿಗೆ ಲೈವ್ ಸ್ಥಿತಿ')}
          </span>
        </div>

        <div className="space-y-3">
          {eventRequests.map((req) => (
            <div
              key={req.refId}
              className="civic-card space-y-2.5 border-[#E5E3DA] bg-white p-4 sm:p-5 dark:border-charcoal-700 dark:bg-charcoal-800"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-extrabold text-[#0B3423] dark:text-cream-50">
                    {req.refId}
                  </span>
                  <span className="text-xs font-bold text-charcoal-800 dark:text-sage-100">
                    {translateEventTypeLocal(req.eventType, lang)}
                  </span>
                </div>
                <RequestStatusBadge status={req.status} approvedDate={req.approvedDate} />
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-charcoal-600 dark:text-sage-300">
                <span>
                  <strong>{tr('Date:', 'ದಿನಾಂಕ:')}</strong> {formatDisplayDate(req.eventDate)}
                </span>
                <span>
                  <strong>{tr('Guests (21+):', 'ಅತಿಥಿಗಳು (21+):')}</strong> {req.adultGuests}
                </span>
                <span>
                  <strong>{tr('Area:', 'ಪ್ರದೇಶ:')}</strong> {translateZone(req.venueArea, lang)}
                </span>
                <span>
                  <strong>{tr('Requested:', 'ವಿನಂತಿ:')}</strong> {formatMl(req.requestedUnits)}
                </span>
                {req.approvedDailyCap && (
                  <span className="font-bold text-emerald-800 dark:text-emerald-300">
                    {tr(
                      `Approved Cap: ${formatMl(req.approvedDailyCap)} (1 day only)`,
                      `ಅನುಮೋದಿತ ಮಿತಿ: ${formatMl(req.approvedDailyCap)} (1 ದಿನ ಮಾತ್ರ)`
                    )}
                  </span>
                )}
              </div>

              <p className="text-xs leading-relaxed text-charcoal-700 dark:text-sage-200">
                {translateBackendMessage(req.explanation, lang)}
              </p>

              <div className="flex flex-wrap gap-1.5 text-[10px]">
                {req.proofs?.invitation && (
                  <span className="rounded-full border border-[#E5E3DA] bg-[#FAF9F5] px-2.5 py-0.5 font-semibold text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-sage-200">
                    {tr('Proof 1:', 'ಪುರಾವೆ 1:')} {req.proofs.invitation.name}
                  </span>
                )}
                {req.proofs?.venue && (
                  <span className="rounded-full border border-[#E5E3DA] bg-[#FAF9F5] px-2.5 py-0.5 font-semibold text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-sage-200">
                    {tr('Proof 2:', 'ಪುರಾವೆ 2:')} {req.proofs.venue.name}
                  </span>
                )}
                {req.proofs?.supporting && (
                  <span className="rounded-full border border-[#E5E3DA] bg-[#FAF9F5] px-2.5 py-0.5 font-semibold text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-sage-200">
                    {tr('Proof 3:', 'ಪುರಾವೆ 3:')} {req.proofs.supporting.name}
                  </span>
                )}
              </div>

              {req.status === 'Approved' && req.approvedDailyCap && (
                <div className="flex items-start gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-[11px] font-medium text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                  <span>
                    {req.approvedDate === activeDemoDate
                      ? tr(
                          `1-Day Cap Active Today · Shopkeeper sees only ${formatMl(req.approvedDailyCap)} cap & Ref ${req.refId} (proofs stay hidden).`,
                          `1-ದಿನದ ಮಿತಿ ಇಂದು ಸಕ್ರಿಯ · ಅಂಗಡಿಯವರಿಗೆ ${formatMl(req.approvedDailyCap)} ಮಿತಿ ಮತ್ತು ${req.refId} ಮಾತ್ರ ಕಾಣಿಸುತ್ತದೆ (ಪುರಾವೆಗಳು ಮರೆಮಾಚಲಾಗಿದೆ).`
                        )
                      : req.approvedDate < activeDemoDate
                        ? tr(
                            `1-Day Cap Expired (${formatDisplayDate(req.approvedDate)}) · Normal daily cap applies.`,
                            `1-ದಿನದ ಮಿತಿ ಅವಧಿ ಮೀರಿದೆ (${formatDisplayDate(req.approvedDate)}) · ಸಾಮಾನ್ಯ ದೈನಂದಿನ ಮಿತಿ ಅನ್ವಯಿಸುತ್ತದೆ.`
                          )
                        : tr(
                            `1-Day Cap Scheduled for ${formatDisplayDate(req.approvedDate)} · Shopkeeper sees only ${formatMl(req.approvedDailyCap)} cap & Ref ${req.refId} once that date arrives.`,
                            `1-ದಿನದ ಮಿತಿ ${formatDisplayDate(req.approvedDate)} ಕ್ಕೆ ನಿಗದಿ · ಆ ದಿನಾಂಕದಂದು ಅಂಗಡಿಯವರಿಗೆ ${formatMl(req.approvedDailyCap)} ಮಿತಿ ಮತ್ತು ${req.refId} ಮಾತ್ರ ಕಾಣಿಸುತ್ತದೆ.`
                          )}
                  </span>
                </div>
              )}

              {req.reviewerNote && (
                <div className="rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3 py-2 text-xs text-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-200">
                  <strong>{tr('Reviewer note:', 'ಪರಿಶೀಲಕರ ಟಿಪ್ಪಣಿ:')}</strong>{' '}
                  {translateBackendMessage(req.reviewerNote, lang)}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
