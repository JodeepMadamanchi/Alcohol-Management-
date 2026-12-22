import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  BookOpen,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  HeartHandshake,
  KeyRound,
  Lock,
  MessageSquarePlus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../../api/client';
import {
  translateBackendMessage,
  translateDistrict,
  translateStatus,
  translateSupportText,
  translateTimeWindow,
  translateVerificationLabel,
  translateZone,
  useLanguage,
} from '../../i18n';
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from '../ui/StateViews';
import {
  AGE_BAND_OPTIONS,
  COST_TYPES,
  FOLLOW_UP_TOPICS,
  KARNATAKA_DISTRICTS,
  LIFECYCLE_STEPS,
  PREFERRED_MODES,
  PREFERRED_TIME_WINDOWS,
  REFERRAL_STATUS_META,
  SERVICE_MODES,
  SUPPORT_CATEGORIES,
  SUPPORT_TOPICS,
  clearAllSavedCredentials,
  downloadReceiptFile,
  labelFor,
  loadSavedCredentials,
  removeSavedCredential,
  saveCredentialLocally,
} from './constants';

function translateMode(mode, lang) {
  if (lang !== 'kn') return mode;
  if (mode === 'anonymous') return 'ಅನಾಮಧೇಯ';
  if (mode === 'confidential') return 'ಗೌಪ್ಯ';
  return mode;
}

function translateContactMethod(method, lang) {
  if (lang !== 'kn') return method;
  const m = String(method || '').toLowerCase();
  if (m === 'phone') return 'ದೂರವಾಣಿ';
  if (m === 'email') return 'ಇಮೇಲ್';
  if (m === 'sms') return 'ಎಸ್‌ಎಂಎಸ್';
  return method;
}

function translateTimelineEvent(eventType, lang) {
  if (lang !== 'kn') return String(eventType || '').replace(/_/g, ' ');
  const map = {
    created: 'ರಚಿಸಲಾಗಿದೆ',
    acknowledged: 'ಸ್ವೀಕರಿಸಲಾಗಿದೆ',
    in_progress: 'ಪ್ರಗತಿಯಲ್ಲಿದೆ',
    support_offered: 'ಬೆಂಬಲ ನೀಡಲಾಗಿದೆ',
    confirmed_received: 'ಬೆಂಬಲ ಸ್ವೀಕರಿಸಲಾಗಿದೆ',
    needs_more_help: 'ಹೆಚ್ಚಿನ ಸಹಾಯ ಬೇಕು',
    closed: 'ಮುಚ್ಚಲಾಗಿದೆ',
    withdrawn: 'ಹಿಂತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ',
    healthcare_reply: 'ಆರೋಗ್ಯ ತಂಡದ ಪ್ರತಿಕ್ರಿಯೆ',
    requester_follow_up: 'ವಿನಂತಿದಾರರ ಮುಂದುವರಿದ ಸಂದೇಶ',
    contact_deleted: 'ಸಂಪರ್ಕ ವಿವರಗಳನ್ನು ಅಳಿಸಲಾಗಿದೆ',
    feedback_submitted: 'ಪ್ರತಿಕ್ರಿಯೆ ಸಲ್ಲಿಸಲಾಗಿದೆ',
  };
  return map[eventType] || String(eventType || '').replace(/_/g, ' ');
}

function ReferralStatusBadge({ status }) {
  const { lang } = useLanguage();
  const meta = REFERRAL_STATUS_META[status];
  const label = meta
    ? lang === 'kn'
      ? meta.labelKn || translateStatus(status, lang)
      : meta.label
    : translateStatus(status, lang);
  const cls =
    meta?.cls || 'bg-sage-100 text-charcoal-700 dark:bg-charcoal-700 dark:text-sage-200';
  return (
    <span className={`inline-flex items-center whitespace-normal break-words rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-snug ${cls}`}>
      {label}
    </span>
  );
}

function StatusStepper({ status }) {
  const { lang, tr } = useLanguage();
  if (status === 'withdrawn') {
    return (
      <div className="rounded-xl border border-rose-300/60 bg-rose-50 px-3 py-2 text-xs font-medium leading-relaxed text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
        {tr(
          'This voluntary request was withdrawn. You can submit a new request anytime from the Support Directory.',
          'ಈ ಸ್ವಯಂಪ್ರೇರಿತ ವಿನಂತಿಯನ್ನು ಹಿಂತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ. ನೀವು ಬೆಂಬಲ ಡೈರೆಕ್ಟರಿಯಿಂದ ಯಾವಾಗ ಬೇಕಾದರೂ ಹೊಸ ವಿನಂತಿಯನ್ನು ಸಲ್ಲಿಸಬಹುದು.'
        )}
      </div>
    );
  }
  const effectiveIdx =
    status === 'needs_more_help'
      ? 2
      : LIFECYCLE_STEPS.findIndex((s) => s.key === status);

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {LIFECYCLE_STEPS.map((step, idx) => {
          const done = effectiveIdx >= idx;
          const current = effectiveIdx === idx;
          return (
            <div key={step.key} className="text-center">
              <div
                className={`mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                  done
                    ? current
                      ? 'bg-marigold-500 text-charcoal-950'
                      : 'bg-forest-700 text-cream-50 dark:bg-forest-500'
                    : 'bg-sage-100 text-charcoal-600 dark:bg-charcoal-700 dark:text-sage-300'
                }`}
              >
                {idx + 1}
              </div>
              <div
                className={`break-words text-[10px] font-semibold leading-tight ${
                  done ? 'text-forest-900 dark:text-cream-50' : 'text-charcoal-600/70 dark:text-sage-300/70'
                }`}
              >
                {lang === 'kn' ? step.labelKn || step.label : step.label}
              </div>
            </div>
          );
        })}
      </div>
      {status === 'needs_more_help' && (
        <div className="rounded-xl bg-amber-100/70 px-3 py-1.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {tr(
            'Additional help requested — awaiting follow-up from the healthcare support team.',
            'ಹೆಚ್ಚಿನ ಸಹಾಯ ಕೋರಲಾಗಿದೆ — ಆರೋಗ್ಯ ಬೆಂಬಲ ತಂಡದ ಪ್ರತಿಕ್ರಿಯೆಗಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ.'
          )}
        </div>
      )}
    </div>
  );
}

export function CitizenSupportSection({ supportData, onOpenPrivacy }) {
  const { lang, tr } = useLanguage();
  const [subTab, setSubTab] = useState('directory');
  const [dirLoading, setDirLoading] = useState(true);
  const [resources, setResources] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [dirDisclaimer, setDirDisclaimer] = useState('');
  const [dirFilters, setDirFilters] = useState({ search: '', category: '', district: 'All', service_mode: '' });

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [modalError, setModalError] = useState('');
  const [allVerifiedResources, setAllVerifiedResources] = useState([]);

  // Referral modal state
  const [selectedResource, setSelectedResource] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [requestForm, setRequestForm] = useState({
    referral_mode: 'anonymous',
    support_topic: 'general_wellness_info',
    preferred_mode: 'phone',
    preferred_time_window: 'anytime',
    district: '',
    zone: '',
    age_band: '',
    request_summary: '',
    preferred_name: '',
    contact_method: 'phone',
    contact_value: '',
    best_time_to_reach: '',
    consent_to_contact: false,
  });

  // One-time receipt state (local save ALWAYS off by default!)
  const [receipt, setReceipt] = useState(null);
  const [saveReceiptInBrowser, setSaveReceiptInBrowser] = useState(false);
  const [showPasscodeInReceipt, setShowPasscodeInReceipt] = useState(true);
  const [savedCreds, setSavedCreds] = useState(() => loadSavedCredentials());

  // Track & interact state
  const [trackCode, setTrackCode] = useState('');
  const [trackPasscode, setTrackPasscode] = useState('');
  const [showTrackPasscode, setShowTrackPasscode] = useState(false);
  const [tracked, setTracked] = useState(null);
  const [activeCred, setActiveCred] = useState(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [showDemoCreds, setShowDemoCreds] = useState(false);

  const [followUpTopic, setFollowUpTopic] = useState('status_check');
  const [followUpNote, setFollowUpNote] = useState('');
  const [confirmNote, setConfirmNote] = useState('');
  const [feedbackForm, setFeedbackForm] = useState({
    rating: 5,
    helpful: true,
    would_recommend: true,
    comment: '',
  });
  const [actionBusy, setActionBusy] = useState(false);
  const [followUpSubmitting, setFollowUpSubmitting] = useState(false);
  const followUpInFlightRef = useRef(false);

  const loadDirectory = useCallback(async () => {
    setDirLoading(true);
    try {
      const qs = new URLSearchParams();
      if (dirFilters.search.trim()) qs.set('search', dirFilters.search.trim());
      if (dirFilters.category) qs.set('category', dirFilters.category);
      if (dirFilters.district && dirFilters.district !== 'All') qs.set('district', dirFilters.district);
      if (dirFilters.service_mode) qs.set('service_mode', dirFilters.service_mode);
      const data = await apiRequest(`/api/support/resources?${qs.toString()}`);
      setResources(data.resources || []);
      if (!qs.toString()) {
        setAllVerifiedResources(data.resources || []);
      }
      setDistricts(data.available_districts || []);
      setDirDisclaimer(data.disclaimer || '');
    } catch (err) {
      setError(err.message || 'Could not load Support Directory.');
    } finally {
      setDirLoading(false);
    }
  }, [dirFilters]);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const openRequestModal = (resource) => {
    setError('');
    setSuccess('');
    setModalError('');
    setSelectedResource(resource);
    setRequestForm({
      referral_mode: 'anonymous',
      support_topic: 'general_wellness_info',
      preferred_mode: resource.service_mode === 'hybrid' ? 'phone' : resource.service_mode || 'phone',
      preferred_time_window: 'anytime',
      district: '',
      zone: '',
      age_band: '',
      request_summary: '',
      preferred_name: '',
      contact_method: 'phone',
      contact_value: '',
      best_time_to_reach: '',
      consent_to_contact: false,
    });
  };

  const handleSubmitReferral = async (e) => {
    e.preventDefault();
    if (!selectedResource) return;
    setError('');
    setSuccess('');
    setModalError('');
    setSubmitting(true);
    try {
      const payload = {
        resource_id: selectedResource.id,
        referral_mode: requestForm.referral_mode,
        support_topic: requestForm.support_topic,
        preferred_mode: requestForm.preferred_mode,
        preferred_time_window: requestForm.preferred_time_window,
        district: requestForm.district || undefined,
        zone: requestForm.zone.trim() || undefined,
        age_band: requestForm.age_band || undefined,
        request_summary: requestForm.request_summary.trim() || undefined,
      };
      if (requestForm.referral_mode === 'confidential') {
        payload.contact = {
          preferred_name: requestForm.preferred_name.trim() || undefined,
          contact_method: requestForm.contact_method,
          contact_value: requestForm.contact_value.trim(),
          best_time_to_reach: requestForm.best_time_to_reach.trim() || undefined,
          consent_to_contact: requestForm.consent_to_contact,
        };
      }
      const res = await apiRequest('/api/citizen/support/referral', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setReceipt(res);
      setSaveReceiptInBrowser(false); // Never auto-save!
      setShowPasscodeInReceipt(true);
      setSelectedResource(null);
      setModalError('');
      setTrackCode(res.referral_code);
      setTrackPasscode(res.access_passcode);
      setSuccess(
        lang === 'kn'
          ? `ವಿನಂತಿ ${res.referral_code} ರಚಿಸಲಾಗಿದೆ. ರಸೀದಿಯನ್ನು ಮುಚ್ಚುವ ಮೊದಲು ನಿಮ್ಮ ಏಕ-ಬಾರಿಯ ಪಾಸ್‌ಕೋಡ್ ಅನ್ನು ನಕಲಿಸಿ ಅಥವಾ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ.`
          : `Request ${res.referral_code} created. Copy or download your one-time passcode below before closing the receipt.`
      );
    } catch (err) {
      setModalError(err.message || 'Could not submit request. Please review your entries.');
      if (err.status === 409) {
        loadDirectory();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleSaveReceipt = (checked) => {
    if (!receipt) return;
    setSaveReceiptInBrowser(checked);
    if (checked) {
      setSavedCreds(saveCredentialLocally(receipt));
    } else {
      setSavedCreds(removeSavedCredential(receipt.referral_code));
    }
  };

  const copyText = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setSuccess(
        lang === 'kn'
          ? `${label} ಕ್ಲಿಪ್‌ಬೋರ್ಡ್‌ಗೆ ನಕಲಿಸಲಾಗಿದೆ.`
          : `${label} copied to clipboard.`
      );
    } catch {
      setError(
        lang === 'kn'
          ? `${label} ನಕಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಕೈಯಾರೆ ಆಯ್ಕೆಮಾಡಿ ನಕಲಿಸಿ.`
          : `Could not copy ${label}. Please select and copy it manually.`
      );
    }
  };

  const fetchTracked = async (code, passcode) => {
    setError('');
    setSuccess('');
    setTrackingLoading(true);
    try {
      const res = await apiRequest('/api/referrals/track', {
        method: 'POST',
        body: JSON.stringify({ referral_code: code, access_passcode: passcode }),
      });
      const normalizedCode = code.trim().toUpperCase();
      const normalizedPass = passcode.trim().toUpperCase();
      if (activeCred?.referral_code !== normalizedCode) {
        setFollowUpTopic('status_check');
        setFollowUpNote('');
        setConfirmNote('');
        setFeedbackForm({ rating: 5, helpful: true, would_recommend: true, comment: '' });
      }
      setTracked(res.referral);
      setActiveCred({ referral_code: normalizedCode, access_passcode: normalizedPass });
      setSubTab('track');
    } catch (err) {
      setTracked(null);
      setActiveCred(null);
      setError(err.message);
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleTrackSubmit = (e) => {
    e.preventDefault();
    fetchTracked(trackCode, trackPasscode);
  };

  const handleFollowUp = async (e) => {
    e.preventDefault();
    if (!activeCred || followUpInFlightRef.current || actionBusy) return;
    followUpInFlightRef.current = true;
    setFollowUpSubmitting(true);
    setActionBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await apiRequest(`/api/referrals/${encodeURIComponent(activeCred.referral_code)}/follow-up`, {
        method: 'POST',
        headers: { 'X-Referral-Passcode': activeCred.access_passcode },
        body: JSON.stringify({ follow_up_topic: followUpTopic, message: followUpNote }),
      });
      setTracked(res.referral);
      setFollowUpNote('');
      setSuccess(
        tr(
          'Follow-up added to your private tracking timeline.',
          'ನಿಮ್ಮ ಖಾಸಗಿ ಟ್ರ್ಯಾಕಿಂಗ್ ಸಮಯರೇಖೆಗೆ ಮುಂದುವರಿದ ಸಂದೇಶವನ್ನು ಸೇರಿಸಲಾಗಿದೆ.'
        )
      );
    } catch (err) {
      setError(err.message);
    } finally {
      followUpInFlightRef.current = false;
      setFollowUpSubmitting(false);
      setActionBusy(false);
    }
  };

  const handleConfirm = async (outcome) => {
    if (!activeCred) return;
    setActionBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await apiRequest(`/api/referrals/${encodeURIComponent(activeCred.referral_code)}/confirm`, {
        method: 'POST',
        headers: { 'X-Referral-Passcode': activeCred.access_passcode },
        body: JSON.stringify({ outcome, message: confirmNote }),
      });
      setTracked(res.referral);
      setConfirmNote('');
      setSuccess(
        outcome === 'received'
          ? tr(
              'Thank you for confirming. Optional feedback is now unlocked below.',
              'ದೃಢೀಕರಿಸಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು. ಐಚ್ಛಿಕ ಪ್ರತಿಕ್ರಿಯೆ ಈಗ ಕೆಳಗೆ ಲಭ್ಯವಿದೆ.'
            )
          : tr(
              'Your request for additional help has been flagged for the healthcare support team.',
              'ಹೆಚ್ಚಿನ ಸಹಾಯಕ್ಕಾಗಿ ನಿಮ್ಮ ವಿನಂತಿಯನ್ನು ಆರೋಗ್ಯ ಬೆಂಬಲ ತಂಡಕ್ಕೆ ಕಳುಹಿಸಲಾಗಿದೆ.'
            )
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleFeedback = async (e) => {
    e.preventDefault();
    if (!activeCred) return;
    setActionBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await apiRequest(`/api/referrals/${encodeURIComponent(activeCred.referral_code)}/feedback`, {
        method: 'POST',
        headers: { 'X-Referral-Passcode': activeCred.access_passcode },
        body: JSON.stringify(feedbackForm),
      });
      setTracked(res.referral);
      setSuccess(
        tr(
          'Optional feedback recorded. Thank you for helping improve support quality.',
          'ಐಚ್ಛಿಕ ಪ್ರತಿಕ್ರಿಯೆ ದಾಖಲಾಗಿದೆ. ಬೆಂಬಲದ ಗುಣಮಟ್ಟವನ್ನು ಸುಧಾರಿಸಲು ಸಹಾಯ ಮಾಡಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದಗಳು.'
        )
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleWithdraw = async () => {
    if (!activeCred) return;
    setActionBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await apiRequest(`/api/referrals/${encodeURIComponent(activeCred.referral_code)}/withdraw`, {
        method: 'POST',
        headers: { 'X-Referral-Passcode': activeCred.access_passcode },
      });
      setTracked(res.referral);
      setSuccess(
        tr(
          'Your voluntary request has been withdrawn.',
          'ನಿಮ್ಮ ಸ್ವಯಂಪ್ರೇರಿತ ವಿನಂತಿಯನ್ನು ಹಿಂತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ.'
        )
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteContact = async () => {
    if (!activeCred) return;
    setActionBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await apiRequest(`/api/referrals/${encodeURIComponent(activeCred.referral_code)}/contact`, {
        method: 'DELETE',
        headers: { 'X-Referral-Passcode': activeCred.access_passcode },
      });
      setTracked(res.referral);
      setSuccess(
        tr(
          'Your confidential contact information has been deleted from the server.',
          'ನಿಮ್ಮ ಗೌಪ್ಯ ಸಂಪರ್ಕ ಮಾಹಿತಿಯನ್ನು ಸರ್ವರ್‌ನಿಂದ ಅಳಿಸಲಾಗಿದೆ.'
        )
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusy(false);
    }
  };

  const demoCreds = supportData?.demo_tracking_credentials || [];

  return (
    <div className="space-y-5">
      {/* Simulated directory banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-forest-600/30 bg-sage-50 px-4 py-3 text-xs leading-relaxed text-forest-900 dark:border-forest-500/40 dark:bg-forest-900/30 dark:text-sage-100">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-forest-700 dark:text-marigold-300" />
          <span>
            <strong>{tr('Simulated Demo Support System:', 'ಪ್ರದರ್ಶನ ಬೆಂಬಲ ವ್ಯವಸ್ಥೆ:')}</strong>{' '}
            {tr(
              'All listings, contacts, and tracking records are fictional demo data — never linked to your purchase history or regulatory decisions.',
              'ಎಲ್ಲಾ ಪಟ್ಟಿಗಳು, ಸಂಪರ್ಕಗಳು ಮತ್ತು ಟ್ರ್ಯಾಕಿಂಗ್ ದಾಖಲೆಗಳು ಕಾಲ್ಪನಿಕ ಪ್ರದರ್ಶನ ಡೇಟಾ ಆಗಿವೆ — ಇವುಗಳನ್ನು ಎಂದಿಗೂ ನಿಮ್ಮ ಖರೀದಿ ಇತಿಹಾಸ ಅಥವಾ ನಿಯಂತ್ರಣ ನಿರ್ಧಾರಗಳೊಂದಿಗೆ ಜೋಡಿಸಲಾಗುವುದಿಲ್ಲ.'
            )}
          </span>
        </div>
        <span className="civic-pill whitespace-normal break-words text-[10px] leading-snug">
          {tr('Fictional Prototype', 'ಕಾಲ್ಪನಿಕ ಮಾದರಿ')}
        </span>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'directory', label: tr('Support Directory', 'ಬೆಂಬಲ ಡೈರೆಕ್ಟರಿ'), icon: BookOpen },
          { id: 'track', label: tr('Track My Requests', 'ನನ್ನ ವಿನಂತಿಗಳನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ'), icon: KeyRound },
          { id: 'wellness', label: tr('Optional Wellness Tips', 'ಐಚ್ಛಿಕ ಆರೋಗ್ಯ ಸಲಹೆಗಳು'), icon: Sparkles },
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`inline-flex items-center gap-2 whitespace-normal break-words rounded-full px-4 py-2 text-xs font-semibold leading-snug transition ${
                active
                  ? 'bg-forest-900 text-cream-50 dark:bg-marigold-400 dark:text-charcoal-950'
                  : 'border border-sage-200 bg-cream-50 text-charcoal-600 hover:bg-sage-100 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              {item.label}
            </button>
          );
        })}
      </div>

      <ErrorBanner
        message={error ? translateBackendMessage(error, lang) : ''}
        onRetry={subTab === 'directory' ? loadDirectory : undefined}
      />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      {/* One-time passcode receipt card */}
      {receipt && (
        <div className="civic-card border-marigold-400/70 bg-marigold-300/10 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-marigold-600 dark:text-marigold-300">
                <KeyRound className="h-3.5 w-3.5 shrink-0" />
                {tr('One-Time Tracking Receipt · Save Now', 'ಏಕ-ಬಾರಿಯ ಟ್ರ್ಯಾಕಿಂಗ್ ರಸೀದಿ · ಈಗಲೇ ಉಳಿಸಿ')}
              </div>
              <h3 className="mt-1 text-base font-extrabold text-forest-900 dark:text-cream-50">
                {receipt.resource_title} ({translateMode(receipt.referral_mode, lang)})
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-charcoal-600 dark:text-sage-200">
                {translateBackendMessage(receipt.note, lang)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReceipt(null)}
              className="rounded-lg p-1 text-charcoal-600 hover:bg-sage-100 dark:text-sage-300 dark:hover:bg-charcoal-700"
              aria-label={tr('Dismiss receipt', 'ರಸೀದಿಯನ್ನು ಮುಚ್ಚಿ')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-sage-200 bg-white p-3 dark:border-charcoal-600 dark:bg-charcoal-900">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-charcoal-600 dark:text-sage-300">
                {tr('Referral Code', 'ಶಿಫಾರಸು ಕೋಡ್')}
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold">{receipt.referral_code}</span>
                <button
                  type="button"
                  onClick={() => copyText(receipt.referral_code, tr('Referral code', 'ಶಿಫಾರಸು ಕೋಡ್'))}
                  className="inline-flex items-center gap-1 whitespace-normal break-words rounded-lg border border-sage-200 px-2 py-1 text-[11px] font-semibold leading-snug hover:bg-sage-50 dark:border-charcoal-600 dark:hover:bg-charcoal-800"
                >
                  <Copy className="h-3 w-3 shrink-0" /> {tr('Copy', 'ನಕಲಿಸಿ')}
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-sage-200 bg-white p-3 dark:border-charcoal-600 dark:bg-charcoal-900">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-charcoal-600 dark:text-sage-300">
                {tr('One-Time Access Passcode', 'ಏಕ-ಬಾರಿಯ ಪ್ರವೇಶ ಪಾಸ್‌ಕೋಡ್')}
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold">
                  {showPasscodeInReceipt ? receipt.access_passcode : '••••-••••-••••-••••'}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowPasscodeInReceipt((v) => !v)}
                    className="rounded-lg border border-sage-200 p-1 hover:bg-sage-50 dark:border-charcoal-600"
                    aria-label={tr('Toggle passcode visibility', 'ಪಾಸ್‌ಕೋಡ್ ಗೋಚರತೆ ಬದಲಾಯಿಸಿ')}
                  >
                    {showPasscodeInReceipt ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(receipt.access_passcode, tr('Access passcode', 'ಪ್ರವೇಶ ಪಾಸ್‌ಕೋಡ್'))}
                    className="inline-flex items-center gap-1 whitespace-normal break-words rounded-lg border border-sage-200 px-2 py-1 text-[11px] font-semibold leading-snug hover:bg-sage-50 dark:border-charcoal-600 dark:hover:bg-charcoal-800"
                  >
                    <Copy className="h-3 w-3 shrink-0" /> {tr('Copy', 'ನಕಲಿಸಿ')}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                copyText(
                  `Referral Code: ${receipt.referral_code}\nAccess Passcode: ${receipt.access_passcode}`,
                  tr('Tracking credentials', 'ಟ್ರ್ಯಾಕಿಂಗ್ ವಿವರಗಳು')
                )
              }
              className="btn-secondary whitespace-normal break-words px-4 py-2 text-xs leading-snug"
            >
              <Copy className="h-3.5 w-3.5 shrink-0" /> {tr('Copy Both', 'ಎರಡನ್ನೂ ನಕಲಿಸಿ')}
            </button>
            <button
              type="button"
              onClick={() => downloadReceiptFile(receipt)}
              className="btn-secondary whitespace-normal break-words px-4 py-2 text-xs leading-snug"
            >
              <Download className="h-3.5 w-3.5 shrink-0" /> {tr('Download Receipt (.txt)', 'ರಸೀದಿ ಡೌನ್‌ಲೋಡ್ (.txt)')}
            </button>
            <button
              type="button"
              onClick={() => fetchTracked(receipt.referral_code, receipt.access_passcode)}
              className="btn-primary whitespace-normal break-words px-4 py-2 text-xs leading-snug"
            >
              {tr('Track Now', 'ಈಗ ಟ್ರ್ಯಾಕ್ ಮಾಡಿ')}
            </button>
          </div>

          <label className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-300/60 bg-amber-50/70 p-3 text-xs leading-relaxed text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100">
            <input
              type="checkbox"
              checked={saveReceiptInBrowser}
              onChange={(e) => handleToggleSaveReceipt(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-forest-700"
            />
            <span>
              <strong>
                {tr(
                  'Optional: Save credential in this browser only (off by default).',
                  'ಐಚ್ಛಿಕ: ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಮಾತ್ರ ಉಳಿಸಿ (ಪೂರ್ವನಿಯೋಜಿತವಾಗಿ ಆಫ್ ಆಗಿದೆ).'
                )}
              </strong>{' '}
              {tr(
                'Shared-device warning: anyone using this browser profile could view saved codes. Do not enable on public or shared computers. Never synced to your CiviTrack account.',
                'ಹಂಚಿದ-ಸಾಧನ ಎಚ್ಚರಿಕೆ: ಈ ಬ್ರೌಸರ್ ಪ್ರೊಫೈಲ್ ಬಳಸುವ ಯಾರಾದರೂ ಉಳಿಸಿದ ಕೋಡ್‌ಗಳನ್ನು ನೋಡಬಹುದು. ಸಾರ್ವಜನಿಕ ಅಥವಾ ಹಂಚಿದ ಕಂಪ್ಯೂಟರ್‌ಗಳಲ್ಲಿ ಸಕ್ರಿಯಗೊಳಿಸಬೇಡಿ. ನಿಮ್ಮ CiviTrack ಖಾತೆಗೆ ಎಂದಿಗೂ ಸಿಂಕ್ ಆಗುವುದಿಲ್ಲ.'
              )}
            </span>
          </label>
        </div>
      )}

      {/* SUB-TAB 1: Shared Support Directory (Active Demo Verified ONLY for citizens) */}
      {subTab === 'directory' && (
        <div className="space-y-4">
          <div className="civic-card space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-extrabold text-forest-900 dark:text-cream-50">
                  {tr(
                    'Shared Support Directory (Demo Verified Services)',
                    'ಹಂಚಿದ ಬೆಂಬಲ ಡೈರೆಕ್ಟರಿ (ಪ್ರದರ್ಶನ ದೃಢೀಕೃತ ಸೇವೆಗಳು)'
                  )}
                </h2>
                <p className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                  {translateBackendMessage(dirDisclaimer, lang)}
                </p>
              </div>
              <span className="civic-pill whitespace-normal break-words text-[10px] leading-snug">
                {lang === 'kn'
                  ? `${resources.length} ಸಕ್ರಿಯ ಪ್ರದರ್ಶನ ದೃಢೀಕೃತ`
                  : `${resources.length} Active Demo Verified`}
              </span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-sage-400" />
                <input
                  type="text"
                  value={dirFilters.search}
                  onChange={(e) => setDirFilters((p) => ({ ...p, search: e.target.value }))}
                  placeholder={tr('Search services...', 'ಸೇವೆಗಳನ್ನು ಹುಡುಕಿ...')}
                  className="w-full rounded-xl border border-sage-200 bg-white py-2 pl-8 pr-3 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                />
              </div>
              <select
                value={dirFilters.category}
                onChange={(e) => setDirFilters((p) => ({ ...p, category: e.target.value }))}
                className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
              >
                <option value="">{tr('All Categories', 'ಎಲ್ಲಾ ವರ್ಗಗಳು')}</option>
                {SUPPORT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {lang === 'kn' ? c.labelKn || c.label : c.label}
                  </option>
                ))}
              </select>
              <select
                value={dirFilters.district}
                onChange={(e) => setDirFilters((p) => ({ ...p, district: e.target.value }))}
                className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
              >
                <option value="All">{tr('All Districts', 'ಎಲ್ಲಾ ಜಿಲ್ಲೆಗಳು')}</option>
                {districts.map((d) => (
                  <option key={d} value={d}>
                    {translateDistrict(d, lang)}
                  </option>
                ))}
              </select>
              <select
                value={dirFilters.service_mode}
                onChange={(e) => setDirFilters((p) => ({ ...p, service_mode: e.target.value }))}
                className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
              >
                <option value="">{tr('All Modes', 'ಎಲ್ಲಾ ವಿಧಾನಗಳು')}</option>
                {SERVICE_MODES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {lang === 'kn' ? m.labelKn || m.label : m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {dirLoading ? (
            <LoadingState label={tr('Loading shared Support Directory...', 'ಹಂಚಿದ ಬೆಂಬಲ ಡೈರೆಕ್ಟರಿ ಲೋಡ್ ಆಗುತ್ತಿದೆ...')} />
          ) : resources.length === 0 ? (
            <EmptyState
              title={tr('No matching Demo Verified services', 'ಹೊಂದುವ ಪ್ರದರ್ಶನ ದೃಢೀಕೃತ ಸೇವೆಗಳಿಲ್ಲ')}
              description={tr(
                'Try clearing your search or category filter.',
                'ನಿಮ್ಮ ಹುಡುಕಾಟ ಅಥವಾ ವರ್ಗ ಫಿಲ್ಟರ್ ತೆರವುಗೊಳಿಸಿ ಪ್ರಯತ್ನಿಸಿ.'
              )}
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {resources.map((res) => (
                <div key={res.id} className="civic-card flex flex-col justify-between p-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="civic-pill whitespace-normal break-words text-[10px] leading-snug">
                        {labelFor(SUPPORT_CATEGORIES, res.category, lang)}
                      </span>
                      <span className="inline-flex items-center gap-1 whitespace-normal break-words rounded-full bg-sage-100 px-2 py-0.5 text-[10px] font-semibold leading-snug text-forest-800 dark:bg-forest-900/60 dark:text-sage-200">
                        <BadgeCheck className="h-3 w-3 shrink-0" />
                        {translateVerificationLabel(res.verification_label, lang)}
                      </span>
                      <span className="whitespace-normal break-words rounded-full bg-cream-200 px-2 py-0.5 text-[10px] font-semibold leading-snug text-charcoal-700 dark:bg-charcoal-700 dark:text-sage-200">
                        {labelFor(COST_TYPES, res.cost_type, lang)}
                      </span>
                    </div>

                    <h3 className="mt-3 text-base font-bold text-forest-900 dark:text-cream-50">
                      {translateSupportText(res.title, lang)}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-charcoal-600 dark:text-sage-200/85">
                      {translateSupportText(res.description, lang)}
                    </p>

                    <div className="mt-3 space-y-1 text-[11px] leading-relaxed text-charcoal-600 dark:text-sage-300">
                      <div>
                        <strong>{tr('Area:', 'ಪ್ರದೇಶ:')}</strong> {translateDistrict(res.district, lang)}
                        {res.zone ? ` · ${translateZone(res.zone, lang)}` : ''}
                      </div>
                      <div>
                        <strong>{tr('Mode:', 'ವಿಧಾನ:')}</strong> {labelFor(SERVICE_MODES, res.service_mode, lang)} ·{' '}
                        <strong>{tr('Hours:', 'ಸಮಯ:')}</strong> {translateSupportText(res.availability_hours, lang)}
                      </div>
                      {res.languages?.length > 0 && (
                        <div>
                          <strong>{tr('Languages:', 'ಭಾಷೆಗಳು:')}</strong>{' '}
                          {res.languages.map((l) => translateSupportText(l, lang)).join(', ')}
                        </div>
                      )}
                      <div className="rounded-lg bg-sage-50 p-2 font-medium text-forest-800 dark:bg-charcoal-900 dark:text-sage-200">
                        {String(res.title || '').includes('Digital Self-Limit')
                          ? tr(
                              'Self-guided digital resource (available directly in Optional Wellness Tips).',
                              'ಸ್ವಯಂ-ಮಾರ್ಗದರ್ಶಿತ ಡಿಜಿಟಲ್ ಸಂಪನ್ಮೂಲ (ಐಚ್ಛಿಕ ಆರೋಗ್ಯ ಸಲಹೆಗಳಲ್ಲಿ ನೇರವಾಗಿ ಲಭ್ಯವಿದೆ).'
                            )
                          : translateSupportText(res.contact_info, lang)}
                      </div>
                    </div>
                  </div>

                  {String(res.title || '').includes('Digital Self-Limit') ? (
                    <button
                      type="button"
                      onClick={() => setSubTab('wellness')}
                      className="btn-primary mt-4 w-full whitespace-normal break-words py-2.5 text-xs leading-snug"
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      {tr('Open Self-Help Guide', 'ಸ್ವಯಂ-ಸಹಾಯ ಮಾರ್ಗದರ್ಶಿ ತೆರೆಯಿರಿ')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openRequestModal(res)}
                      className="btn-primary mt-4 w-full whitespace-normal break-words py-2.5 text-xs leading-snug"
                    >
                      <HeartHandshake className="h-3.5 w-3.5 shrink-0" />
                      {tr('Request Support (Anonymous / Confidential)', 'ಬೆಂಬಲ ಕೋರಿ (ಅನಾಮಧೇಯ / ಗೌಪ್ಯ)')}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: Track My Requests */}
      {subTab === 'track' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-4">
            <form onSubmit={handleTrackSubmit} className="civic-card space-y-3.5 p-5">
              <h2 className="text-base font-extrabold text-forest-900 dark:text-cream-50">
                {tr('Track a Request', 'ವಿನಂತಿಯನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ')}
              </h2>
              <p className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                {tr(
                  'Enter your referral code and one-time passcode. No citizen account link is used.',
                  'ನಿಮ್ಮ ಶಿಫಾರಸು ಕೋಡ್ ಮತ್ತು ಏಕ-ಬಾರಿಯ ಪಾಸ್‌ಕೋಡ್ ನಮೂದಿಸಿ. ಯಾವುದೇ ನಾಗರಿಕ ಖಾತೆ ಲಿಂಕ್ ಬಳಸುವುದಿಲ್ಲ.'
                )}
              </p>
              <div>
                <label className="mb-1 block text-xs font-semibold">{tr('Referral Code', 'ಶಿಫಾರಸು ಕೋಡ್')}</label>
                <input
                  type="text"
                  required
                  value={trackCode}
                  onChange={(e) => setTrackCode(e.target.value)}
                  placeholder="REF-ANON-XXXX"
                  className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 font-mono text-xs uppercase dark:border-charcoal-600 dark:bg-charcoal-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">{tr('Access Passcode', 'ಪ್ರವೇಶ ಪಾಸ್‌ಕೋಡ್')}</label>
                <div className="relative">
                  <input
                    type={showTrackPasscode ? 'text' : 'password'}
                    required
                    value={trackPasscode}
                    onChange={(e) => setTrackPasscode(e.target.value)}
                    placeholder="XXXX-XXXX-XXXX-XXXX"
                    className="w-full rounded-xl border border-sage-200 bg-white py-2 pl-3 pr-9 font-mono text-xs uppercase dark:border-charcoal-600 dark:bg-charcoal-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowTrackPasscode((v) => !v)}
                    className="absolute right-2.5 top-2 text-charcoal-600 hover:text-forest-900 dark:text-sage-300"
                    aria-label={showTrackPasscode ? tr('Hide access passcode', 'ಪಾಸ್‌ಕೋಡ್ ಮರೆಮಾಡಿ') : tr('Show access passcode', 'ಪಾಸ್‌ಕೋಡ್ ತೋರಿಸಿ')}
                  >
                    {showTrackPasscode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={trackingLoading}
                className="btn-primary w-full whitespace-normal break-words py-2.5 text-xs leading-snug"
              >
                {trackingLoading
                  ? tr('Checking...', 'ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...')
                  : tr('Open Private Tracking Timeline', 'ಖಾಸಗಿ ಟ್ರ್ಯಾಕಿಂಗ್ ಸಮಯರೇಖೆ ತೆರೆಯಿರಿ')}
              </button>
            </form>

            {/* Optional browser-local credentials */}
            <div className="civic-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-forest-900 dark:text-cream-50">
                  {tr('Saved in This Browser', 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ')} ({savedCreds.length})
                </h3>
                {savedCreds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSavedCreds(clearAllSavedCredentials())}
                    className="inline-flex items-center gap-1 whitespace-normal break-words text-[11px] font-semibold text-rose-700 hover:underline dark:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3 shrink-0" /> {tr('Clear All', 'ಎಲ್ಲಾ ತೆರವುಗೊಳಿಸಿ')}
                  </button>
                )}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-charcoal-600 dark:text-sage-300">
                {tr(
                  'Opt-in only (disabled by default). Stored locally on this device — avoid on shared computers.',
                  'ಸ್ವಯಂಪ್ರೇರಿತ ಆಯ್ಕೆ ಮಾತ್ರ (ಪೂರ್ವನಿಯೋಜಿತವಾಗಿ ಆಫ್). ಈ ಸಾಧನದಲ್ಲಿ ಮಾತ್ರ ಸ್ಥಳೀಯವಾಗಿ ಉಳಿಸಲಾಗಿದೆ — ಹಂಚಿದ ಕಂಪ್ಯೂಟರ್‌ಗಳಲ್ಲಿ ಬಳಸಬೇಡಿ.'
                )}
              </p>
              {savedCreds.length === 0 ? (
                <p className="mt-3 text-xs text-charcoal-600/80 dark:text-sage-300/75">
                  {tr('No credentials saved in this browser.', 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಯಾವುದೇ ವಿವರಗಳನ್ನು ಉಳಿಸಲಾಗಿಲ್ಲ.')}
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {savedCreds.map((item) => (
                    <div
                      key={item.referral_code}
                      className="flex items-center justify-between gap-2 rounded-xl border border-sage-200 bg-sage-50/70 p-2.5 text-xs dark:border-charcoal-700 dark:bg-charcoal-900"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setTrackCode(item.referral_code);
                          setTrackPasscode(item.access_passcode);
                          fetchTracked(item.referral_code, item.access_passcode);
                        }}
                        className="text-left hover:underline"
                      >
                        <div className="font-mono font-bold">{item.referral_code}</div>
                        <div className="text-[10px] text-charcoal-600 dark:text-sage-300">
                          {translateMode(item.referral_mode, lang)} · {item.resource_title || tr('Support Service', 'ಬೆಂಬಲ ಸೇವೆ')}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSavedCreds(removeSavedCredential(item.referral_code))}
                        className="rounded p-1 text-rose-600 hover:bg-rose-50 dark:text-rose-300"
                        aria-label={`${tr('Remove', 'ತೆಗೆದುಹಾಕಿ')} ${item.referral_code}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Collapsible fictional demo credentials */}
            {demoCreds.length > 0 && (
              <div className="civic-card p-4">
                <button
                  type="button"
                  onClick={() => setShowDemoCreds((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 text-left text-xs font-bold leading-snug text-forest-800 dark:text-marigold-300"
                >
                  <span>
                    {tr(
                      'Try Fictional Demo Tracking Credentials',
                      'ಕಾಲ್ಪನಿಕ ಪ್ರದರ್ಶನ ಟ್ರ್ಯಾಕಿಂಗ್ ವಿವರಗಳನ್ನು ಪ್ರಯತ್ನಿಸಿ'
                    )}
                  </span>
                  <span>{showDemoCreds ? '−' : '+'}</span>
                </button>
                {showDemoCreds && (
                  <div className="mt-3 space-y-2.5">
                    <p className="text-[11px] leading-relaxed text-charcoal-600 dark:text-sage-300">
                      {tr(
                        'Fictional seeded sample records for walkthrough only — not real citizen requests.',
                        'ಪರಿಚಯಕ್ಕಾಗಿ ಮಾತ್ರ ಕಾಲ್ಪನಿಕ ಮಾದರಿ ದಾಖಲೆಗಳು — ನೈಜ ನಾಗರಿಕ ವಿನಂತಿಗಳಲ್ಲ.'
                      )}
                    </p>
                    {demoCreds.map((dc) => (
                      <div
                        key={dc.referral_code}
                        className="rounded-xl bg-sage-50 p-2.5 text-[11px] dark:bg-charcoal-900"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-bold">{dc.referral_code}</span>
                          <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold dark:bg-charcoal-800">
                            {translateMode(dc.referral_mode, lang)}
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-charcoal-600 dark:text-sage-300">
                          {dc.access_passcode}
                        </div>
                        <p className="mt-1 text-[10px] text-charcoal-600 dark:text-sage-300">
                          {translateBackendMessage(dc.description, lang)}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setTrackCode(dc.referral_code);
                            setTrackPasscode(dc.access_passcode);
                            fetchTracked(dc.referral_code, dc.access_passcode);
                          }}
                          className="mt-1.5 text-[11px] font-semibold text-forest-700 underline dark:text-marigold-300"
                        >
                          {tr('Load Demo Record →', 'ಪ್ರದರ್ಶನ ದಾಖಲೆ ಲೋಡ್ ಮಾಡಿ →')}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-8">
            {!tracked ? (
              <EmptyState
                title={tr('No tracking record loaded', 'ಯಾವುದೇ ಟ್ರ್ಯಾಕಿಂಗ್ ದಾಖಲೆ ಲೋಡ್ ಆಗಿಲ್ಲ')}
                description={tr(
                  'Enter your referral code and one-time passcode on the left (or open the fictional demo helper to test).',
                  'ಎಡಭಾಗದಲ್ಲಿ ನಿಮ್ಮ ಶಿಫಾರಸು ಕೋಡ್ ಮತ್ತು ಏಕ-ಬಾರಿಯ ಪಾಸ್‌ಕೋಡ್ ನಮೂದಿಸಿ (ಅಥವಾ ಪರೀಕ್ಷಿಸಲು ಕಾಲ್ಪನಿಕ ಪ್ರದರ್ಶನ ಸಹಾಯಕವನ್ನು ತೆರೆಯಿರಿ).'
                )}
              />
            ) : (
              <div className="space-y-4">
                <div className="civic-card space-y-4 p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-extrabold text-forest-900 dark:text-cream-50">
                          {tracked.referral_code}
                        </span>
                        <ReferralStatusBadge status={tracked.status} />
                        <span className="whitespace-normal break-words rounded-full bg-sage-100 px-2 py-0.5 text-[10px] font-semibold leading-snug dark:bg-charcoal-700">
                          {translateMode(tracked.referral_mode, lang)}
                        </span>
                        <span className="whitespace-normal break-words rounded-full bg-cream-200 px-2 py-0.5 text-[10px] font-semibold leading-snug dark:bg-charcoal-700">
                          {tracked.data_origin === 'seeded_demo'
                            ? tr('Seeded Fictional Sample', 'ಮಾದರಿ ಕಾಲ್ಪನಿಕ ನಮೂನೆ')
                            : tr('New Demo Request', 'ಹೊಸ ಪ್ರದರ್ಶನ ವಿನಂತಿ')}
                        </span>
                      </div>
                      <h3 className="mt-2 text-base font-bold text-forest-900 dark:text-cream-50">
                        {tracked.resource?.title || tr('Support Service', 'ಬೆಂಬಲ ಸೇವೆ')}
                      </h3>
                      <p className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                        {tr('Topic:', 'ವಿಷಯ:')} {labelFor(SUPPORT_TOPICS, tracked.support_topic, lang)} ·{' '}
                        {tr('Preferred:', 'ಆದ್ಯತೆ:')} {labelFor(PREFERRED_MODES, tracked.preferred_mode, lang)} (
                        {translateTimeWindow(tracked.preferred_time_window, lang)})
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {tracked.permissions?.can_delete_contact && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={handleDeleteContact}
                          className="whitespace-normal break-words rounded-full border border-rose-300 px-3 py-1.5 text-[11px] font-semibold leading-snug text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                        >
                          {tr('Delete Contact Info', 'ಸಂಪರ್ಕ ಮಾಹಿತಿ ಅಳಿಸಿ')}
                        </button>
                      )}
                      {tracked.permissions?.can_withdraw && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={handleWithdraw}
                          className="whitespace-normal break-words rounded-full border border-sage-200 px-3 py-1.5 text-[11px] font-semibold leading-snug text-charcoal-600 hover:bg-sage-100 dark:border-charcoal-600 dark:text-sage-200"
                        >
                          {tr('Withdraw Request', 'ವಿನಂತಿಯನ್ನು ಹಿಂತೆಗೆದುಕೊಳ್ಳಿ')}
                        </button>
                      )}
                    </div>
                  </div>

                  {tracked.referral_mode === 'confidential' && (
                    <div className="rounded-xl border border-sage-200 bg-sage-50 px-3 py-2 text-xs leading-relaxed dark:border-charcoal-700 dark:bg-charcoal-900">
                      {tracked.contact_retained ? (
                        <span>
                          <strong>{tr('Confidential contact stored separately:', 'ಗೌಪ್ಯ ಸಂಪರ್ಕವನ್ನು ಪ್ರತ್ಯೇಕವಾಗಿ ಉಳಿಸಲಾಗಿದೆ:')}</strong>{' '}
                          {translateContactMethod(tracked.contact_method, lang)} ({tracked.masked_contact_summary}).{' '}
                          {tr(
                            'Visible only to authorised healthcare personnel.',
                            'ಅಧಿಕೃತ ಆರೋಗ್ಯ ಸಿಬ್ಬಂದಿಗೆ ಮಾತ್ರ ಗೋಚರಿಸುತ್ತದೆ.'
                          )}
                        </span>
                      ) : (
                        <span>
                          <strong>{tr('Confidential contact deleted.', 'ಗೌಪ್ಯ ಸಂಪರ್ಕವನ್ನು ಅಳಿಸಲಾಗಿದೆ.')}</strong>{' '}
                          {tr(
                            'Only non-identifying status and timeline records remain.',
                            'ಗುರುತಿಸದ ಸ್ಥಿತಿ ಮತ್ತು ಸಮಯರೇಖೆಯ ದಾಖಲೆಗಳು ಮಾತ್ರ ಉಳಿದಿವೆ.'
                          )}
                        </span>
                      )}
                    </div>
                  )}

                  <StatusStepper status={tracked.status} />
                </div>

                {/* Confirmation Gate */}
                {tracked.permissions?.can_confirm && (
                  <div className="civic-card border-emerald-400/50 bg-emerald-50/40 p-5 dark:border-emerald-700/50 dark:bg-emerald-950/20">
                    <h4 className="flex items-center gap-2 text-sm font-bold text-forest-900 dark:text-cream-50">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                      {tr('Confirm Whether Support Was Received', 'ಬೆಂಬಲ ಸ್ವೀಕರಿಸಲಾಗಿದೆಯೇ ಎಂದು ದೃಢೀಕರಿಸಿ')}
                    </h4>
                    <p className="mt-1 text-xs text-charcoal-600 dark:text-sage-300">
                      {tr(
                        'Do not include personal contact info or names in this optional note.',
                        'ಈ ಐಚ್ಛಿಕ ಟಿಪ್ಪಣಿಯಲ್ಲಿ ವೈಯಕ್ತಿಕ ಸಂಪರ್ಕ ಮಾಹಿತಿ ಅಥವಾ ಹೆಸರುಗಳನ್ನು ಸೇರಿಸಬೇಡಿ.'
                      )}
                    </p>
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={confirmNote}
                      onChange={(e) => setConfirmNote(e.target.value)}
                      placeholder={tr('Optional non-identifying note...', 'ಐಚ್ಛಿಕ ಗುರುತಿಸದ ಟಿಪ್ಪಣಿ...')}
                      className="mt-2.5 w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                    />
                    <div className="mt-3 flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleConfirm('received')}
                        className="btn-primary whitespace-normal break-words px-4 py-2 text-xs leading-snug"
                      >
                        {tr('Yes, Support Received', 'ಹೌದು, ಬೆಂಬಲ ಸ್ವೀಕರಿಸಲಾಗಿದೆ')}
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleConfirm('needs_more_help')}
                        className="btn-secondary whitespace-normal break-words px-4 py-2 text-xs leading-snug"
                      >
                        {tr('Need More Help', 'ಹೆಚ್ಚಿನ ಸಹಾಯ ಬೇಕು')}
                      </button>
                    </div>
                  </div>
                )}

                {/* Optional post-receipt feedback */}
                {tracked.permissions?.can_feedback && (
                  <form onSubmit={handleFeedback} className="civic-card space-y-3 p-5">
                    <h4 className="flex items-center gap-2 text-sm font-bold text-forest-900 dark:text-cream-50">
                      <Star className="h-4 w-4 shrink-0 text-marigold-500" />
                      {tr('Optional Feedback (Post-Receipt Only)', 'ಐಚ್ಛಿಕ ಪ್ರತಿಕ್ರಿಯೆ (ಬೆಂಬಲ ಪಡೆದ ನಂತರ ಮಾತ್ರ)')}
                    </h4>
                    <p className="text-xs text-charcoal-600 dark:text-sage-300">
                      {tr(
                        'Completely optional. Do not enter names, phone numbers, or emails.',
                        'ಸಂಪೂರ್ಣವಾಗಿ ಐಚ್ಛಿಕ. ಹೆಸರುಗಳು, ದೂರವಾಣಿ ಸಂಖ್ಯೆಗಳು ಅಥವಾ ಇಮೇಲ್‌ಗಳನ್ನು ನಮೂದಿಸಬೇಡಿ.'
                      )}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">{tr('Rating (1–5)', 'ರೇಟಿಂಗ್ (1–5)')}</label>
                        <select
                          value={feedbackForm.rating}
                          onChange={(e) =>
                            setFeedbackForm((p) => ({ ...p, rating: Number(e.target.value) }))
                          }
                          className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} / 5
                            </option>
                          ))}
                        </select>
                      </div>
                      <label className="flex items-center gap-2 pt-5 text-xs font-medium">
                        <input
                          type="checkbox"
                          checked={feedbackForm.helpful}
                          onChange={(e) =>
                            setFeedbackForm((p) => ({ ...p, helpful: e.target.checked }))
                          }
                          className="h-4 w-4 shrink-0 accent-forest-700"
                        />
                        {tr('Was helpful', 'ಸಹಾಯಕವಾಗಿತ್ತು')}
                      </label>
                      <label className="flex items-center gap-2 pt-5 text-xs font-medium">
                        <input
                          type="checkbox"
                          checked={feedbackForm.would_recommend}
                          onChange={(e) =>
                            setFeedbackForm((p) => ({ ...p, would_recommend: e.target.checked }))
                          }
                          className="h-4 w-4 shrink-0 accent-forest-700"
                        />
                        {tr('Would recommend', 'ಶಿಫಾರಸು ಮಾಡುತ್ತೇನೆ')}
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={feedbackForm.comment}
                      onChange={(e) => setFeedbackForm((p) => ({ ...p, comment: e.target.value }))}
                      placeholder={tr('Optional non-identifying comment...', 'ಐಚ್ಛಿಕ ಗುರುತಿಸದ ಕಾಮೆಂಟ್...')}
                      className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                    />
                    <button
                      type="submit"
                      disabled={actionBusy}
                      className="btn-primary whitespace-normal break-words px-4 py-2 text-xs leading-snug"
                    >
                      {tr('Submit Optional Feedback', 'ಐಚ್ಛಿಕ ಪ್ರತಿಕ್ರಿಯೆ ಸಲ್ಲಿಸಿ')}
                    </button>
                  </form>
                )}

                {tracked.feedback && (
                  <div className="civic-card bg-sage-50/70 p-4 text-xs dark:bg-charcoal-900">
                    <div className="font-bold text-forest-900 dark:text-cream-50">
                      {tr('Feedback Submitted', 'ಪ್ರತಿಕ್ರಿಯೆ ಸಲ್ಲಿಸಲಾಗಿದೆ')} ({tracked.feedback.rating}/5 ·{' '}
                      {tracked.feedback.helpful
                        ? tr('Helpful', 'ಸಹಾಯಕವಾಗಿದೆ')
                        : tr('Needs improvement', 'ಸುಧಾರಣೆ ಅಗತ್ಯವಿದೆ')})
                    </div>
                    {tracked.feedback.comment && (
                      <p className="mt-1 text-charcoal-600 dark:text-sage-300">
                        {tracked.feedback.comment}
                      </p>
                    )}
                  </div>
                )}

                {/* Timeline */}
                <div className="civic-card p-5">
                  <h4 className="mb-3 flex items-center gap-2 text-sm font-bold text-forest-900 dark:text-cream-50">
                    <Clock className="h-4 w-4 shrink-0 text-forest-700 dark:text-marigold-300" />
                    {tr('Private Tracking Timeline', 'ಖಾಸಗಿ ಟ್ರ್ಯಾಕಿಂಗ್ ಸಮಯರೇಖೆ')} ({tracked.timeline.length})
                  </h4>
                  <div className="space-y-2.5">
                    {tracked.timeline.map((ev) => (
                      <div
                        key={ev.id}
                        className={`rounded-xl border p-3 text-xs ${
                          ev.actor_type === 'healthcare'
                            ? 'border-forest-600/30 bg-sage-50 dark:border-forest-600/40 dark:bg-forest-900/25'
                            : 'border-sage-200 bg-white dark:border-charcoal-700 dark:bg-charcoal-900'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-charcoal-600 dark:text-sage-300">
                          <span>
                            {ev.actor_type === 'healthcare'
                              ? tr('Public Health Support Team', 'ಸಾರ್ವಜನಿಕ ಆರೋಗ್ಯ ಬೆಂಬಲ ತಂಡ')
                              : tr('Requester', 'ವಿನಂತಿದಾರ')}{' '}
                            · {translateTimelineEvent(ev.event_type, lang)}
                          </span>
                          <span className="tabular-nums">
                            {new Date(ev.created_at).toLocaleString()}
                          </span>
                        </div>
                        <p className="mt-1 leading-relaxed text-charcoal-900 dark:text-cream-100">
                          {translateBackendMessage(ev.message, lang)}
                        </p>
                      </div>
                    ))}
                  </div>

                  {tracked.permissions?.can_follow_up && (
                    <form onSubmit={handleFollowUp} className="mt-4 space-y-2.5 border-t border-sage-200 pt-4 dark:border-charcoal-700">
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <MessageSquarePlus className="h-3.5 w-3.5 shrink-0 text-forest-700 dark:text-marigold-300" />
                        {tr('Send a Follow-Up', 'ಮುಂದುವರಿದ ಸಂದೇಶ ಕಳುಹಿಸಿ')}
                      </div>
                      <select
                        value={followUpTopic}
                        onChange={(e) => setFollowUpTopic(e.target.value)}
                        className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                      >
                        {FOLLOW_UP_TOPICS.map((ft) => (
                          <option key={ft.value} value={ft.value}>
                            {lang === 'kn' ? ft.labelKn || ft.label : ft.label}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
                        {tr(
                          'Privacy warning: Do not enter names, phone numbers, email addresses, ID numbers, or any identifying information.',
                          'ಗೌಪ್ಯತಾ ಎಚ್ಚರಿಕೆ: ಹೆಸರುಗಳು, ದೂರವಾಣಿ ಸಂಖ್ಯೆಗಳು, ಇಮೇಲ್ ವಿಳಾಸಗಳು, ಗುರುತಿನ ಸಂಖ್ಯೆಗಳು ಅಥವಾ ಯಾವುದೇ ಗುರುತಿಸುವ ಮಾಹಿತಿಯನ್ನು ನಮೂದಿಸಬೇಡಿ.'
                        )}
                      </p>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          type="text"
                          maxLength={500}
                          value={followUpNote}
                          onChange={(e) => setFollowUpNote(e.target.value)}
                          placeholder={tr('Optional non-identifying note...', 'ಐಚ್ಛಿಕ ಗುರುತಿಸದ ಟಿಪ್ಪಣಿ...')}
                          className="flex-1 rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                        />
                        <button
                          type="submit"
                          disabled={followUpSubmitting || actionBusy}
                          aria-busy={followUpSubmitting}
                          className="btn-primary whitespace-normal break-words px-4 py-2 text-xs leading-snug disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <Send className="h-3.5 w-3.5 shrink-0" />{' '}
                          {followUpSubmitting ? tr('Sending…', 'ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ…') : tr('Send', 'ಕಳುಹಿಸಿ')}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: Existing Optional Wellness Tips */}
      {subTab === 'wellness' && (
        <div className="space-y-4">
          {supportData?.early_warning && (
            <div className="civic-card border-marigold-400/50 bg-marigold-300/15 p-5">
              <div className="text-xs font-bold uppercase tracking-wider text-marigold-600 dark:text-marigold-300">
                {tr('Optional Wellness Notice · Non-Diagnostic', 'ಐಚ್ಛಿಕ ಆರೋಗ್ಯ ಸೂಚನೆ · ವೈದ್ಯಕೀಯ ರೋಗನಿರ್ಣಯವಲ್ಲ')}
              </div>
              <p className="mt-1.5 text-sm font-medium leading-relaxed">
                {translateBackendMessage(supportData.early_warning.summary, lang)}
              </p>
            </div>
          )}

          {(supportData?.recommendations || []).length === 0 ? (
            <div className="civic-card flex flex-col items-center gap-3 p-8 text-center">
              <h3 className="text-sm font-bold text-forest-900 dark:text-cream-50">
                {tr('Automated wellness prompts are paused', 'ಸ್ವಯಂಚಾಲಿತ ಆರೋಗ್ಯ ಸಲಹೆಗಳನ್ನು ವಿರಾಮಗೊಳಿಸಲಾಗಿದೆ')}
              </h3>
              <p className="max-w-md text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                {tr(
                  'You can still browse all active Demo Verified services in the Support Directory anytime, or re-enable personalized prompts in Privacy settings.',
                  'ನೀವು ಯಾವಾಗ ಬೇಕಾದರೂ ಬೆಂಬಲ ಡೈರೆಕ್ಟರಿಯಲ್ಲಿ ಸಕ್ರಿಯ ಪ್ರದರ್ಶನ ದೃಢೀಕೃತ ಸೇವೆಗಳನ್ನು ನೋಡಬಹುದು, ಅಥವಾ ಗೌಪ್ಯತಾ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ವೈಯಕ್ತಿಕ ಸಲಹೆಗಳನ್ನು ಮತ್ತೆ ಸಕ್ರಿಯಗೊಳಿಸಬಹುದು.'
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSubTab('directory')}
                  className="btn-primary whitespace-normal break-words px-4 py-2 text-xs leading-snug"
                >
                  {tr('Browse Full Directory', 'ಪೂರ್ಣ ಡೈರೆಕ್ಟರಿ ನೋಡಿ')}
                </button>
                {onOpenPrivacy && (
                  <button
                    type="button"
                    onClick={onOpenPrivacy}
                    className="btn-secondary whitespace-normal break-words px-4 py-2 text-xs leading-snug"
                  >
                    {tr('Privacy Settings', 'ಗೌಪ್ಯತಾ ಸೆಟ್ಟಿಂಗ್‌ಗಳು')}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {supportData.recommendations.map((rec) => {
                const matched =
                  resources.find((r) => r.id === rec.resource_id) ||
                  allVerifiedResources.find((r) => r.id === rec.resource_id);
                return (
                  <div key={rec.resource_id} className="civic-card flex flex-col justify-between p-5">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="civic-pill whitespace-normal break-words text-[10px] leading-snug">
                          {labelFor(SUPPORT_CATEGORIES, rec.category, lang)}
                        </span>
                        <span className="inline-flex items-center gap-1 whitespace-normal break-words rounded-full bg-sage-100 px-2 py-0.5 text-[10px] font-semibold leading-snug text-forest-800 dark:bg-forest-900/60 dark:text-sage-200">
                          <BadgeCheck className="h-3 w-3 shrink-0" /> {tr('Demo Verified', 'ಪ್ರದರ್ಶನ ದೃಢೀಕೃತ')}
                        </span>
                      </div>
                      <h3 className="mt-3 text-base font-bold text-forest-900 dark:text-cream-50">
                        {translateSupportText(rec.title, lang)}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-charcoal-600 dark:text-sage-200/85">
                        {translateSupportText(rec.description, lang)}
                      </p>
                      <p className="mt-3 rounded-lg bg-sage-50 p-2.5 text-[11px] leading-relaxed text-forest-800 dark:bg-charcoal-900 dark:text-sage-200">
                        <strong>{tr('Why shown:', 'ತೋರಿಸಿದ ಕಾರಣ:')}</strong> {translateBackendMessage(rec.why_shown, lang)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        matched
                          ? openRequestModal(matched)
                          : setSubTab('directory')
                      }
                      className="btn-secondary mt-4 w-full whitespace-normal break-words py-2 text-xs leading-snug"
                    >
                      {tr('Request Support', 'ಬೆಂಬಲ ಕೋರಿ')}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Unified Anonymous / Confidential Request Modal */}
      {selectedResource && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="civic-card max-h-[92vh] w-full max-w-2xl overflow-y-auto p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-forest-700 dark:text-marigold-300">
                  <BadgeCheck className="h-3.5 w-3.5 shrink-0" />{' '}
                  {translateVerificationLabel(selectedResource.verification_label, lang)} · {tr('Fictional Demo', 'ಕಾಲ್ಪನಿಕ ಪ್ರದರ್ಶನ')}
                </div>
                <h3 className="mt-1 text-lg font-extrabold text-forest-900 dark:text-cream-50">
                  {tr('Request Support', 'ಬೆಂಬಲ ಕೋರಿ')} — {selectedResource.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalError('');
                  setSelectedResource(null);
                }}
                className="rounded-lg p-1 hover:bg-sage-100 dark:hover:bg-charcoal-700"
                aria-label={tr('Close request modal', 'ವಿನಂತಿ ಕಿಟಕಿಯನ್ನು ಮುಚ್ಚಿ')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReferral} className="mt-5 space-y-4">
              {modalError && <ErrorBanner message={translateBackendMessage(modalError, lang)} />}
              {/* Mode selector */}
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setRequestForm((p) => ({ ...p, referral_mode: 'anonymous' }))}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    requestForm.referral_mode === 'anonymous'
                      ? 'border-forest-700 bg-sage-50 dark:border-marigold-400 dark:bg-charcoal-900'
                      : 'border-sage-200 dark:border-charcoal-700'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-forest-700 dark:text-marigold-300" />
                    {tr('Anonymous Referral', 'ಅನಾಮಧೇಯ ಶಿಫಾರಸು')}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-charcoal-600 dark:text-sage-300">
                    {tr(
                      'Zero name, phone, email, or account ID stored. Track & receive replies via your one-time code + passcode.',
                      'ಹೆಸರು, ದೂರವಾಣಿ, ಇಮೇಲ್ ಅಥವಾ ಖಾತೆ ID ಸಂಗ್ರಹಿಸಲಾಗುವುದಿಲ್ಲ. ನಿಮ್ಮ ಏಕ-ಬಾರಿಯ ಕೋಡ್ ಮತ್ತು ಪಾಸ್‌ಕೋಡ್ ಮೂಲಕ ಟ್ರ್ಯಾಕ್ ಮಾಡಿ ಮತ್ತು ಪ್ರತಿಕ್ರಿಯೆ ಪಡೆಯಿರಿ.'
                    )}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setRequestForm((p) => ({ ...p, referral_mode: 'confidential' }))}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    requestForm.referral_mode === 'confidential'
                      ? 'border-forest-700 bg-sage-50 dark:border-marigold-400 dark:bg-charcoal-900'
                      : 'border-sage-200 dark:border-charcoal-700'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <Lock className="h-4 w-4 shrink-0 text-forest-700 dark:text-marigold-300" />
                    {tr('Confidential Callback', 'ಗೌಪ್ಯ ಕರೆ-ಬ್ಯಾಕ್')}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-charcoal-600 dark:text-sage-300">
                    {tr(
                      'Voluntarily provide demo contact details stored separately for authorised healthcare personnel only. Deletable anytime.',
                      'ಅಧಿಕೃತ ಆರೋಗ್ಯ ಸಿಬ್ಬಂದಿಗಾಗಿ ಮಾತ್ರ ಪ್ರತ್ಯೇಕವಾಗಿ ಸಂಗ್ರಹಿಸಲಾದ ಪ್ರದರ್ಶನ ಸಂಪರ್ಕ ವಿವರಗಳನ್ನು ಸ್ವಯಂಪ್ರೇರಣೆಯಿಂದ ನೀಡಿ. ಯಾವಾಗ ಬೇಕಾದರೂ ಅಳಿಸಬಹುದು.'
                    )}
                  </p>
                </button>
              </div>

              {/* Structured predefined options */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">{tr('Support Topic', 'ಬೆಂಬಲದ ವಿಷಯ')}</label>
                  <select
                    value={requestForm.support_topic}
                    onChange={(e) => setRequestForm((p) => ({ ...p, support_topic: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    {SUPPORT_TOPICS.map((st) => (
                      <option key={st.value} value={st.value}>
                        {lang === 'kn' ? st.labelKn || st.label : st.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">{tr('Preferred Mode', 'ಆದ್ಯತೆಯ ವಿಧಾನ')}</label>
                  <select
                    value={requestForm.preferred_mode}
                    onChange={(e) => setRequestForm((p) => ({ ...p, preferred_mode: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    {PREFERRED_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {lang === 'kn' ? m.labelKn || m.label : m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">{tr('Time Preference', 'ಸಮಯದ ಆದ್ಯತೆ')}</label>
                  <select
                    value={requestForm.preferred_time_window}
                    onChange={(e) =>
                      setRequestForm((p) => ({ ...p, preferred_time_window: e.target.value }))
                    }
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    {PREFERRED_TIME_WINDOWS.map((w) => (
                      <option key={w.value} value={w.value}>
                        {lang === 'kn' ? w.labelKn || w.label : w.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Strictly optional demographics */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">{tr('District (Optional)', 'ಜಿಲ್ಲೆ (ಐಚ್ಛಿಕ)')}</label>
                  <select
                    value={requestForm.district}
                    onChange={(e) => setRequestForm((p) => ({ ...p, district: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    {KARNATAKA_DISTRICTS.map((d) => (
                      <option key={d || 'none'} value={d}>
                        {d ? translateDistrict(d, lang) : tr('Prefer not to say', 'ಹೇಳಲು ಇಚ್ಛಿಸುವುದಿಲ್ಲ')}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">{tr('Area / Zone (Optional)', 'ಪ್ರದೇಶ / ವಲಯ (ಐಚ್ಛಿಕ)')}</label>
                  <input
                    type="text"
                    value={requestForm.zone}
                    onChange={(e) => setRequestForm((p) => ({ ...p, zone: e.target.value }))}
                    placeholder={tr('Skip for extra privacy', 'ಹೆಚ್ಚುವರಿ ಗೌಪ್ಯತೆಗಾಗಿ ಬಿಟ್ಟುಬಿಡಿ')}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">{tr('Age Band (Optional)', 'ವಯೋಮಾನ (ಐಚ್ಛಿಕ)')}</label>
                  <select
                    value={requestForm.age_band}
                    onChange={(e) => setRequestForm((p) => ({ ...p, age_band: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    {AGE_BAND_OPTIONS.map((a) => (
                      <option key={a.value || 'skip'} value={a.value}>
                        {lang === 'kn' ? a.labelKn || a.label : a.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Confidential contact fields */}
              {requestForm.referral_mode === 'confidential' && (
                <div className="space-y-3 rounded-2xl border border-sage-200 bg-sage-50/70 p-4 dark:border-charcoal-700 dark:bg-charcoal-900">
                  <div className="text-xs font-bold text-forest-900 dark:text-cream-50">
                    {tr(
                      'Voluntary Confidential Contact Details (Stored Separately — Demo Data Only)',
                      'ಸ್ವಯಂಪ್ರೇರಿತ ಗೌಪ್ಯ ಸಂಪರ್ಕ ವಿವರಗಳು (ಪ್ರತ್ಯೇಕವಾಗಿ ಸಂಗ್ರಹಿಸಲಾಗಿದೆ — ಪ್ರದರ್ಶನ ಡೇಟಾ ಮಾತ್ರ)'
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        {tr('Preferred Name / Alias (Optional)', 'ಆದ್ಯತೆಯ ಹೆಸರು / ಉಪನಾಮ (ಐಚ್ಛಿಕ)')}
                      </label>
                      <input
                        type="text"
                        value={requestForm.preferred_name}
                        onChange={(e) =>
                          setRequestForm((p) => ({ ...p, preferred_name: e.target.value }))
                        }
                        placeholder={tr('e.g., Demo Alias', 'ಉದಾ., ಪ್ರದರ್ಶನ ಉಪನಾಮ')}
                        className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-800"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{tr('Contact Method', 'ಸಂಪರ್ಕ ವಿಧಾನ')}</label>
                      <select
                        value={requestForm.contact_method}
                        onChange={(e) =>
                          setRequestForm((p) => ({ ...p, contact_method: e.target.value }))
                        }
                        className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-800"
                      >
                        <option value="phone">{tr('Phone (fictional demo number)', 'ದೂರವಾಣಿ (ಕಾಲ್ಪನಿಕ ಪ್ರದರ್ಶನ ಸಂಖ್ಯೆ)')}</option>
                        <option value="email">{tr('Email (fictional demo address)', 'ಇಮೇಲ್ (ಕಾಲ್ಪನಿಕ ಪ್ರದರ್ಶನ ವಿಳಾಸ)')}</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        {requestForm.contact_method === 'email'
                          ? tr('Email Address', 'ಇಮೇಲ್ ವಿಳಾಸ')
                          : tr('Phone Number', 'ದೂರವಾಣಿ ಸಂಖ್ಯೆ')}
                      </label>
                      <input
                        type={requestForm.contact_method === 'email' ? 'email' : 'tel'}
                        required
                        value={requestForm.contact_value}
                        onChange={(e) =>
                          setRequestForm((p) => ({ ...p, contact_value: e.target.value }))
                        }
                        placeholder={
                          requestForm.contact_method === 'email'
                            ? 'demo.resident@civitrack.local'
                            : '+91-90000-00199'
                        }
                        className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-800"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        {tr('Best Time to Reach (Optional)', 'ಸಂಪರ್ಕಿಸಲು ಸೂಕ್ತ ಸಮಯ (ಐಚ್ಛಿಕ)')}
                      </label>
                      <input
                        type="text"
                        value={requestForm.best_time_to_reach}
                        onChange={(e) =>
                          setRequestForm((p) => ({ ...p, best_time_to_reach: e.target.value }))
                        }
                        placeholder={tr('e.g., Weekdays 6–8 PM', 'ಉದಾ., ವಾರದ ದಿನಗಳಲ್ಲಿ 6–8 PM')}
                        className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-800"
                      />
                    </div>
                  </div>
                  <label className="flex items-start gap-2.5 text-xs leading-relaxed">
                    <input
                      type="checkbox"
                      required
                      checked={requestForm.consent_to_contact}
                      onChange={(e) =>
                        setRequestForm((p) => ({ ...p, consent_to_contact: e.target.checked }))
                      }
                      className="mt-0.5 h-4 w-4 shrink-0 rounded accent-forest-700"
                    />
                    <span>
                      {tr(
                        'I voluntarily consent to storing this fictional contact information solely for authorised healthcare personnel to respond. Never shared with admins, shopkeepers, or purchase systems.',
                        'ಅಧಿಕೃತ ಆರೋಗ್ಯ ಸಿಬ್ಬಂದಿ ಪ್ರತಿಕ್ರಿಯಿಸಲು ಮಾತ್ರ ಈ ಕಾಲ್ಪನಿಕ ಸಂಪರ್ಕ ಮಾಹಿತಿಯನ್ನು ಸಂಗ್ರಹಿಸಲು ನಾನು ಸ್ವಯಂಪ್ರೇರಣೆಯಿಂದ ಒಪ್ಪುತ್ತೇನೆ. ಇದನ್ನು ಆಡಳಿತಾಧಿಕಾರಿಗಳು, ಅಂಗಡಿಯವರು ಅಥವಾ ಖರೀದಿ ವ್ಯವಸ್ಥೆಗಳೊಂದಿಗೆ ಎಂದಿಗೂ ಹಂಚಿಕೊಳ್ಳಲಾಗುವುದಿಲ್ಲ.'
                      )}
                    </span>
                  </label>
                </div>
              )}

              {/* Optional note with strong PII warning */}
              <div>
                <div className="mb-1.5 flex items-start gap-2 rounded-xl border border-amber-300/60 bg-amber-50/70 px-3 py-2 text-[11px] leading-relaxed text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    {lang === 'kn' ? (
                      <>
                        ಐಚ್ಛಿಕ ಟಿಪ್ಪಣಿ: <strong>ಹೆಸರುಗಳು, ದೂರವಾಣಿ ಸಂಖ್ಯೆಗಳು, ಇಮೇಲ್ ವಿಳಾಸಗಳು, ಗುರುತಿನ ಸಂಖ್ಯೆಗಳು ಅಥವಾ ಯಾವುದೇ ಗುರುತಿಸುವ ಮಾಹಿತಿಯನ್ನು ನಮೂದಿಸಬೇಡಿ.</strong> ಸರ್ವರ್ ಪರಿಶೀಲನೆಯು ಸ್ಪಷ್ಟ ಸಂಪರ್ಕ ವಿವರಗಳನ್ನು ತಿರಸ್ಕರಿಸುತ್ತದೆ.
                      </>
                    ) : (
                      <>
                        Optional note: <strong>Do not enter names, phone numbers, email addresses, ID numbers, or any identifying information.</strong> Server validation rejects obvious contact details.
                      </>
                    )}
                  </span>
                </div>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={requestForm.request_summary}
                  onChange={(e) =>
                    setRequestForm((p) => ({ ...p, request_summary: e.target.value }))
                  }
                  placeholder={tr(
                    'Optional non-identifying note (leave blank if you prefer)...',
                    'ಐಚ್ಛಿಕ ಗುರುತಿಸದ ಟಿಪ್ಪಣಿ (ಬೇಕಾದರೆ ಖಾಲಿ ಬಿಡಿ)...'
                  )}
                  className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setModalError('');
                    setSelectedResource(null);
                  }}
                  className="btn-secondary whitespace-normal break-words px-4 py-2 text-xs leading-snug"
                >
                  {tr('Cancel', 'ರದ್ದುಗೊಳಿಸಿ')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary whitespace-normal break-words px-5 py-2 text-xs leading-snug"
                >
                  {submitting
                    ? tr('Submitting...', 'ಸಲ್ಲಿಸಲಾಗುತ್ತಿದೆ...')
                    : requestForm.referral_mode === 'anonymous'
                      ? tr('Submit Anonymous Request', 'ಅನಾಮಧೇಯ ವಿನಂತಿ ಸಲ್ಲಿಸಿ')
                      : tr('Submit Confidential Request', 'ಗೌಪ್ಯ ವಿನಂತಿ ಸಲ್ಲಿಸಿ')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
