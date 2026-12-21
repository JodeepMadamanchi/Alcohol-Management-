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

function ReferralStatusBadge({ status }) {
  const meta = REFERRAL_STATUS_META[status] || {
    label: String(status || '').replace(/_/g, ' '),
    cls: 'bg-sage-100 text-charcoal-700 dark:bg-charcoal-700 dark:text-sage-200',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.cls}`}>
      {meta.label}
    </span>
  );
}

function StatusStepper({ status }) {
  if (status === 'withdrawn') {
    return (
      <div className="rounded-xl border border-rose-300/60 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
        This voluntary request was withdrawn. You can submit a new request anytime from the Support Directory.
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
                className={`text-[10px] font-semibold leading-tight ${
                  done ? 'text-forest-900 dark:text-cream-50' : 'text-charcoal-600/70 dark:text-sage-300/70'
                }`}
              >
                {step.label}
              </div>
            </div>
          );
        })}
      </div>
      {status === 'needs_more_help' && (
        <div className="rounded-xl bg-amber-100/70 px-3 py-1.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          Additional help requested — awaiting follow-up from the healthcare support team.
        </div>
      )}
    </div>
  );
}

export function CitizenSupportSection({ supportData, onOpenPrivacy }) {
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
        `Request ${res.referral_code} created. Copy or download your one-time passcode below before closing the receipt.`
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
      setSuccess(`${label} copied to clipboard.`);
    } catch {
      setError(`Could not copy ${label}. Please select and copy it manually.`);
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
      setSuccess('Follow-up added to your private tracking timeline.');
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
          ? 'Thank you for confirming. Optional feedback is now unlocked below.'
          : 'Your request for additional help has been flagged for the healthcare support team.'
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
      setSuccess('Optional feedback recorded. Thank you for helping improve support quality.');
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
      setSuccess('Your voluntary request has been withdrawn.');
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
      setSuccess('Your confidential contact information has been deleted from the server.');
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-forest-600/30 bg-sage-50 px-4 py-3 text-xs text-forest-900 dark:border-forest-500/40 dark:bg-forest-900/30 dark:text-sage-100">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-forest-700 dark:text-marigold-300" />
          <span>
            <strong>Simulated Demo Support System:</strong> All listings, contacts, and tracking
            records are fictional demo data — never linked to your purchase history, risk scores, or
            regulatory decisions.
          </span>
        </div>
        <span className="civic-pill text-[10px]">Fictional Prototype</span>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'directory', label: 'Support Directory', icon: BookOpen },
          { id: 'track', label: 'Track My Requests', icon: KeyRound },
          { id: 'wellness', label: 'Optional Wellness Tips', icon: Sparkles },
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-forest-900 text-cream-50 dark:bg-marigold-400 dark:text-charcoal-950'
                  : 'border border-sage-200 bg-cream-50 text-charcoal-600 hover:bg-sage-100 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      <ErrorBanner message={error} onRetry={subTab === 'directory' ? loadDirectory : undefined} />
      <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

      {/* One-time passcode receipt card */}
      {receipt && (
        <div className="civic-card border-marigold-400/70 bg-marigold-300/10 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-marigold-600 dark:text-marigold-300">
                <KeyRound className="h-3.5 w-3.5" />
                One-Time Tracking Receipt · Save Now
              </div>
              <h3 className="mt-1 text-base font-extrabold text-forest-900 dark:text-cream-50">
                {receipt.resource_title} ({receipt.referral_mode === 'anonymous' ? 'Anonymous' : 'Confidential'})
              </h3>
              <p className="mt-1 text-xs text-charcoal-600 dark:text-sage-200">{receipt.note}</p>
            </div>
            <button
              type="button"
              onClick={() => setReceipt(null)}
              className="rounded-lg p-1 text-charcoal-600 hover:bg-sage-100 dark:text-sage-300 dark:hover:bg-charcoal-700"
              aria-label="Dismiss receipt"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-sage-200 bg-white p-3 dark:border-charcoal-600 dark:bg-charcoal-900">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-charcoal-600 dark:text-sage-300">
                Referral Code
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold">{receipt.referral_code}</span>
                <button
                  type="button"
                  onClick={() => copyText(receipt.referral_code, 'Referral code')}
                  className="inline-flex items-center gap-1 rounded-lg border border-sage-200 px-2 py-1 text-[11px] font-semibold hover:bg-sage-50 dark:border-charcoal-600 dark:hover:bg-charcoal-800"
                >
                  <Copy className="h-3 w-3" /> Copy
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-sage-200 bg-white p-3 dark:border-charcoal-600 dark:bg-charcoal-900">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-charcoal-600 dark:text-sage-300">
                One-Time Access Passcode
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold">
                  {showPasscodeInReceipt ? receipt.access_passcode : '••••-••••-••••-••••'}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowPasscodeInReceipt((v) => !v)}
                    className="rounded-lg border border-sage-200 p-1 hover:bg-sage-50 dark:border-charcoal-600"
                    aria-label="Toggle passcode visibility"
                  >
                    {showPasscodeInReceipt ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(receipt.access_passcode, 'Access passcode')}
                    className="inline-flex items-center gap-1 rounded-lg border border-sage-200 px-2 py-1 text-[11px] font-semibold hover:bg-sage-50 dark:border-charcoal-600 dark:hover:bg-charcoal-800"
                  >
                    <Copy className="h-3 w-3" /> Copy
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
                  'Tracking credentials'
                )
              }
              className="btn-secondary px-4 py-2 text-xs"
            >
              <Copy className="h-3.5 w-3.5" /> Copy Both
            </button>
            <button
              type="button"
              onClick={() => downloadReceiptFile(receipt)}
              className="btn-secondary px-4 py-2 text-xs"
            >
              <Download className="h-3.5 w-3.5" /> Download Receipt (.txt)
            </button>
            <button
              type="button"
              onClick={() => fetchTracked(receipt.referral_code, receipt.access_passcode)}
              className="btn-primary px-4 py-2 text-xs"
            >
              Track Now
            </button>
          </div>

          <label className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-300/60 bg-amber-50/70 p-3 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100">
            <input
              type="checkbox"
              checked={saveReceiptInBrowser}
              onChange={(e) => handleToggleSaveReceipt(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-forest-700"
            />
            <span>
              <strong>Optional: Save credential in this browser only (off by default).</strong>{' '}
              Shared-device warning: anyone using this browser profile could view saved codes. Do
              not enable on public or shared computers. Never synced to your CiviTrack account.
            </span>
          </label>
        </div>
      )}

      {/* SUB-TAB 1: Shared Support Directory (Active Demo Verified ONLY for citizens) */}
      {subTab === 'directory' && (
        <div className="space-y-4">
          <div className="civic-card space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-forest-900 dark:text-cream-50">
                  Shared Support Directory (Demo Verified Services)
                </h2>
                <p className="text-xs text-charcoal-600 dark:text-sage-300">{dirDisclaimer}</p>
              </div>
              <span className="civic-pill text-[10px]">{resources.length} Active Demo Verified</span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-sage-400" />
                <input
                  type="text"
                  value={dirFilters.search}
                  onChange={(e) => setDirFilters((p) => ({ ...p, search: e.target.value }))}
                  placeholder="Search services..."
                  className="w-full rounded-xl border border-sage-200 bg-white py-2 pl-8 pr-3 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                />
              </div>
              <select
                value={dirFilters.category}
                onChange={(e) => setDirFilters((p) => ({ ...p, category: e.target.value }))}
                className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
              >
                <option value="">All Categories</option>
                {SUPPORT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                value={dirFilters.district}
                onChange={(e) => setDirFilters((p) => ({ ...p, district: e.target.value }))}
                className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
              >
                <option value="All">All Districts</option>
                {districts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                value={dirFilters.service_mode}
                onChange={(e) => setDirFilters((p) => ({ ...p, service_mode: e.target.value }))}
                className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
              >
                <option value="">All Modes</option>
                {SERVICE_MODES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {dirLoading ? (
            <LoadingState label="Loading shared Support Directory..." />
          ) : resources.length === 0 ? (
            <EmptyState
              title="No matching Demo Verified services"
              description="Try clearing your search or category filter."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {resources.map((res) => (
                <div key={res.id} className="civic-card flex flex-col justify-between p-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="civic-pill text-[10px] capitalize">
                        {labelFor(SUPPORT_CATEGORIES, res.category)}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-sage-100 px-2 py-0.5 text-[10px] font-semibold text-forest-800 dark:bg-forest-900/60 dark:text-sage-200">
                        <BadgeCheck className="h-3 w-3" />
                        {res.verification_label}
                      </span>
                      <span className="rounded-full bg-cream-200 px-2 py-0.5 text-[10px] font-semibold text-charcoal-700 dark:bg-charcoal-700 dark:text-sage-200">
                        {labelFor(COST_TYPES, res.cost_type)}
                      </span>
                    </div>

                    <h3 className="mt-3 text-base font-bold text-forest-900 dark:text-cream-50">
                      {res.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-charcoal-600 dark:text-sage-200/85">
                      {res.description}
                    </p>

                    <div className="mt-3 space-y-1 text-[11px] text-charcoal-600 dark:text-sage-300">
                      <div>
                        <strong>Area:</strong> {res.district}
                        {res.zone ? ` · ${res.zone}` : ''}
                      </div>
                      <div>
                        <strong>Mode:</strong> {labelFor(SERVICE_MODES, res.service_mode)} ·{' '}
                        <strong>Hours:</strong> {res.availability_hours}
                      </div>
                      {res.languages?.length > 0 && (
                        <div>
                          <strong>Languages:</strong> {res.languages.join(', ')}
                        </div>
                      )}
                      <div className="rounded-lg bg-sage-50 p-2 font-medium text-forest-800 dark:bg-charcoal-900 dark:text-sage-200">
                        {String(res.title || '').includes('Digital Self-Limit')
                          ? 'Self-guided digital resource (available directly in Optional Wellness Tips).'
                          : res.contact_info}
                      </div>
                    </div>
                  </div>

                  {String(res.title || '').includes('Digital Self-Limit') ? (
                    <button
                      type="button"
                      onClick={() => setSubTab('wellness')}
                      className="btn-primary mt-4 w-full py-2.5 text-xs"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Open Self-Help Guide
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openRequestModal(res)}
                      className="btn-primary mt-4 w-full py-2.5 text-xs"
                    >
                      <HeartHandshake className="h-3.5 w-3.5" />
                      Request Support (Anonymous / Confidential)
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
                Track a Request
              </h2>
              <p className="text-xs text-charcoal-600 dark:text-sage-300">
                Enter your referral code and one-time passcode. No citizen account link is used.
              </p>
              <div>
                <label className="mb-1 block text-xs font-semibold">Referral Code</label>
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
                <label className="mb-1 block text-xs font-semibold">Access Passcode</label>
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
                    aria-label={showTrackPasscode ? 'Hide access passcode' : 'Show access passcode'}
                  >
                    {showTrackPasscode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
              <button type="submit" disabled={trackingLoading} className="btn-primary w-full py-2.5 text-xs">
                {trackingLoading ? 'Checking...' : 'Open Private Tracking Timeline'}
              </button>
            </form>

            {/* Optional browser-local credentials */}
            <div className="civic-card p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-forest-900 dark:text-cream-50">
                  Saved in This Browser ({savedCreds.length})
                </h3>
                {savedCreds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSavedCreds(clearAllSavedCredentials())}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 hover:underline dark:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" /> Clear All
                  </button>
                )}
              </div>
              <p className="mt-1 text-[11px] text-charcoal-600 dark:text-sage-300">
                Opt-in only (disabled by default). Stored locally on this device — avoid on shared
                computers.
              </p>
              {savedCreds.length === 0 ? (
                <p className="mt-3 text-xs text-charcoal-600/80 dark:text-sage-300/75">
                  No credentials saved in this browser.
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
                        <div className="text-[10px] capitalize text-charcoal-600 dark:text-sage-300">
                          {item.referral_mode} · {item.resource_title || 'Support Service'}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSavedCreds(removeSavedCredential(item.referral_code))}
                        className="rounded p-1 text-rose-600 hover:bg-rose-50 dark:text-rose-300"
                        aria-label={`Remove ${item.referral_code}`}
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
                  className="flex w-full items-center justify-between text-left text-xs font-bold text-forest-800 dark:text-marigold-300"
                >
                  <span>Try Fictional Demo Tracking Credentials</span>
                  <span>{showDemoCreds ? '−' : '+'}</span>
                </button>
                {showDemoCreds && (
                  <div className="mt-3 space-y-2.5">
                    <p className="text-[11px] text-charcoal-600 dark:text-sage-300">
                      Fictional seeded sample records for walkthrough only — not real citizen requests.
                    </p>
                    {demoCreds.map((dc) => (
                      <div
                        key={dc.referral_code}
                        className="rounded-xl bg-sage-50 p-2.5 text-[11px] dark:bg-charcoal-900"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold">{dc.referral_code}</span>
                          <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold capitalize dark:bg-charcoal-800">
                            {dc.referral_mode}
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-charcoal-600 dark:text-sage-300">
                          {dc.access_passcode}
                        </div>
                        <p className="mt-1 text-[10px] text-charcoal-600 dark:text-sage-300">
                          {dc.description}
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
                          Load Demo Record →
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
                title="No tracking record loaded"
                description="Enter your referral code and one-time passcode on the left (or open the fictional demo helper to test)."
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
                        <span className="rounded-full bg-sage-100 px-2 py-0.5 text-[10px] font-semibold capitalize dark:bg-charcoal-700">
                          {tracked.referral_mode}
                        </span>
                        <span className="rounded-full bg-cream-200 px-2 py-0.5 text-[10px] font-semibold dark:bg-charcoal-700">
                          {tracked.data_origin === 'seeded_demo'
                            ? 'Seeded Fictional Sample'
                            : 'New Demo Request'}
                        </span>
                      </div>
                      <h3 className="mt-2 text-base font-bold text-forest-900 dark:text-cream-50">
                        {tracked.resource?.title || 'Support Service'}
                      </h3>
                      <p className="text-xs text-charcoal-600 dark:text-sage-300">
                        Topic: {labelFor(SUPPORT_TOPICS, tracked.support_topic)} · Preferred:{' '}
                        {labelFor(PREFERRED_MODES, tracked.preferred_mode)} ({tracked.preferred_time_window})
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {tracked.permissions?.can_delete_contact && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={handleDeleteContact}
                          className="rounded-full border border-rose-300 px-3 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                        >
                          Delete Contact Info
                        </button>
                      )}
                      {tracked.permissions?.can_withdraw && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={handleWithdraw}
                          className="rounded-full border border-sage-200 px-3 py-1.5 text-[11px] font-semibold text-charcoal-600 hover:bg-sage-100 dark:border-charcoal-600 dark:text-sage-200"
                        >
                          Withdraw Request
                        </button>
                      )}
                    </div>
                  </div>

                  {tracked.referral_mode === 'confidential' && (
                    <div className="rounded-xl border border-sage-200 bg-sage-50 px-3 py-2 text-xs dark:border-charcoal-700 dark:bg-charcoal-900">
                      {tracked.contact_retained ? (
                        <span>
                          <strong>Confidential contact stored separately:</strong>{' '}
                          {tracked.contact_method} ({tracked.masked_contact_summary}). Visible only
                          to authorised healthcare personnel.
                        </span>
                      ) : (
                        <span>
                          <strong>Confidential contact deleted.</strong> Only non-identifying status
                          and timeline records remain.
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
                      <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                      Confirm Whether Support Was Received
                    </h4>
                    <p className="mt-1 text-xs text-charcoal-600 dark:text-sage-300">
                      Do not include personal contact info or names in this optional note.
                    </p>
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={confirmNote}
                      onChange={(e) => setConfirmNote(e.target.value)}
                      placeholder="Optional non-identifying note..."
                      className="mt-2.5 w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                    />
                    <div className="mt-3 flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleConfirm('received')}
                        className="btn-primary px-4 py-2 text-xs"
                      >
                        Yes, Support Received
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleConfirm('needs_more_help')}
                        className="btn-secondary px-4 py-2 text-xs"
                      >
                        Need More Help
                      </button>
                    </div>
                  </div>
                )}

                {/* Optional post-receipt feedback */}
                {tracked.permissions?.can_feedback && (
                  <form onSubmit={handleFeedback} className="civic-card space-y-3 p-5">
                    <h4 className="flex items-center gap-2 text-sm font-bold text-forest-900 dark:text-cream-50">
                      <Star className="h-4 w-4 text-marigold-500" />
                      Optional Feedback (Post-Receipt Only)
                    </h4>
                    <p className="text-xs text-charcoal-600 dark:text-sage-300">
                      Completely optional. Do not enter names, phone numbers, or emails.
                    </p>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold">Rating (1–5)</label>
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
                          className="h-4 w-4 accent-forest-700"
                        />
                        Was helpful
                      </label>
                      <label className="flex items-center gap-2 pt-5 text-xs font-medium">
                        <input
                          type="checkbox"
                          checked={feedbackForm.would_recommend}
                          onChange={(e) =>
                            setFeedbackForm((p) => ({ ...p, would_recommend: e.target.checked }))
                          }
                          className="h-4 w-4 accent-forest-700"
                        />
                        Would recommend
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={feedbackForm.comment}
                      onChange={(e) => setFeedbackForm((p) => ({ ...p, comment: e.target.value }))}
                      placeholder="Optional non-identifying comment..."
                      className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                    />
                    <button type="submit" disabled={actionBusy} className="btn-primary px-4 py-2 text-xs">
                      Submit Optional Feedback
                    </button>
                  </form>
                )}

                {tracked.feedback && (
                  <div className="civic-card bg-sage-50/70 p-4 text-xs dark:bg-charcoal-900">
                    <div className="font-bold text-forest-900 dark:text-cream-50">
                      Feedback Submitted ({tracked.feedback.rating}/5 ·{' '}
                      {tracked.feedback.helpful ? 'Helpful' : 'Needs improvement'})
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
                    <Clock className="h-4 w-4 text-forest-700 dark:text-marigold-300" />
                    Private Tracking Timeline ({tracked.timeline.length})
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
                        <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-charcoal-600 dark:text-sage-300">
                          <span>
                            {ev.actor_type === 'healthcare'
                              ? 'Public Health Support Team'
                              : 'Requester'}{' '}
                            · {ev.event_type.replace(/_/g, ' ')}
                          </span>
                          <span className="tabular-nums">
                            {new Date(ev.created_at).toLocaleString()}
                          </span>
                        </div>
                        <p className="mt-1 text-charcoal-900 dark:text-cream-100">{ev.message}</p>
                      </div>
                    ))}
                  </div>

                  {tracked.permissions?.can_follow_up && (
                    <form onSubmit={handleFollowUp} className="mt-4 space-y-2.5 border-t border-sage-200 pt-4 dark:border-charcoal-700">
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <MessageSquarePlus className="h-3.5 w-3.5 text-forest-700 dark:text-marigold-300" />
                        Send a Follow-Up
                      </div>
                      <select
                        value={followUpTopic}
                        onChange={(e) => setFollowUpTopic(e.target.value)}
                        className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                      >
                        {FOLLOW_UP_TOPICS.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-amber-800 dark:text-amber-300">
                        Privacy warning: Do not enter names, phone numbers, email addresses, ID
                        numbers, or any identifying information.
                      </p>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          type="text"
                          maxLength={500}
                          value={followUpNote}
                          onChange={(e) => setFollowUpNote(e.target.value)}
                          placeholder="Optional non-identifying note..."
                          className="flex-1 rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                        />
                        <button
                          type="submit"
                          disabled={followUpSubmitting || actionBusy}
                          aria-busy={followUpSubmitting}
                          className="btn-primary px-4 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <Send className="h-3.5 w-3.5" /> {followUpSubmitting ? 'Sending…' : 'Send'}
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
                Optional Wellness Notice · Non-Diagnostic
              </div>
              <p className="mt-1.5 text-sm font-medium">{supportData.early_warning.summary}</p>
            </div>
          )}

          {(supportData?.recommendations || []).length === 0 ? (
            <div className="civic-card flex flex-col items-center gap-3 p-8 text-center">
              <h3 className="text-sm font-bold text-forest-900 dark:text-cream-50">
                Automated wellness prompts are paused
              </h3>
              <p className="max-w-md text-xs text-charcoal-600 dark:text-sage-300">
                You can still browse all active Demo Verified services in the Support Directory
                anytime, or re-enable personalized prompts in Privacy settings.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSubTab('directory')}
                  className="btn-primary px-4 py-2 text-xs"
                >
                  Browse Full Directory
                </button>
                {onOpenPrivacy && (
                  <button
                    type="button"
                    onClick={onOpenPrivacy}
                    className="btn-secondary px-4 py-2 text-xs"
                  >
                    Privacy Settings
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
                        <span className="civic-pill text-[10px] capitalize">
                          {labelFor(SUPPORT_CATEGORIES, rec.category)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-sage-100 px-2 py-0.5 text-[10px] font-semibold text-forest-800 dark:bg-forest-900/60 dark:text-sage-200">
                          <BadgeCheck className="h-3 w-3" /> Demo Verified
                        </span>
                      </div>
                      <h3 className="mt-3 text-base font-bold text-forest-900 dark:text-cream-50">
                        {rec.title}
                      </h3>
                      <p className="mt-1.5 text-xs text-charcoal-600 dark:text-sage-200/85">
                        {rec.description}
                      </p>
                      <p className="mt-3 rounded-lg bg-sage-50 p-2.5 text-[11px] text-forest-800 dark:bg-charcoal-900 dark:text-sage-200">
                        <strong>Why shown:</strong> {rec.why_shown}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        matched
                          ? openRequestModal(matched)
                          : setSubTab('directory')
                      }
                      className="btn-secondary mt-4 w-full py-2 text-xs"
                    >
                      Request Support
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
                  <BadgeCheck className="h-3.5 w-3.5" /> {selectedResource.verification_label} · Fictional Demo
                </div>
                <h3 className="mt-1 text-lg font-extrabold text-forest-900 dark:text-cream-50">
                  Request Support — {selectedResource.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalError('');
                  setSelectedResource(null);
                }}
                className="rounded-lg p-1 hover:bg-sage-100 dark:hover:bg-charcoal-700"
                aria-label="Close request modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReferral} className="mt-5 space-y-4">
              {modalError && <ErrorBanner message={modalError} />}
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
                    <ShieldCheck className="h-4 w-4 text-forest-700 dark:text-marigold-300" />
                    Anonymous Referral
                  </div>
                  <p className="mt-1 text-[11px] text-charcoal-600 dark:text-sage-300">
                    Zero name, phone, email, or account ID stored. Track &amp; receive replies via
                    your one-time code + passcode.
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
                    <Lock className="h-4 w-4 text-forest-700 dark:text-marigold-300" />
                    Confidential Callback
                  </div>
                  <p className="mt-1 text-[11px] text-charcoal-600 dark:text-sage-300">
                    Voluntarily provide demo contact details stored separately for authorised
                    healthcare personnel only. Deletable anytime.
                  </p>
                </button>
              </div>

              {/* Structured predefined options */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Support Topic</label>
                  <select
                    value={requestForm.support_topic}
                    onChange={(e) => setRequestForm((p) => ({ ...p, support_topic: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    {SUPPORT_TOPICS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Preferred Mode</label>
                  <select
                    value={requestForm.preferred_mode}
                    onChange={(e) => setRequestForm((p) => ({ ...p, preferred_mode: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    {PREFERRED_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Time Preference</label>
                  <select
                    value={requestForm.preferred_time_window}
                    onChange={(e) =>
                      setRequestForm((p) => ({ ...p, preferred_time_window: e.target.value }))
                    }
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    {PREFERRED_TIME_WINDOWS.map((w) => (
                      <option key={w.value} value={w.value}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Strictly optional demographics */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">District (Optional)</label>
                  <select
                    value={requestForm.district}
                    onChange={(e) => setRequestForm((p) => ({ ...p, district: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    {KARNATAKA_DISTRICTS.map((d) => (
                      <option key={d || 'none'} value={d}>
                        {d || 'Prefer not to say'}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Area / Zone (Optional)</label>
                  <input
                    type="text"
                    value={requestForm.zone}
                    onChange={(e) => setRequestForm((p) => ({ ...p, zone: e.target.value }))}
                    placeholder="Skip for extra privacy"
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Age Band (Optional)</label>
                  <select
                    value={requestForm.age_band}
                    onChange={(e) => setRequestForm((p) => ({ ...p, age_band: e.target.value }))}
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                  >
                    {AGE_BAND_OPTIONS.map((a) => (
                      <option key={a.value || 'skip'} value={a.value}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Confidential contact fields */}
              {requestForm.referral_mode === 'confidential' && (
                <div className="space-y-3 rounded-2xl border border-sage-200 bg-sage-50/70 p-4 dark:border-charcoal-700 dark:bg-charcoal-900">
                  <div className="text-xs font-bold text-forest-900 dark:text-cream-50">
                    Voluntary Confidential Contact Details (Stored Separately — Demo Data Only)
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Preferred Name / Alias (Optional)</label>
                      <input
                        type="text"
                        value={requestForm.preferred_name}
                        onChange={(e) =>
                          setRequestForm((p) => ({ ...p, preferred_name: e.target.value }))
                        }
                        placeholder="e.g., Demo Alias"
                        className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-800"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Contact Method</label>
                      <select
                        value={requestForm.contact_method}
                        onChange={(e) =>
                          setRequestForm((p) => ({ ...p, contact_method: e.target.value }))
                        }
                        className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-800"
                      >
                        <option value="phone">Phone (fictional demo number)</option>
                        <option value="email">Email (fictional demo address)</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        {requestForm.contact_method === 'email' ? 'Email Address' : 'Phone Number'}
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
                      <label className="mb-1 block text-xs font-semibold">Best Time to Reach (Optional)</label>
                      <input
                        type="text"
                        value={requestForm.best_time_to_reach}
                        onChange={(e) =>
                          setRequestForm((p) => ({ ...p, best_time_to_reach: e.target.value }))
                        }
                        placeholder="e.g., Weekdays 6–8 PM"
                        className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-800"
                      />
                    </div>
                  </div>
                  <label className="flex items-start gap-2.5 text-xs">
                    <input
                      type="checkbox"
                      required
                      checked={requestForm.consent_to_contact}
                      onChange={(e) =>
                        setRequestForm((p) => ({ ...p, consent_to_contact: e.target.checked }))
                      }
                      className="mt-0.5 h-4 w-4 rounded accent-forest-700"
                    />
                    <span>
                      I voluntarily consent to storing this fictional contact information solely for
                      authorised healthcare personnel to respond. Never shared with admins,
                      shopkeepers, or purchase systems.
                    </span>
                  </label>
                </div>
              )}

              {/* Optional note with strong PII warning */}
              <div>
                <div className="mb-1.5 flex items-start gap-2 rounded-xl border border-amber-300/60 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Optional note: <strong>Do not enter names, phone numbers, email addresses, ID
                    numbers, or any identifying information.</strong> Server validation rejects
                    obvious contact details.
                  </span>
                </div>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={requestForm.request_summary}
                  onChange={(e) =>
                    setRequestForm((p) => ({ ...p, request_summary: e.target.value }))
                  }
                  placeholder="Optional non-identifying note (leave blank if you prefer)..."
                  className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setModalError('');
                    setSelectedResource(null);
                  }}
                  className="btn-secondary px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="btn-primary px-5 py-2 text-xs">
                  {submitting
                    ? 'Submitting...'
                    : `Submit ${requestForm.referral_mode === 'anonymous' ? 'Anonymous' : 'Confidential'} Request`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
