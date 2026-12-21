import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  CreditCard,
  IdCard,
  Link2,
  Lock,
  Minus,
  Plus,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { CounterQrSvg } from './CounterQrSvg';
import { LiveFaceMatchCard } from './LiveFaceMatchCard';
import { formatDisplayDate, getNextIsoDate } from '../../context/EventRequestsContext';

const SCENARIOS = [
  { id: 'eligible', label: 'Eligible Major (21+)' },
  { id: 'minor', label: 'Minor (Under 21 · Blocked)' },
  { id: 'limit_reached', label: 'Limit Reached' },
  { id: 'mismatch', label: 'Face Mismatch / Spoof' },
  { id: 'no_id', label: 'No Phone & No ID' },
];

const METHOD_TABS = [
  { id: 'app_qr', label: 'Aadhaar App QR', shortTag: 'OVSE-App', icon: Smartphone },
  { id: 'print_qr', label: 'Printed Card Secure QR', shortTag: 'OVSE-PrintQR', icon: QrCode },
  { id: 'alt_id', label: 'Physical Alt ID', shortTag: 'Manual-AltID', icon: IdCard },
];

const ALT_ID_OPTIONS = ['Driving License', 'Voter ID', 'Passport'];

export function VerifyCustomerView({
  terminalId,
  quota,
  eventBoost = null,
  terminalDateMode = 'event_day',
  onTerminalDateModeChange,
  onLogVerification,
  onAuthorizeSale,
  authorizing,
}) {
  const [scenario, setScenario] = useState('eligible');
  const [methodTab, setMethodTab] = useState('app_qr');
  const [simulateProxyAlert, setSimulateProxyAlert] = useState(false);
  const [simulateLowLight, setSimulateLowLight] = useState(false);

  // Step 1 state
  const [step1Done, setStep1Done] = useState(false);
  const [altIdType, setAltIdType] = useState('Driving License');
  const [altIdChecked, setAltIdChecked] = useState(false);

  // Step 2 state
  const [matchState, setMatchState] = useState('idle'); // 'idle' | 'scanning' | 'match' | 'mismatch' | 'low_light'
  const [realFrameScanned, setRealFrameScanned] = useState(false);
  const [resetToken, setResetToken] = useState(0);

  // Units stepper
  const [unitsToIssue, setUnitsToIssue] = useState(1.0);

  // Track last logged outcome key so we don't duplicate logs for the same run
  const lastLoggedKeyRef = useRef('');

  const isAltId = methodTab === 'alt_id';
  const isNoCredential = scenario === 'no_id';
  const isEventBoostActive = Boolean(!isAltId && eventBoost?.isActive);
  const isEventBoostExpired = Boolean(!isAltId && eventBoost?.isExpired);
  const standardDailyCap = Number(quota?.daily_cap ?? 3.5);
  const dailyUsed = Number(quota?.daily_used ?? 1.0);
  const effectiveDailyCap = isEventBoostActive
    ? Number(eventBoost.approvedDailyCap)
    : standardDailyCap;
  const effectiveDailyRemaining =
    scenario === 'limit_reached'
      ? 0.0
      : Math.max(0, Math.round((effectiveDailyCap - dailyUsed) * 10) / 10);
  const weeklyRemaining = Number(quota?.weekly_remaining ?? 7.1);
  const monthlyRemaining = Number(quota?.monthly_remaining ?? 27.3);
  const maxBuyableNow = Math.max(
    0,
    Math.round(Math.min(effectiveDailyRemaining, weeklyRemaining, monthlyRemaining) * 10) / 10
  );
  const limitedByWeekly =
    isEventBoostActive &&
    effectiveDailyRemaining > weeklyRemaining &&
    weeklyRemaining <= monthlyRemaining;
  const maxStepUnits = isEventBoostActive ? Math.max(5.0, maxBuyableNow) : 5.0;

  const resetTerminal = () => {
    setResetToken((n) => n + 1);
    setStep1Done(false);
    setAltIdChecked(false);
    setMatchState('idle');
    setRealFrameScanned(false);
    setUnitsToIssue(1.0);
    lastLoggedKeyRef.current = '';
  };

  const handleScenarioChange = (nextScenario) => {
    setScenario(nextScenario);
    resetTerminal();
    if (nextScenario === 'no_id') {
      onLogVerification?.({
        method: 'None',
        outcome: 'No ID Blocked',
        note: 'No phone or valid physical credential presented — terminal locked.',
      });
    }
  };

  const handleMethodTabChange = (nextTab) => {
    setMethodTab(nextTab);
    setResetToken((n) => n + 1);
    setStep1Done(false);
    setAltIdChecked(false);
    setMatchState('idle');
    setRealFrameScanned(false);
    setUnitsToIssue(1.0);
    lastLoggedKeyRef.current = '';
  };

  // Re-evaluate Step 2 result live when the low-light toggle flips after a REAL completed scan
  useEffect(() => {
    if (isAltId || !step1Done || !realFrameScanned) return;
    if (matchState === 'match' || matchState === 'low_light') {
      if (simulateLowLight && matchState === 'match') {
        setMatchState('low_light');
      } else if (!simulateLowLight && matchState === 'low_light' && scenario !== 'mismatch') {
        setMatchState('match');
      }
    }
  }, [simulateLowLight, isAltId, step1Done, realFrameScanned, matchState, scenario]);

  const logOnce = (key, payload) => {
    if (lastLoggedKeyRef.current === key) return;
    lastLoggedKeyRef.current = key;
    onLogVerification?.(payload);
  };

  const handleStep1Action = () => {
    if (isNoCredential) return;
    setStep1Done(true);
    setMatchState('idle');
    setRealFrameScanned(false);

    if (scenario === 'minor') {
      const mTag = methodTab === 'app_qr' ? 'OVSE-App' : methodTab === 'print_qr' ? 'OVSE-PrintQR' : 'Manual-AltID';
      logOnce(`${scenario}-${methodTab}-minor`, {
        method: mTag,
        outcome: 'Minor Blocked',
        note: 'Selective-disclosure check reported Under 21; sale blocked immediately.',
      });
    }
  };

  const handleAltIdCheckToggle = (checked) => {
    setAltIdChecked(checked);
    setStep1Done(checked && !isNoCredential);
    if (checked && scenario === 'minor') {
      logOnce(`minor-alt-${altIdType}`, {
        method: 'Manual-AltID',
        outcome: 'Minor Blocked',
        note: `Visual ${altIdType} check indicated Under 21; sale blocked.`,
      });
    } else if (checked && !isNoCredential && scenario !== 'minor') {
      logOnce(`alt-check-${scenario}-${altIdType}`, {
        method: 'Manual-AltID',
        outcome: 'Alt-ID Fallback',
        note: `Visual age check confirmed on physical ${altIdType} (unlinked quota).`,
      });
    }
  };

  const handleInvalidateMatch = () => {
    setMatchState('idle');
    setRealFrameScanned(false);
  };

  const handleStartScan = () => {
    if (!step1Done || isAltId || isNoCredential || scenario === 'minor') return;
    setRealFrameScanned(false);
    setMatchState('scanning');
  };

  const handleFinishScan = (outcome, meta) => {
    if (!meta?.hasRealFrame) {
      setMatchState('idle');
      setRealFrameScanned(false);
      return;
    }
    const mTag = methodTab === 'app_qr' ? 'OVSE-App' : 'OVSE-PrintQR';
    setRealFrameScanned(true);
    setMatchState(outcome);
    if (outcome === 'mismatch') {
      logOnce(`${scenario}-${methodTab}-mismatch`, {
        method: mTag,
        outcome: 'Liveness Fail',
        note: 'Face mismatch / presentation spoof suspected in RAM; frame purged.',
      });
    } else if (outcome === 'low_light') {
      const lumaNote = meta?.dimDetected
        ? `Dim lighting detected on live frame (avg luma ${meta.brightness}/255);`
        : 'Dim lighting caused low match confidence;';
      logOnce(`${scenario}-${methodTab}-lowlight`, {
        method: mTag,
        outcome: 'Uncertain Retry',
        note: `${lumaNote} retry or switch to backup ID.`,
      });
    } else {
      logOnce(`${scenario}-${methodTab}-pass`, {
        method: mTag,
        outcome: 'Pass',
        note: 'In-memory 1:1 live face match passed; signed photo & DOB discarded (0 bytes stored).',
      });
    }
  };

  // --- Derive Verification Result ---
  const deriveResult = () => {
    if (isNoCredential) {
      return {
        code: 'unverified_blocked',
        pill: 'UNVERIFIED · BLOCKED',
        pillClass: 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200',
        ageText: 'Not Verified',
        tokenText: '—',
        syncText: 'Unavailable',
        hideQuota: true,
        lockReason: 'Locked: No phone & no valid physical ID',
      };
    }

    if (scenario === 'minor' && (step1Done || (isAltId && altIdChecked))) {
      return {
        code: 'minor_blocked',
        pill: 'MINOR (UNDER 21) · BLOCKED',
        pillClass: 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200',
        ageText: 'Under 21',
        tokenText: '—',
        syncText: 'Blocked',
        hideQuota: true,
        lockReason: 'Locked: Under 21 in Karnataka',
      };
    }

    if (isAltId) {
      if (!altIdChecked) {
        return {
          code: 'pending',
          pill: 'AWAITING VISUAL CHECK',
          pillClass: 'border-[#E5E3DA] bg-[#F3F2EC] text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200',
          ageText: 'Not Verified',
          tokenText: 'Unlinked (Manual)',
          syncText: 'Not Unified (Manual Fallback)',
          hideQuota: false,
          lockReason: 'Locked: Confirm visual age check on physical Alt ID in Step 1',
        };
      }
      if (scenario === 'limit_reached') {
        return {
          code: 'limit_reached',
          pill: 'MAJOR (21+) · QUOTA REACHED',
          pillClass: 'border-red-200 bg-amber-50 text-red-800 dark:border-red-900/60 dark:bg-amber-950/40 dark:text-red-200',
          ageText: '21+ Confirmed',
          tokenText: 'Unlinked (Manual)',
          syncText: 'Not Unified (Manual Fallback)',
          hideQuota: false,
          lockReason: 'Locked: Demo limit reached scenario active',
        };
      }
      if (unitsToIssue > 1.0 + 1e-6) {
        return {
          code: 'eligible_alt_id',
          pill: 'MAJOR (21+) · ALT ID (UNLINKED)',
          pillClass: 'border-amber-300 bg-amber-50 text-emerald-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
          ageText: '21+ Confirmed',
          tokenText: 'Unlinked (Manual)',
          syncText: 'Not Unified (Manual Fallback)',
          hideQuota: false,
          lockReason: 'Locked: Manual Alt-ID fallback demo is capped at 1.0 u max',
        };
      }
      return {
        code: 'eligible_alt_id',
        pill: 'MAJOR (21+) · ALT ID (UNLINKED)',
        pillClass: 'border-amber-300 bg-amber-50 text-emerald-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
        ageText: '21+ Confirmed',
        tokenText: 'Unlinked (Manual)',
        syncText: 'Not Unified (Manual Fallback)',
        hideQuota: false,
        lockReason: null,
      };
    }

    // Tab A & Tab B (OVSE QR flows)
    if (!step1Done) {
      return {
        code: 'pending',
        pill: 'AWAITING CREDENTIAL',
        pillClass: 'border-[#E5E3DA] bg-[#F3F2EC] text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200',
        ageText: 'Not Verified',
        tokenText: '—',
        syncText: 'Pending Step 1',
        hideQuota: true,
        lockReason:
          methodTab === 'app_qr'
            ? 'Locked: Complete Step 1 (Simulate Customer Approve) first'
            : 'Locked: Complete Step 1 (Simulate Card QR Scan) first',
      };
    }

    if (matchState === 'idle' || matchState === 'scanning' || !realFrameScanned) {
      return {
        code: 'pending_face',
        pill: 'AWAITING FACE MATCH',
        pillClass: 'border-[#E5E3DA] bg-[#F3F2EC] text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200',
        ageText: '21+ Confirmed',
        tokenText: quota?.token || 'CTK-89F2-BLR',
        syncText: 'Unified ✓',
        hideQuota: true,
        lockReason: 'Locked: Capture a live camera frame or upload a selfie and run Step 2 match',
      };
    }

    if (matchState === 'mismatch') {
      return {
        code: 'mismatch',
        pill: 'PROXY / MISMATCH · BLOCKED',
        pillClass: 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200',
        ageText: 'Not Verified',
        tokenText: '—',
        syncText: 'Blocked',
        hideQuota: true,
        lockReason: 'Locked: Face match failed — no manual override permitted',
      };
    }

    if (matchState === 'low_light') {
      return {
        code: 'low_light',
        pill: 'RETRY REQUIRED · DO NOT GUESS',
        pillClass: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
        ageText: 'Not Verified',
        tokenText: '—',
        syncText: 'Pending Retry',
        hideQuota: true,
        lockReason: 'Locked: Low lighting — retry or switch to backup ID',
      };
    }

    // matchState === 'match'
    if (effectiveDailyRemaining <= 0.0) {
      return {
        code: 'limit_reached',
        pill: 'MAJOR (21+) · QUOTA REACHED',
        pillClass: 'border-red-200 bg-amber-50 text-red-800 dark:border-red-900/60 dark:bg-amber-950/40 dark:text-red-200',
        ageText: '21+ Confirmed',
        tokenText: quota?.token || 'CTK-89F2-BLR',
        syncText: 'Unified ✓',
        hideQuota: false,
        lockReason: 'Locked: Daily quota reached (0.0 u remaining)',
      };
    }

    if (unitsToIssue > maxBuyableNow + 1e-6) {
      return {
        code: 'eligible',
        pill: 'MAJOR (21+) · ELIGIBLE',
        pillClass: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200',
        ageText: '21+ Confirmed',
        tokenText: quota?.token || 'CTK-89F2-BLR',
        syncText: 'Unified ✓',
        hideQuota: false,
        lockReason: limitedByWeekly
          ? `Locked: Requested ${unitsToIssue.toFixed(1)} u exceeds weekly cap remaining (${weeklyRemaining.toFixed(1)} u)`
          : `Locked: Requested ${unitsToIssue.toFixed(1)} u exceeds max buyable now (${maxBuyableNow.toFixed(1)} u)`,
      };
    }

    return {
      code: 'eligible',
      pill: 'MAJOR (21+) · ELIGIBLE',
      pillClass: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200',
      ageText: '21+ Confirmed',
      tokenText: quota?.token || 'CTK-89F2-BLR',
      syncText: 'Unified ✓',
      hideQuota: false,
      lockReason: null,
    };
  };

  const result = deriveResult();
  const methodLabel =
    methodTab === 'app_qr'
      ? 'Aadhaar App Offline VC'
      : methodTab === 'print_qr'
        ? 'Printed Secure QR'
        : 'Physical Alt ID (Manual)';

  const canAuthorize = result.lockReason === null && !authorizing;

  const showProxyCard =
    simulateProxyAlert && !isAltId && result.code === 'eligible';

  const handleStepUnits = (delta) => {
    setUnitsToIssue((prev) => {
      const next = Math.round((prev + delta) * 10) / 10;
      return Math.max(0.5, Math.min(maxStepUnits, next));
    });
  };

  const handleApprove = async () => {
    if (!canAuthorize) return;
    const methodTag =
      methodTab === 'app_qr'
        ? 'OVSE-App'
        : methodTab === 'print_qr'
          ? 'OVSE-PrintQR'
          : 'Manual-AltID';
    const ok = await onAuthorizeSale({
      method: methodTag,
      units: unitsToIssue,
      proxyAlert: showProxyCard,
      altIdType: isAltId ? altIdType : null,
      eventDailyCap: isEventBoostActive ? effectiveDailyCap : null,
      eventRefId: isEventBoostActive ? eventBoost.refId : null,
    });
    if (ok) {
      resetTerminal();
    }
  };

  return (
    <div className="space-y-5">
      {/* Main Screen Heading */}
      <div>
        <h2 className="text-lg font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50 sm:text-xl">
          Verify Customer
        </h2>
        <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300 sm:text-sm">
          Verify legal age (21+) offline with zero server storage of photos or ID numbers. Supports Aadhaar App QR and no-phone backups.
        </p>
        <p className="mt-1 text-[11px] font-medium text-charcoal-500 dark:text-sage-300/75">
          Karnataka Excise Rule · Minimum Legal Age: 21+ (Rule 10(1)(e), Licence Rules 1967) · Illustrative hackathon demo.
        </p>
      </div>

      {/* Top Demo Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E3DA] bg-white px-4 py-3 shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-charcoal-500 dark:text-sage-300/70">
            Demo Scenario
          </span>
          {SCENARIOS.map((s) => {
            const active = scenario === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => handleScenarioChange(s.id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#0B3423] text-white dark:bg-marigold-400 dark:text-charcoal-950'
                    : 'border border-[#E5E3DA] bg-[#FAF9F5] text-charcoal-700 hover:bg-[#EFEEE7] dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200 dark:hover:bg-charcoal-700'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-[#E5E3DA] pt-2.5 text-xs dark:border-charcoal-700 xl:border-t-0 xl:pt-0">
          <label className="inline-flex cursor-pointer select-none items-center gap-2 font-medium text-charcoal-700 dark:text-sage-200">
            <button
              type="button"
              role="switch"
              aria-checked={simulateProxyAlert}
              onClick={() => setSimulateProxyAlert((v) => !v)}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
                simulateProxyAlert ? 'bg-amber-600' : 'bg-[#D6D3C8] dark:bg-charcoal-600'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                  simulateProxyAlert ? 'translate-x-4.5' : 'translate-x-1'
                }`}
                style={{ transform: simulateProxyAlert ? 'translateX(18px)' : 'translateX(3px)' }}
              />
            </button>
            <span>Simulate Proxy Alert (&gt;8 km / 30 min)</span>
          </label>

          <label className="inline-flex cursor-pointer select-none items-center gap-2 font-medium text-charcoal-700 dark:text-sage-200">
            <button
              type="button"
              role="switch"
              aria-checked={simulateLowLight}
              onClick={() => setSimulateLowLight((v) => !v)}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
                simulateLowLight ? 'bg-amber-500' : 'bg-[#D6D3C8] dark:bg-charcoal-600'
              }`}
            >
              <span
                className="inline-block h-3.5 w-3.5 rounded-full bg-white transition"
                style={{ transform: simulateLowLight ? 'translateX(18px)' : 'translateX(3px)' }}
              />
            </button>
            <span>Simulate Low Lighting / Uncertain Match</span>
          </label>
        </div>

        {/* Demo Terminal Date Toggle (shown ONLY when an approved 1-day event request exists) */}
        {eventBoost && (
          <div className="flex w-full flex-wrap items-center gap-2 border-t border-[#E5E3DA] pt-2.5 text-xs dark:border-charcoal-700">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-charcoal-500 dark:text-sage-300/70">
              Terminal Date
            </span>
            <button
              type="button"
              onClick={() => onTerminalDateModeChange?.('event_day')}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                terminalDateMode === 'event_day'
                  ? 'bg-[#0B3423] text-white dark:bg-marigold-400 dark:text-charcoal-950'
                  : 'border border-[#E5E3DA] bg-[#FAF9F5] text-charcoal-700 hover:bg-[#EFEEE7] dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200'
              }`}
            >
              {formatDisplayDate(eventBoost.approvedDate)} — Event Day
            </button>
            <button
              type="button"
              onClick={() => onTerminalDateModeChange?.('next_day')}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                terminalDateMode === 'next_day'
                  ? 'bg-[#0B3423] text-white dark:bg-marigold-400 dark:text-charcoal-950'
                  : 'border border-[#E5E3DA] bg-[#FAF9F5] text-charcoal-700 hover:bg-[#EFEEE7] dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200'
              }`}
            >
              {formatDisplayDate(getNextIsoDate(eventBoost.approvedDate))} — Next Day Expired
            </button>
          </div>
        )}
      </div>

      {/* Two-Column Workspace Layout */}
      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN — Verification Steps */}
        <div className="space-y-5 lg:col-span-7">
          {/* Step 1 Card */}
          <section className="rounded-2xl border border-[#E5E3DA] bg-white p-5 shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50">
                Step 1 · Present Age Credential (Offline)
              </h2>
              {step1Done && !isNoCredential && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Step 1 Ready
                </span>
              )}
            </div>

            {isNoCredential ? (
              <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-6 py-10 text-center dark:border-charcoal-700 dark:bg-charcoal-800/60">
                <Ban className="h-7 w-7 text-charcoal-400" />
                <p className="mt-3 text-sm font-bold text-charcoal-800 dark:text-cream-50">
                  No valid credential presented — verification cannot start.
                </p>
                <p className="mt-1 max-w-sm text-xs text-charcoal-500 dark:text-sage-300/80">
                  Ask the customer to present the Aadhaar App QR, a Printed Card Secure QR, or an original physical Alt ID (DL / Voter ID / Passport).
                </p>
              </div>
            ) : (
              <>
                {/* 3-Tab Method Selector */}
                <div className="mt-4 grid grid-cols-1 gap-1.5 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-1 sm:grid-cols-3 dark:border-charcoal-700 dark:bg-charcoal-800">
                  {METHOD_TABS.map((m) => {
                    const Icon = m.icon;
                    const active = methodTab === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleMethodTabChange(m.id)}
                        className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition ${
                          active
                            ? 'bg-white text-[#0B3423] shadow-sm dark:bg-charcoal-900 dark:text-cream-50'
                            : 'text-charcoal-600 hover:text-[#0B3423] dark:text-sage-300 dark:hover:text-cream-50'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{m.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Tab A: Aadhaar App QR */}
                {methodTab === 'app_qr' && (
                  <div className="mt-4 space-y-3">
                    <CounterQrSvg terminalId={terminalId} approved={step1Done} />
                    <p className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                      Customer scans with the Aadhaar App and taps Approve to share only:{' '}
                      <strong className="text-[#0B3423] dark:text-cream-50">
                        Age Status (21+ / Under 21) + Signed Photo.
                      </strong>
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Offline Signature Verified (OVSE Demo) · No Central Server Call
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleStep1Action}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0B3423] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#134631] dark:bg-marigold-400 dark:text-charcoal-950 dark:hover:bg-marigold-300"
                    >
                      <Smartphone className="h-4 w-4" />
                      {step1Done ? 'Customer Approval Received (Tap to Re-scan)' : 'Simulate Customer Approve'}
                    </button>
                  </div>
                )}

                {/* Tab B: Printed Card Secure QR */}
                {methodTab === 'print_qr' && (
                  <div className="mt-4 space-y-3">
                    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#C7D6CA] bg-[#FAF9F5] px-4 py-7 text-center dark:border-charcoal-600 dark:bg-charcoal-800/60">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E5E3DA] bg-white text-[#0B3423] dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-marigold-300">
                        <CreditCard className="h-6 w-6" />
                      </div>
                      <p className="mt-3 text-xs font-bold text-[#0B3423] dark:text-cream-50">
                        Scan e-Aadhaar Printout / PVC Secure QR
                      </p>
                      <button
                        type="button"
                        onClick={handleStep1Action}
                        className="mt-3 inline-flex items-center justify-center gap-2 rounded-full bg-[#0B3423] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#134631] dark:bg-marigold-400 dark:text-charcoal-950 dark:hover:bg-marigold-300"
                      >
                        <QrCode className="h-4 w-4" />
                        {step1Done ? 'Card Secure QR Scanned ✓' : 'Simulate Card QR Scan'}
                      </button>
                    </div>

                    {step1Done && scenario !== 'minor' && (
                      <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-900 dark:border-teal-900/60 dark:bg-teal-950/40 dark:text-teal-200">
                        <Link2 className="h-4 w-4 shrink-0" />
                        Unified Token Matched: Same {quota?.token || 'CTK-89F2-BLR'} account as Aadhaar App
                      </div>
                    )}

                    <p className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                      Reads the digitally signed Secure QR offline, checks 21+ status locally in RAM, and passes the embedded photo to Step 2. Both the Aadhaar App and Printed Secure QR resolve to the same anonymous token via an in-memory one-way salted hash.
                    </p>
                    <p className="text-[11px] text-charcoal-500 dark:text-sage-300/75">
                      Older printed cards without a Secure QR photo cannot be verified here.
                    </p>
                  </div>
                )}

                {/* Tab C: Physical Alt ID */}
                {methodTab === 'alt_id' && (
                  <div className="mt-4 space-y-4">
                    <div>
                      <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-charcoal-500 dark:text-sage-300/80">
                        Select Original Physical ID Presented
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {ALT_ID_OPTIONS.map((opt) => {
                          const active = altIdType === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => {
                                setAltIdType(opt);
                                if (altIdChecked) {
                                  lastLoggedKeyRef.current = '';
                                }
                              }}
                              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                                active
                                  ? 'border-[#0B3423] bg-[#0B3423] text-white dark:border-marigold-400 dark:bg-marigold-400 dark:text-charcoal-950'
                                  : 'border-[#D6D3C8] bg-white text-charcoal-700 hover:bg-[#F3F2EC] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-3.5 text-xs font-semibold text-[#0B3423] dark:border-charcoal-700 dark:bg-charcoal-800/70 dark:text-cream-100">
                      <input
                        type="checkbox"
                        checked={altIdChecked}
                        onChange={(e) => handleAltIdCheckToggle(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-charcoal-300 accent-[#0B3423]"
                      />
                      <span>
                        I have visually checked the original physical ID and confirmed Legal Age (21+)
                      </span>
                    </label>

                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
                      <span>
                        <strong>Non-Aadhaar Fallback:</strong> Confirms legal age (Major), but manual physical checks cannot automatically unify cross-shop daily quotas like standardized QR credentials. Sales are logged separately as <strong>Alt ID (Unlinked)</strong>.
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Step 2 Card */}
          <LiveFaceMatchCard
            methodTab={methodTab}
            step1Complete={step1Done}
            scenario={scenario}
            simulateLowLight={simulateLowLight}
            matchState={matchState}
            resetToken={resetToken}
            onStartScan={handleStartScan}
            onFinishScan={handleFinishScan}
            onInvalidateMatch={handleInvalidateMatch}
            onReset={resetTerminal}
          />
        </div>

        {/* RIGHT COLUMN — Result, Quota & Authorization */}
        <div className="space-y-5 lg:col-span-5">
          {/* Verification Result Card */}
          <section className="rounded-2xl border border-[#E5E3DA] bg-white p-5 shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
            <h2 className="text-sm font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50">
              Verification Result
            </h2>

            <div className="mt-3">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-extrabold tracking-wide ${result.pillClass}`}
              >
                {result.code === 'eligible' || result.code === 'eligible_alt_id' ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : result.code === 'pending' || result.code === 'pending_face' ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5" />
                )}
                {result.pill}
              </span>
            </div>

            <dl className="mt-4 divide-y divide-[#EFECE3] rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3.5 text-xs dark:divide-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-800/60">
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-charcoal-500 dark:text-sage-300/80">Method</dt>
                <dd className="text-right font-semibold text-[#0B3423] dark:text-cream-50">{methodLabel}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-charcoal-500 dark:text-sage-300/80">Age Check</dt>
                <dd className="text-right font-semibold text-[#0B3423] dark:text-cream-50">{result.ageText}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-charcoal-500 dark:text-sage-300/80">Quota Token</dt>
                <dd className="text-right font-mono font-bold text-[#0B3423] dark:text-cream-50">
                  {result.tokenText}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-charcoal-500 dark:text-sage-300/80">Cross-Shop Sync</dt>
                <dd className="text-right font-semibold text-[#0B3423] dark:text-cream-50">{result.syncText}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-charcoal-500 dark:text-sage-300/80">Retention</dt>
                <dd className="text-right font-semibold text-emerald-800 dark:text-emerald-300">
                  None · Purged from RAM (0 bytes)
                </dd>
              </div>
            </dl>

            {showProxyCard && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
                <span>
                  <strong>Proxy Suspected (rule_based):</strong> Previous purchase ~11.9 km away within 22 min (&gt;8 km / 30 min rule). Flagged for human review; no automatic ban.
                </span>
              </div>
            )}
          </section>

          {/* Anonymous Quota Availability Card */}
          <section className="rounded-2xl border border-[#E5E3DA] bg-white p-5 shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50">
                Anonymous Quota Availability
              </h2>
              {!isAltId && !result.hideQuota && (
                <span className="font-mono text-[11px] font-bold text-[#0B3423] dark:text-marigold-300">
                  {quota?.token || 'CTK-89F2-BLR'}
                </span>
              )}
            </div>

            {isAltId ? (
              <div className="mt-3 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-4 text-xs leading-relaxed text-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-800/60 dark:text-sage-200">
                Cross-shop quota balance unavailable for un-scanned physical IDs. Sale is logged under Manual Alt-ID audit trail.
              </div>
            ) : result.hideQuota ? (
              <div className="relative mt-3 overflow-hidden rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-4 dark:border-charcoal-700 dark:bg-charcoal-800/60">
                <div className="grid select-none grid-cols-3 gap-2 opacity-30 blur-[5px]" aria-hidden="true">
                  <div className="rounded-xl bg-white p-2.5 text-center dark:bg-charcoal-900">
                    <div className="text-[10px] font-bold">DAILY</div>
                    <div className="mt-1 text-base font-extrabold">— u</div>
                  </div>
                  <div className="rounded-xl bg-white p-2.5 text-center dark:bg-charcoal-900">
                    <div className="text-[10px] font-bold">WEEKLY</div>
                    <div className="mt-1 text-base font-extrabold">— u</div>
                  </div>
                  <div className="rounded-xl bg-white p-2.5 text-center dark:bg-charcoal-900">
                    <div className="text-[10px] font-bold">MONTHLY</div>
                    <div className="mt-1 text-base font-extrabold">— u</div>
                  </div>
                </div>
                <div className="absolute inset-0 flex items-center justify-center bg-white/40 px-4 text-center dark:bg-charcoal-900/50">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D6D3C8] bg-white px-3 py-1 text-[11px] font-semibold text-charcoal-700 shadow-sm dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200">
                    <Lock className="h-3 w-3" />
                    Quota hidden until verification passes
                  </span>
                </div>
              </div>
            ) : (
              <>
                {isEventBoostActive && (
                  <div className="mt-3 space-y-1">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D8E2DC] bg-[#F1F5F2] px-3 py-1 text-[11px] font-bold text-[#0B3423] dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#2D6A4F] dark:text-emerald-300" />
                      Daily Cap: {effectiveDailyCap.toFixed(1)} u · Govt-Approved 1-Day Limit
                    </span>
                    <p className="text-[10px] font-medium text-charcoal-500 dark:text-sage-300/80">
                      No action needed — automatically synced
                    </p>
                  </div>
                )}

                {isEventBoostExpired && (
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#D6D3C8] bg-[#F3F2EC] px-3 py-1 text-[11px] font-semibold text-charcoal-600 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-300">
                    Standard daily cap active ({standardDailyCap.toFixed(1)} u).
                  </div>
                )}

                <div className="mt-3 grid grid-cols-3 gap-2.5 tabular-nums">
                  <div
                    className={`rounded-xl border p-3 ${
                      effectiveDailyRemaining <= 0
                        ? 'border-red-200 bg-red-50/70 dark:border-red-900/60 dark:bg-red-950/30'
                        : 'border-[#0B3423]/20 bg-[#0B3423] text-white'
                    }`}
                  >
                    <div
                      className={`text-[9px] font-bold uppercase tracking-wider ${
                        effectiveDailyRemaining <= 0 ? 'text-red-800 dark:text-red-200' : 'text-[#C8DBD1]'
                      }`}
                    >
                      Daily Remaining
                    </div>
                    <div
                      className={`mt-1 text-lg font-extrabold ${
                        effectiveDailyRemaining <= 0 ? 'text-red-900 dark:text-red-100' : 'text-white'
                      }`}
                    >
                      {effectiveDailyRemaining.toFixed(1)} u
                    </div>
                    <div
                      className={`mt-0.5 text-[10px] ${
                        effectiveDailyRemaining <= 0 ? 'text-red-700 dark:text-red-300' : 'text-[#C8DBD1]'
                      }`}
                    >
                      {isEventBoostActive
                        ? `of ${effectiveDailyCap.toFixed(1)} u Event Cap`
                        : `of ${standardDailyCap.toFixed(1)} u cap${quota?.voluntary_cap_active ? ' (Voluntary)' : ''}`}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-3 dark:border-charcoal-700 dark:bg-charcoal-800/60">
                    <div className="text-[9px] font-bold uppercase tracking-wider text-charcoal-500 dark:text-sage-300">
                      Weekly Remaining
                    </div>
                    <div className="mt-1 text-lg font-extrabold text-[#0B3423] dark:text-cream-50">
                      {Number(quota?.weekly_remaining ?? 7.1).toFixed(1)} u
                    </div>
                    <div className="mt-0.5 text-[10px] text-charcoal-500 dark:text-sage-300/80">
                      of {quota?.weekly_cap ?? 12} u cap
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-3 dark:border-charcoal-700 dark:bg-charcoal-800/60">
                    <div className="text-[9px] font-bold uppercase tracking-wider text-charcoal-500 dark:text-sage-300">
                      Monthly Remaining
                    </div>
                    <div className="mt-1 text-lg font-extrabold text-[#0B3423] dark:text-cream-50">
                      {Number(quota?.monthly_remaining ?? 27.3).toFixed(1)} u
                    </div>
                    <div className="mt-0.5 text-[10px] text-charcoal-500 dark:text-sage-300/80">
                      of {quota?.monthly_cap ?? 45} u cap
                    </div>
                  </div>
                </div>
                {isEventBoostActive ? (
                  <p className="mt-3 text-[11px] font-medium leading-relaxed text-charcoal-600 tabular-nums dark:text-sage-300">
                    {limitedByWeekly
                      ? `Daily left: ${effectiveDailyRemaining.toFixed(1)} u · Max buyable now: ${maxBuyableNow.toFixed(1)} u (limited by weekly cap).`
                      : `Max buyable now: ${maxBuyableNow.toFixed(1)} u · Automatically reverts to standard ${standardDailyCap.toFixed(1)} u tomorrow.`}
                  </p>
                ) : (
                  <p className="mt-3 text-[11px] leading-relaxed text-charcoal-500 dark:text-sage-300/75">
                    Demo policy defaults: 4 / 14 / 45 u. One-way token{' '}
                    <span className="font-mono font-semibold">{quota?.token || 'CTK-89F2-BLR'}</span>{' '}
                    keeps Aadhaar App &amp; Printed Secure QR on the same shared quota.
                  </p>
                )}
              </>
            )}
          </section>

          {/* Authorize Purchase Card */}
          <section className="rounded-2xl border border-[#E5E3DA] bg-white p-5 shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
            <h2 className="text-sm font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50">
              Authorize Purchase
            </h2>

            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3.5 py-2.5 dark:border-charcoal-700 dark:bg-charcoal-800/60">
              <div>
                <div className="text-xs font-bold text-[#0B3423] dark:text-cream-50">
                  Units to Issue
                </div>
                <div className="text-[10px] text-charcoal-500 dark:text-sage-300/80">
                  {isAltId
                    ? 'Capped at 1.0 u max for Alt-ID demo'
                    : 'Validated live against shared daily quota'}
                </div>
              </div>
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleStepUnits(-0.5)}
                  disabled={unitsToIssue <= 0.5}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#D6D3C8] bg-white text-charcoal-700 transition hover:bg-[#EFEEE7] disabled:opacity-40 dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-cream-100"
                  aria-label="Decrease units"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[54px] text-center text-sm font-extrabold tabular-nums text-[#0B3423] dark:text-cream-50">
                  {unitsToIssue.toFixed(1)} u
                </span>
                <button
                  type="button"
                  onClick={() => handleStepUnits(0.5)}
                  disabled={unitsToIssue >= maxStepUnits}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#D6D3C8] bg-white text-charcoal-700 transition hover:bg-[#EFEEE7] disabled:opacity-40 dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-cream-100"
                  aria-label="Increase units"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {isAltId && unitsToIssue > 1.0 && (
              <p className="mt-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                Alt-ID fallback warning: unlinked physical ID sales are capped at 1.0 u per checkout in this demo.
              </p>
            )}

            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                disabled={!canAuthorize}
                onClick={handleApprove}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0B3423] px-5 py-3 text-xs font-bold text-white transition hover:bg-[#134631] disabled:cursor-not-allowed disabled:bg-[#C8CEC9] disabled:text-charcoal-600 dark:bg-marigold-400 dark:text-charcoal-950 dark:hover:bg-marigold-300 dark:disabled:bg-charcoal-700 dark:disabled:text-sage-400"
              >
                <CheckCircle2 className="h-4 w-4" />
                {authorizing ? 'Recording Sale...' : 'Approve & Record Sale'}
              </button>

              {result.lockReason && (
                <p className="flex items-start gap-1.5 text-[11px] font-semibold text-charcoal-600 dark:text-sage-300">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-charcoal-400" />
                  <span>{result.lockReason}</span>
                </p>
              )}

              <button
                type="button"
                onClick={resetTerminal}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#D6D3C8] bg-white px-5 py-2.5 text-xs font-semibold text-charcoal-700 transition hover:bg-[#F3F2EC] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200 dark:hover:bg-charcoal-700"
              >
                Cancel / Clear Terminal
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
