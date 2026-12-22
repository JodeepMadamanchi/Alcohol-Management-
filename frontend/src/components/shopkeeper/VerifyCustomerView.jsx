import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  IdCard,
  Link2,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { CounterQrSvg } from './CounterQrSvg';
import { LiveFaceMatchCard } from './LiveFaceMatchCard';
import { formatDisplayDate, getNextIsoDate } from '../../context/EventRequestsContext';
import { translatePackText, useLanguage } from '../../i18n';
import {
  formatMl,
  formatMlRaw,
  formatPackSummary,
  getFitLine,
  mlToUnits,
  RETAIL_PACK_CATEGORIES,
  RETAIL_PACKS,
  unitsToMl,
  VOLUME_TOOLTIP_EN,
  VOLUME_TOOLTIP_KN,
} from '../../utils/volumeDisplay';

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
const ALT_ID_MAX_ML = 90; // 3.0 u (1 × 90 ml nip)

function formatQueueTime(iso) {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

export function VerifyCustomerView({
  terminalId,
  quota,
  eventBoost = null,
  terminalDateMode = 'event_day',
  onTerminalDateModeChange,
  onLogVerification,
  onAuthorizeSale,
  authorizing,
  offlineMode = false,
  onToggleOfflineMode,
  offlineQueue = [],
  queuedMlTotal = 0,
  syncStatus = 'idle',
  lastSyncBanner = null,
  onDismissSyncBanner,
  onSyncNow,
}) {
  const { lang, t, tr } = useLanguage();
  const volumeTooltip = lang === 'kn' ? VOLUME_TOOLTIP_KN : VOLUME_TOOLTIP_EN;
  const scenarioLabel = (id) => {
    switch (id) {
      case 'eligible':
        return tr('Eligible Major (21+)', 'ಅರ್ಹ ವಯಸ್ಕ (21+)');
      case 'minor':
        return tr('Minor (Under 21 · Blocked)', 'ಅಪ್ರಾಪ್ತ (21 ಕ್ಕಿಂತ ಕಡಿಮೆ · ನಿರ್ಬಂಧಿತ)');
      case 'limit_reached':
        return tr('Limit Reached', 'ಮಿತಿ ತಲುಪಿದೆ');
      case 'mismatch':
        return tr('Face Mismatch / Spoof', 'ಮುಖ ಹೊಂದಿಕೆಯಾಗಿಲ್ಲ / ಸ್ಪೂಫ್');
      case 'no_id':
        return tr('No Phone & No ID', 'ಫೋನ್ ಮತ್ತು ID ಇಲ್ಲ');
      default:
        return id;
    }
  };
  const methodTabLabel = (id) => {
    switch (id) {
      case 'app_qr':
        return tr('Aadhaar App QR', 'ಆಧಾರ್ ಆಪ್ QR');
      case 'print_qr':
        return tr('Printed Card Secure QR', 'ಪ್ರಿಂಟ್ ಕಾರ್ಡ್ ಸೆಕ್ಯೂರ್ QR');
      case 'alt_id':
        return tr('Physical Alt ID', 'ಭೌತಿಕ ಪರ್ಯಾಯ ID');
      default:
        return id;
    }
  };
  const altIdLabel = (opt) => {
    switch (opt) {
      case 'Driving License':
        return tr('Driving License', 'ಚಾಲನಾ ಪರವಾನಗಿ');
      case 'Voter ID':
        return tr('Voter ID', 'ಮತದಾರರ ಗುರುತಿನ ಚೀಟಿ');
      case 'Passport':
        return tr('Passport', 'ಪಾಸ್‌ಪೋರ್ಟ್');
      default:
        return opt;
    }
  };

  const [scenario, setScenario] = useState('eligible');
  const [methodTab, setMethodTab] = useState('app_qr');
  const [simulateProxyAlert, setSimulateProxyAlert] = useState(false);
  const [simulateLowLight, setSimulateLowLight] = useState(false);
  const [queueExpanded, setQueueExpanded] = useState(false);

  // Step 1 state
  const [step1Done, setStep1Done] = useState(false);
  const [altIdType, setAltIdType] = useState('Driving License');
  const [altIdChecked, setAltIdChecked] = useState(false);

  // Step 2 state
  const [matchState, setMatchState] = useState('idle'); // 'idle' | 'scanning' | 'match' | 'mismatch' | 'low_light'
  const [realFrameScanned, setRealFrameScanned] = useState(false);
  const [resetToken, setResetToken] = useState(0);

  // Tap-a-bottle retail pack picker state
  const [selectedPackId, setSelectedPackId] = useState('sp-90');
  const [customSpiritsMl, setCustomSpiritsMl] = useState('');

  // Track last logged outcome key so we don't duplicate logs for the same run
  const lastLoggedKeyRef = useRef('');

  const isAltId = methodTab === 'alt_id';
  const isNoCredential = scenario === 'no_id';
  const isEventBoostActive = Boolean(!isAltId && eventBoost?.isActive);
  const isEventBoostExpired = Boolean(!isAltId && eventBoost?.isExpired);

  const standardDailyCapMl = unitsToMl(quota?.daily_cap ?? 6.0);
  const rawDailyUsedMl = unitsToMl(quota?.daily_used ?? 3.0);
  const effectiveDailyUsedMl = rawDailyUsedMl + (isAltId ? 0 : queuedMlTotal);
  const effectiveDailyCapMl = isEventBoostActive
    ? unitsToMl(eventBoost.approvedDailyCap)
    : standardDailyCapMl;
  const effectiveDailyRemainingMl =
    scenario === 'limit_reached'
      ? 0
      : Math.max(0, effectiveDailyCapMl - effectiveDailyUsedMl);

  const weeklyCapMl = unitsToMl(quota?.weekly_cap ?? 18.0);
  const monthlyCapMl = unitsToMl(quota?.monthly_cap ?? 60.0);
  const weeklyRemainingMl = Math.max(
    0,
    unitsToMl(quota?.weekly_remaining ?? 9.87) - (isAltId ? 0 : queuedMlTotal)
  );
  const monthlyRemainingMl = Math.max(
    0,
    unitsToMl(quota?.monthly_remaining ?? 25.38) - (isAltId ? 0 : queuedMlTotal)
  );

  const maxBuyableNowMl = Math.max(
    0,
    Math.min(effectiveDailyRemainingMl, weeklyRemainingMl, monthlyRemainingMl)
  );
  const limitedByWeekly =
    isEventBoostActive &&
    effectiveDailyRemainingMl > weeklyRemainingMl &&
    weeklyRemainingMl <= monthlyRemainingMl;

  const isVerifiedSession =
    !isNoCredential &&
    scenario !== 'minor' &&
    (isAltId ? altIdChecked : step1Done && realFrameScanned && matchState === 'match');

  const isOfflineBeforeMatch = offlineMode && !isVerifiedSession;
  const isOfflineAfterMatch = offlineMode && isVerifiedSession;

  const selectedPack = useMemo(
    () => RETAIL_PACKS.find((p) => p.id === selectedPackId) || RETAIL_PACKS[0],
    [selectedPackId]
  );

  const usingCustom = customSpiritsMl.trim() !== '';
  const parsedCustomMl = usingCustom ? Math.max(0, Math.round(Number(customSpiritsMl) || 0)) : 0;
  const selectedEqMl = usingCustom ? parsedCustomMl : selectedPack.eqMl;
  const selectedPackLabel = usingCustom
    ? tr(`${parsedCustomMl} ml Spirits (Custom)`, `${parsedCustomMl} ml ಸ್ಪಿರಿಟ್ಸ್ (ಕಸ್ಟಮ್)`)
    : formatPackSummary(selectedPack, lang);
  const selectedUnitsInternal = mlToUnits(selectedEqMl);

  const effectiveLimitForPacksMl = isAltId ? ALT_ID_MAX_ML : maxBuyableNowMl;

  const resetTerminal = () => {
    setResetToken((n) => n + 1);
    setStep1Done(false);
    setAltIdChecked(false);
    setMatchState('idle');
    setRealFrameScanned(false);
    setSelectedPackId('sp-90');
    setCustomSpiritsMl('');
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
    setSelectedPackId('sp-90');
    setCustomSpiritsMl('');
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
    if (isNoCredential || isOfflineBeforeMatch) return;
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
    if (offlineMode && !altIdChecked) return;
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
    if (!step1Done || isAltId || isNoCredential || scenario === 'minor' || isOfflineBeforeMatch) return;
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
        pill: tr('UNVERIFIED · BLOCKED', 'ಪರಿಶೀಲಿಸಿಲ್ಲ · ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ'),
        pillClass: 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200',
        ageText: tr('Not Verified', 'ಪರಿಶೀಲಿಸಿಲ್ಲ'),
        tokenText: '—',
        syncText: tr('Unavailable', 'ಲಭ್ಯವಿಲ್ಲ'),
        hideQuota: true,
        lockReason: tr('Locked: No phone & no valid physical ID', 'ಲಾಕ್ ಆಗಿದೆ: ಫೋನ್ ಮತ್ತು ಮಾನ್ಯ ಭೌತಿಕ ID ಇಲ್ಲ'),
      };
    }

    if (scenario === 'minor' && (step1Done || (isAltId && altIdChecked))) {
      return {
        code: 'minor_blocked',
        pill: tr('MINOR (UNDER 21) · BLOCKED', 'ಅಪ್ರಾಪ್ತ (21 ಕ್ಕಿಂತ ಕಡಿಮೆ) · ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ'),
        pillClass: 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200',
        ageText: tr('Under 21', '21 ಕ್ಕಿಂತ ಕಡಿಮೆ'),
        tokenText: '—',
        syncText: tr('Blocked', 'ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ'),
        hideQuota: true,
        lockReason: tr('Locked: Under 21 in Karnataka', 'ಲಾಕ್ ಆಗಿದೆ: ಕರ್ನಾಟಕದಲ್ಲಿ 21 ಕ್ಕಿಂತ ಕಡಿಮೆ ವಯಸ್ಸು'),
      };
    }

    if (isOfflineBeforeMatch) {
      return {
        code: 'offline_locked',
        pill: tr('OFFLINE · VERIFICATION PAUSED', 'ಆಫ್‌ಲೈನ್ · ಪರಿಶೀಲನೆ ವಿರಾಮದಲ್ಲಿದೆ'),
        pillClass: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
        ageText: tr('Pending Internet', 'ಇಂಟರ್ನೆಟ್‌ಗಾಗಿ ಕಾಯುತ್ತಿದೆ'),
        tokenText: '—',
        syncText: tr('Offline', 'ಆಫ್‌ಲೈನ್'),
        hideQuota: true,
        lockReason: tr(
          'Locked: Internet required to verify new customers and prevent double-buying',
          'ಲಾಕ್ ಆಗಿದೆ: ಹೊಸ ಗ್ರಾಹಕರನ್ನು ಪರಿಶೀಲಿಸಲು ಮತ್ತು ಡಬಲ್ ಖರೀದಿ ತಡೆಯಲು ಇಂಟರ್ನೆಟ್ ಅಗತ್ಯ'
        ),
      };
    }

    if (isAltId) {
      if (!altIdChecked) {
        return {
          code: 'pending',
          pill: tr('AWAITING VISUAL CHECK', 'ದೃಶ್ಯ ಪರಿಶೀಲನೆಗೆ ಕಾಯುತ್ತಿದೆ'),
          pillClass: 'border-[#E5E3DA] bg-[#F3F2EC] text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200',
          ageText: tr('Not Verified', 'ಪರಿಶೀಲಿಸಿಲ್ಲ'),
          tokenText: tr('Unlinked (Manual)', 'ಜೋಡಣೆ ಇಲ್ಲ (ಹಸ್ತಚಾಲಿತ)'),
          syncText: tr('Not Unified (Manual Fallback)', 'ಏಕೀಕೃತವಲ್ಲ (ಹಸ್ತಚಾಲಿತ ಪರ್ಯಾಯ)'),
          hideQuota: false,
          lockReason: tr(
            'Locked: Confirm visual age check on physical Alt ID in Step 1',
            'ಲಾಕ್ ಆಗಿದೆ: ಹಂತ 1 ರಲ್ಲಿ ಭೌತಿಕ ಪರ್ಯಾಯ ID ಯ ದೃಶ್ಯ ವಯಸ್ಸಿನ ಪರಿಶೀಲನೆ ದೃಢೀಕರಿಸಿ'
          ),
        };
      }
      if (scenario === 'limit_reached') {
        return {
          code: 'limit_reached',
          pill: tr('MAJOR (21+) · QUOTA REACHED', 'ವಯಸ್ಕ (21+) · ಮಿತಿ ತಲುಪಿದೆ'),
          pillClass: 'border-red-200 bg-amber-50 text-red-800 dark:border-red-900/60 dark:bg-amber-950/40 dark:text-red-200',
          ageText: tr('21+ Confirmed', '21+ ದೃಢೀಕರಿಸಲಾಗಿದೆ'),
          tokenText: tr('Unlinked (Manual)', 'ಜೋಡಣೆ ಇಲ್ಲ (ಹಸ್ತಚಾಲಿತ)'),
          syncText: tr('Not Unified (Manual Fallback)', 'ಏಕೀಕೃತವಲ್ಲ (ಹಸ್ತಚಾಲಿತ ಪರ್ಯಾಯ)'),
          hideQuota: false,
          lockReason: tr('Locked: Demo limit reached scenario active', 'ಲಾಕ್ ಆಗಿದೆ: ಮಿತಿ ತಲುಪಿದೆ ಡೆಮೊ ಸನ್ನಿವೇಶ ಸಕ್ರಿಯವಾಗಿದೆ'),
        };
      }
      if (selectedEqMl <= 0) {
        return {
          code: 'eligible_alt_id',
          pill: tr('MAJOR (21+) · ALT ID (UNLINKED)', 'ವಯಸ್ಕ (21+) · ಪರ್ಯಾಯ ID (ಜೋಡಣೆ ಇಲ್ಲ)'),
          pillClass: 'border-amber-300 bg-amber-50 text-emerald-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
          ageText: tr('21+ Confirmed', '21+ ದೃಢೀಕರಿಸಲಾಗಿದೆ'),
          tokenText: tr('Unlinked (Manual)', 'ಜೋಡಣೆ ಇಲ್ಲ (ಹಸ್ತಚಾಲಿತ)'),
          syncText: tr('Not Unified (Manual Fallback)', 'ಏಕೀಕೃತವಲ್ಲ (ಹಸ್ತಚಾಲಿತ ಪರ್ಯಾಯ)'),
          hideQuota: false,
          lockReason: tr('Locked: Select a pack or enter valid ml', 'ಲಾಕ್ ಆಗಿದೆ: ಪ್ಯಾಕ್ ಆಯ್ಕೆ ಮಾಡಿ ಅಥವಾ ಮಾನ್ಯ ml ನಮೂದಿಸಿ'),
        };
      }
      if (selectedEqMl > ALT_ID_MAX_ML) {
        return {
          code: 'eligible_alt_id',
          pill: tr('MAJOR (21+) · ALT ID (UNLINKED)', 'ವಯಸ್ಕ (21+) · ಪರ್ಯಾಯ ID (ಜೋಡಣೆ ಇಲ್ಲ)'),
          pillClass: 'border-amber-300 bg-amber-50 text-emerald-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
          ageText: tr('21+ Confirmed', '21+ ದೃಢೀಕರಿಸಲಾಗಿದೆ'),
          tokenText: tr('Unlinked (Manual)', 'ಜೋಡಣೆ ಇಲ್ಲ (ಹಸ್ತಚಾಲಿತ)'),
          syncText: tr('Not Unified (Manual Fallback)', 'ಏಕೀಕೃತವಲ್ಲ (ಹಸ್ತಚಾಲಿತ ಪರ್ಯಾಯ)'),
          hideQuota: false,
          lockReason: tr(
            `Locked: Manual Alt-ID fallback demo is capped at ${ALT_ID_MAX_ML} ml eq. max`,
            `ಲಾಕ್ ಆಗಿದೆ: ಹಸ್ತಚಾಲಿತ ಪರ್ಯಾಯ ID ಡೆಮೊ ಗರಿಷ್ಠ ${ALT_ID_MAX_ML} ml ಸಮಾನಕ್ಕೆ ಸೀಮಿತವಾಗಿದೆ`
          ),
        };
      }
      return {
        code: 'eligible_alt_id',
        pill: tr('MAJOR (21+) · ALT ID (UNLINKED)', 'ವಯಸ್ಕ (21+) · ಪರ್ಯಾಯ ID (ಜೋಡಣೆ ಇಲ್ಲ)'),
        pillClass: 'border-amber-300 bg-amber-50 text-emerald-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
        ageText: tr('21+ Confirmed', '21+ ದೃಢೀಕರಿಸಲಾಗಿದೆ'),
        tokenText: tr('Unlinked (Manual)', 'ಜೋಡಣೆ ಇಲ್ಲ (ಹಸ್ತಚಾಲಿತ)'),
        syncText: tr('Not Unified (Manual Fallback)', 'ಏಕೀಕೃತವಲ್ಲ (ಹಸ್ತಚಾಲಿತ ಪರ್ಯಾಯ)'),
        hideQuota: false,
        lockReason: null,
      };
    }

    // Tab A & Tab B (OVSE QR flows)
    if (!step1Done) {
      return {
        code: 'pending',
        pill: tr('AWAITING CREDENTIAL', 'ಗುರುತಿನ ದಾಖಲೆಗಾಗಿ ಕಾಯುತ್ತಿದೆ'),
        pillClass: 'border-[#E5E3DA] bg-[#F3F2EC] text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200',
        ageText: tr('Not Verified', 'ಪರಿಶೀಲಿಸಿಲ್ಲ'),
        tokenText: '—',
        syncText: tr('Pending Step 1', 'ಹಂತ 1 ಬಾಕಿ ಇದೆ'),
        hideQuota: true,
        lockReason:
          methodTab === 'app_qr'
            ? tr('Locked: Complete Step 1 (Simulate Customer Approve) first', 'ಲಾಕ್ ಆಗಿದೆ: ಮೊದಲು ಹಂತ 1 (ಗ್ರಾಹಕರ ಅನುಮೋದನೆ) ಪೂರ್ಣಗೊಳಿಸಿ')
            : tr('Locked: Complete Step 1 (Simulate Card QR Scan) first', 'ಲಾಕ್ ಆಗಿದೆ: ಮೊದಲು ಹಂತ 1 (ಕಾರ್ಡ್ QR ಸ್ಕ್ಯಾನ್) ಪೂರ್ಣಗೊಳಿಸಿ'),
      };
    }

    if (matchState === 'idle' || matchState === 'scanning' || !realFrameScanned) {
      return {
        code: 'pending_face',
        pill: tr('AWAITING FACE MATCH', 'ಮುಖ ಹೊಂದಾಣಿಕೆಗೆ ಕಾಯುತ್ತಿದೆ'),
        pillClass: 'border-[#E5E3DA] bg-[#F3F2EC] text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200',
        ageText: tr('21+ Confirmed', '21+ ದೃಢೀಕರಿಸಲಾಗಿದೆ'),
        tokenText: quota?.token || 'CTK-89F2-BLR',
        syncText: tr('Unified ✓', 'ಏಕೀಕೃತ ✓'),
        hideQuota: true,
        lockReason: tr(
          'Locked: Capture a live camera frame or upload a selfie and run Step 2 match',
          'ಲಾಕ್ ಆಗಿದೆ: ಲೈವ್ ಕ್ಯಾಮೆರಾ ಫ್ರೇಮ್ ಸೆರೆಹಿಡಿಯಿರಿ ಅಥವಾ ಸೆಲ್ಫಿ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ ಹಂತ 2 ಹೊಂದಾಣಿಕೆ ನಡೆಸಿ'
        ),
      };
    }

    if (matchState === 'mismatch') {
      return {
        code: 'mismatch',
        pill: tr('PROXY / MISMATCH · BLOCKED', 'ಪ್ರಾಕ್ಸಿ / ಹೊಂದಿಕೆಯಾಗಿಲ್ಲ · ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ'),
        pillClass: 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200',
        ageText: tr('Not Verified', 'ಪರಿಶೀಲಿಸಿಲ್ಲ'),
        tokenText: '—',
        syncText: tr('Blocked', 'ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ'),
        hideQuota: true,
        lockReason: tr(
          'Locked: Face match failed — no manual override permitted',
          'ಲಾಕ್ ಆಗಿದೆ: ಮುಖ ಹೊಂದಾಣಿಕೆ ವಿಫಲವಾಗಿದೆ — ಹಸ್ತಚಾಲಿತ ಅನುಮೋದನೆಗೆ ಅವಕಾಶವಿಲ್ಲ'
        ),
      };
    }

    if (matchState === 'low_light') {
      return {
        code: 'low_light',
        pill: tr('RETRY REQUIRED · DO NOT GUESS', 'ಮರುಪ್ರಯತ್ನ ಅಗತ್ಯ · ಊಹಿಸಬೇಡಿ'),
        pillClass: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
        ageText: tr('Not Verified', 'ಪರಿಶೀಲಿಸಿಲ್ಲ'),
        tokenText: '—',
        syncText: tr('Pending Retry', 'ಮರುಪ್ರಯತ್ನ ಬಾಕಿ'),
        hideQuota: true,
        lockReason: tr(
          'Locked: Low lighting — retry or switch to backup ID',
          'ಲಾಕ್ ಆಗಿದೆ: ಮಂದ ಬೆಳಕು — ಮರುಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಬ್ಯಾಕಪ್ ID ಗೆ ಬದಲಾಯಿಸಿ'
        ),
      };
    }

    // matchState === 'match'
    if (effectiveDailyRemainingMl <= 0) {
      return {
        code: 'limit_reached',
        pill: tr('MAJOR (21+) · QUOTA REACHED', 'ವಯಸ್ಕ (21+) · ಮಿತಿ ತಲುಪಿದೆ'),
        pillClass: 'border-red-200 bg-amber-50 text-red-800 dark:border-red-900/60 dark:bg-amber-950/40 dark:text-red-200',
        ageText: tr('21+ Confirmed', '21+ ದೃಢೀಕರಿಸಲಾಗಿದೆ'),
        tokenText: quota?.token || 'CTK-89F2-BLR',
        syncText: isOfflineAfterMatch ? tr('Offline (Queued)', 'ಆಫ್‌ಲೈನ್ (ಕ್ಯೂನಲ್ಲಿದೆ)') : tr('Unified ✓', 'ಏಕೀಕೃತ ✓'),
        hideQuota: false,
        lockReason: tr('Locked: Daily quota reached (0 ml remaining)', 'ಲಾಕ್ ಆಗಿದೆ: ದೈನಂದಿನ ಮಿತಿ ತಲುಪಿದೆ (0 ml ಉಳಿದಿದೆ)'),
      };
    }

    if (selectedEqMl <= 0) {
      return {
        code: 'eligible',
        pill: tr('MAJOR (21+) · ELIGIBLE', 'ವಯಸ್ಕ (21+) · ಅರ್ಹ'),
        pillClass: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200',
        ageText: tr('21+ Confirmed', '21+ ದೃಢೀಕರಿಸಲಾಗಿದೆ'),
        tokenText: quota?.token || 'CTK-89F2-BLR',
        syncText: isOfflineAfterMatch ? tr('Offline (Queued)', 'ಆಫ್‌ಲೈನ್ (ಕ್ಯೂನಲ್ಲಿದೆ)') : tr('Unified ✓', 'ಏಕೀಕೃತ ✓'),
        hideQuota: false,
        lockReason: tr('Locked: Select a bottle/pack or enter valid ml', 'ಲಾಕ್ ಆಗಿದೆ: ಬಾಟಲಿ/ಪ್ಯಾಕ್ ಆಯ್ಕೆ ಮಾಡಿ ಅಥವಾ ಮಾನ್ಯ ml ನಮೂದಿಸಿ'),
      };
    }

    if (selectedEqMl > maxBuyableNowMl) {
      return {
        code: 'eligible',
        pill: tr('MAJOR (21+) · ELIGIBLE', 'ವಯಸ್ಕ (21+) · ಅರ್ಹ'),
        pillClass: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200',
        ageText: tr('21+ Confirmed', '21+ ದೃಢೀಕರಿಸಲಾಗಿದೆ'),
        tokenText: quota?.token || 'CTK-89F2-BLR',
        syncText: isOfflineAfterMatch ? tr('Offline (Queued)', 'ಆಫ್‌ಲೈನ್ (ಕ್ಯೂನಲ್ಲಿದೆ)') : tr('Unified ✓', 'ಏಕೀಕೃತ ✓'),
        hideQuota: false,
        lockReason: limitedByWeekly
          ? tr(
              `Locked: Selected ${formatMlRaw(selectedEqMl)} exceeds weekly cap remaining (${formatMlRaw(weeklyRemainingMl)})`,
              `ಲಾಕ್ ಆಗಿದೆ: ಆಯ್ಕೆ ಮಾಡಿದ ${formatMlRaw(selectedEqMl)} ಉಳಿದ ಸಾಪ್ತಾಹಿಕ ಮಿತಿಯನ್ನು (${formatMlRaw(weeklyRemainingMl)}) ಮೀರಿದೆ`
            )
          : tr(
              `Locked: Selected ${formatMlRaw(selectedEqMl)} exceeds max buyable now (${formatMlRaw(maxBuyableNowMl)})`,
              `ಲಾಕ್ ಆಗಿದೆ: ಆಯ್ಕೆ ಮಾಡಿದ ${formatMlRaw(selectedEqMl)} ಈಗ ಖರೀದಿಸಬಹುದಾದ ಗರಿಷ್ಠ ಮಿತಿಯನ್ನು (${formatMlRaw(maxBuyableNowMl)}) ಮೀರಿದೆ`
            ),
      };
    }

    return {
      code: 'eligible',
      pill: tr('MAJOR (21+) · ELIGIBLE', 'ವಯಸ್ಕ (21+) · ಅರ್ಹ'),
      pillClass: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200',
      ageText: tr('21+ Confirmed', '21+ ದೃಢೀಕರಿಸಲಾಗಿದೆ'),
      tokenText: quota?.token || 'CTK-89F2-BLR',
      syncText: isOfflineAfterMatch ? tr('Offline (Queued)', 'ಆಫ್‌ಲೈನ್ (ಕ್ಯೂನಲ್ಲಿದೆ)') : tr('Unified ✓', 'ಏಕೀಕೃತ ✓'),
      hideQuota: false,
      lockReason: null,
    };
  };

  const result = deriveResult();
  const methodLabel =
    methodTab === 'app_qr'
      ? tr('Aadhaar App Offline VC', 'ಆಧಾರ್ ಆಪ್ ಆಫ್‌ಲೈನ್ VC')
      : methodTab === 'print_qr'
        ? tr('Printed Secure QR', 'ಪ್ರಿಂಟ್ ಸೆಕ್ಯೂರ್ QR')
        : tr('Physical Alt ID (Manual)', 'ಭೌತಿಕ ಪರ್ಯಾಯ ID (ಹಸ್ತಚಾಲಿತ)');

  const canAuthorize = result.lockReason === null && !authorizing;

  const showProxyCard =
    simulateProxyAlert && !isAltId && result.code === 'eligible';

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
      units: selectedUnitsInternal,
      eqMl: selectedEqMl,
      packLabel: selectedPackLabel,
      proxyAlert: showProxyCard,
      altIdType: isAltId ? altIdType : null,
      eventDailyCap: isEventBoostActive ? eventBoost.approvedDailyCap : null,
      eventRefId: isEventBoostActive ? eventBoost.refId : null,
    });
    if (ok) {
      resetTerminal();
    }
  };

  const fitLineText = getFitLine(maxBuyableNowMl, lang);

  return (
    <div className="space-y-5">
      {/* Main Screen Heading */}
      <div>
        <h2 className="text-lg font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50 sm:text-xl">
          {t('sk.verify')}
        </h2>
        <p className="mt-0.5 text-xs leading-relaxed text-charcoal-600 dark:text-sage-300 sm:text-sm">
          {tr(
            'Verify legal age (21+) offline with zero server storage of photos or ID numbers. Supports Aadhaar App QR and no-phone backups.',
            'ಫೋಟೋಗಳು ಅಥವಾ ID ಸಂಖ್ಯೆಗಳ ಯಾವುದೇ ಸರ್ವರ್ ಸಂಗ್ರಹವಿಲ್ಲದೆ ಕಾನೂನು ವಯಸ್ಸನ್ನು (21+) ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಪರಿಶೀಲಿಸಿ. ಆಧಾರ್ ಆಪ್ QR ಮತ್ತು ಫೋನ್ ಇಲ್ಲದ ಪರ್ಯಾಯ ವಿಧಾನಗಳನ್ನು ಬೆಂಬಲಿಸುತ್ತದೆ.'
          )}
        </p>
        <p className="mt-1 text-[11px] font-medium text-charcoal-500 dark:text-sage-300/75">
          {tr(
            'Karnataka Excise Rule · Minimum Legal Age: 21+ (Rule 10(1)(e), Licence Rules 1967) · Illustrative demo.',
            'ಕರ್ನಾಟಕ ಅಬಕಾರಿ ನಿಯಮ · ಕನಿಷ್ಠ ಕಾನೂನು ವಯಸ್ಸು: 21+ (ನಿಯಮ 10(1)(e), ಪರವಾನಗಿ ನಿಯಮಗಳು 1967) · ಮಾದರಿ ಡೆಮೊ.'
          )}
        </p>
      </div>

      {/* Syncing / Back Online / Offline Banners (Part 3) */}
      {syncStatus === 'syncing' && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-700 dark:text-amber-300" />
          <span>
            {tr(
              `Syncing ${offlineQueue.length} queued sale(s)...`,
              `ಕ್ಯೂನಲ್ಲಿರುವ ${offlineQueue.length} ಮಾರಾಟ(ಗಳು) ಸಿಂಕ್ ಆಗುತ್ತಿವೆ...`
            )}
          </span>
        </div>
      )}

      {lastSyncBanner && syncStatus !== 'syncing' && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
            <span>{lastSyncBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={onDismissSyncBanner}
            className="rounded-full p-1 text-emerald-800 hover:bg-emerald-100 dark:text-emerald-200 dark:hover:bg-emerald-900/50"
            aria-label={tr('Dismiss sync banner', 'ಸಿಂಕ್ ಬ್ಯಾನರ್ ಮುಚ್ಚಿ')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {isOfflineBeforeMatch && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-amber-400 bg-amber-50 px-4 py-3 text-xs font-semibold leading-relaxed text-amber-950 dark:border-amber-700 dark:bg-amber-950/45 dark:text-amber-100"
        >
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
          <span>{t('sk.offlineBeforeMatch')}</span>
        </div>
      )}

      {isOfflineAfterMatch && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-amber-400 bg-amber-50 px-4 py-3 text-xs font-semibold leading-relaxed text-amber-950 dark:border-amber-700 dark:bg-amber-950/45 dark:text-amber-100"
        >
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
          <span>{t('sk.offlineAfterMatch')}</span>
        </div>
      )}

      {/* Expandable Pending Offline Queue Badge */}
      {offlineQueue.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-amber-300 bg-amber-50/90 dark:border-amber-800 dark:bg-amber-950/35">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
            <button
              type="button"
              onClick={() => setQueueExpanded((v) => !v)}
              className="inline-flex items-center gap-2 font-bold leading-snug text-amber-950 whitespace-normal break-words dark:text-amber-100"
            >
              <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300" />
              <span>
                {t('sk.savedOfflineBadge')} ({offlineQueue.length})
              </span>
              {queueExpanded ? <ChevronUp className="h-3.5 w-3.5 shrink-0" /> : <ChevronDown className="h-3.5 w-3.5 shrink-0" />}
            </button>
            <div className="flex items-center gap-2">
              {!offlineMode && (
                <button
                  type="button"
                  disabled={syncStatus === 'syncing'}
                  onClick={onSyncNow}
                  className="inline-flex items-center gap-1 rounded-full bg-[#0B3423] px-3 py-1 text-[11px] font-bold leading-snug text-white whitespace-normal break-words transition hover:bg-[#134631] disabled:opacity-60"
                >
                  <RefreshCw className={`h-3 w-3 shrink-0 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  {t('sk.syncNow')}
                </button>
              )}
              {offlineMode && (
                <button
                  type="button"
                  onClick={() => onToggleOfflineMode?.(false)}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-700 px-3 py-1 text-[11px] font-bold leading-snug text-white whitespace-normal break-words transition hover:bg-amber-800"
                >
                  <Wifi className="h-3 w-3 shrink-0" />
                  {tr('Reconnect &', 'ಮತ್ತೆ ಸಂಪರ್ಕಿಸಿ ಮತ್ತು')} {t('sk.syncNow')}
                </button>
              )}
            </div>
          </div>

          {queueExpanded && (
            <div className="border-t border-amber-200/80 bg-white/80 px-4 py-2.5 dark:border-amber-800/60 dark:bg-charcoal-900/80">
              <p className="mb-2 text-[10px] font-medium leading-relaxed text-charcoal-600 dark:text-sage-300">
                {tr(
                  'Zero-PII offline queue stored on this device only (no names, DOBs, photos, or event proofs).',
                  'ಈ ಸಾಧನದಲ್ಲಿ ಮಾತ್ರ ಸಂಗ್ರಹಿಸಲಾದ ಶೂನ್ಯ-PII ಆಫ್‌ಲೈನ್ ಕ್ಯೂ (ಯಾವುದೇ ಹೆಸರು, ಜನ್ಮ ದಿನಾಂಕ, ಫೋಟೋ ಅಥವಾ ಈವೆಂಟ್ ಪುರಾವೆಗಳಿಲ್ಲ).'
                )}
              </p>
              <div className="divide-y divide-[#ECEAE2] text-xs dark:divide-charcoal-700">
                {offlineQueue.map((item) => (
                  <div key={item.idempotency_key} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-mono font-bold text-[#0B3423] dark:text-marigold-300">
                        {item.idempotency_key}
                      </span>
                      <span className="text-charcoal-400">·</span>
                      <span className="font-mono text-charcoal-700 dark:text-sage-200">
                        {item.token === 'Unlinked' ? tr('Unlinked', 'ಜೋಡಣೆ ಇಲ್ಲ') : item.token}
                      </span>
                      <span className="text-charcoal-400">·</span>
                      <span className="font-semibold text-[#0B3423] dark:text-cream-50">
                        {translatePackText(item.pack_label, lang)} ({formatMlRaw(item.eqMl)} {tr('eq.', 'ಸಮಾನ')})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] tabular-nums text-charcoal-500 dark:text-sage-300">
                        {formatQueueTime(item.timestamp)} IST
                      </span>
                      <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold leading-snug text-amber-900 whitespace-normal break-words">
                        {t('sk.pendingSync')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Top Demo Controls Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E3DA] bg-white px-4 py-3 shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-charcoal-500 dark:text-sage-300/70">
              {tr('Demo Scenario', 'ಡೆಮೊ ಸನ್ನಿವೇಶ')}
            </span>
            {SCENARIOS.map((s) => {
              const active = scenario === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleScenarioChange(s.id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold leading-snug whitespace-normal break-words transition ${
                    active
                      ? 'bg-[#0B3423] text-white dark:bg-marigold-400 dark:text-charcoal-950'
                      : 'border border-[#E5E3DA] bg-[#FAF9F5] text-charcoal-700 hover:bg-[#EFEEE7] dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200 dark:hover:bg-charcoal-700'
                  }`}
                >
                  {scenarioLabel(s.id)}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            {/* Network Toggle (Part 3) */}
            <button
              type="button"
              onClick={() => onToggleOfflineMode?.(!offlineMode)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold leading-snug whitespace-normal break-words transition ${
                offlineMode
                  ? 'border-amber-400 bg-amber-100 text-amber-950 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
              }`}
            >
              {offlineMode ? <WifiOff className="h-3.5 w-3.5 shrink-0" /> : <Wifi className="h-3.5 w-3.5 shrink-0" />}
              <span>{offlineMode ? t('sk.simulateOffline') : t('sk.networkOnline')}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E3DA] pt-2.5 text-xs dark:border-charcoal-700">
          <div className="flex flex-wrap items-center gap-4">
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
                  className="inline-block h-3.5 w-3.5 rounded-full bg-white transition"
                  style={{ transform: simulateProxyAlert ? 'translateX(18px)' : 'translateX(3px)' }}
                />
              </button>
              <span>{tr('Simulate Proxy Alert (>8 km / 30 min)', 'ಪ್ರಾಕ್ಸಿ ಎಚ್ಚರಿಕೆ ಸಿಮ್ಯುಲೇಟ್ (>8 km / 30 ನಿಮಿಷ)')}</span>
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
              <span>{tr('Simulate Low Lighting / Uncertain Match', 'ಮಂದ ಬೆಳಕು / ಅಸ್ಪಷ್ಟ ಹೊಂದಾಣಿಕೆ ಸಿಮ್ಯುಲೇಟ್')}</span>
            </label>
          </div>
          <span className="text-[10px] font-medium text-charcoal-500 dark:text-sage-300/80">
            {t('sk.offlineNote')}
          </span>
        </div>

        {/* Demo Terminal Date Toggle (shown ONLY when an approved 1-day event request exists) */}
        {eventBoost && (
          <div className="flex w-full flex-wrap items-center gap-2 border-t border-[#E5E3DA] pt-2.5 text-xs dark:border-charcoal-700">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-charcoal-500 dark:text-sage-300/70">
              {tr('Terminal Date', 'ಟರ್ಮಿನಲ್ ದಿನಾಂಕ')}
            </span>
            <button
              type="button"
              onClick={() => onTerminalDateModeChange?.('event_day')}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold leading-snug whitespace-normal break-words transition ${
                terminalDateMode === 'event_day'
                  ? 'bg-[#0B3423] text-white dark:bg-marigold-400 dark:text-charcoal-950'
                  : 'border border-[#E5E3DA] bg-[#FAF9F5] text-charcoal-700 hover:bg-[#EFEEE7] dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200'
              }`}
            >
              {formatDisplayDate(eventBoost.approvedDate)} — {tr('Event Day', 'ಈವೆಂಟ್ ದಿನ')}
            </button>
            <button
              type="button"
              onClick={() => onTerminalDateModeChange?.('next_day')}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold leading-snug whitespace-normal break-words transition ${
                terminalDateMode === 'next_day'
                  ? 'bg-[#0B3423] text-white dark:bg-marigold-400 dark:text-charcoal-950'
                  : 'border border-[#E5E3DA] bg-[#FAF9F5] text-charcoal-700 hover:bg-[#EFEEE7] dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-200'
              }`}
            >
              {formatDisplayDate(getNextIsoDate(eventBoost.approvedDate))} — {tr('Next Day Expired', 'ಮರುದಿನ ಅವಧಿ ಮೀರಿದೆ')}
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
                {tr('Step 1 · Present Age Credential (Offline)', 'ಹಂತ 1 · ವಯಸ್ಸಿನ ಗುರುತಿನ ದಾಖಲೆ ನೀಡಿ (ಆಫ್‌ಲೈನ್)')}
              </h2>
              {step1Done && !isNoCredential && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold leading-snug text-emerald-800 whitespace-normal break-words dark:bg-emerald-950/50 dark:text-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  {tr('Step 1 Ready', 'ಹಂತ 1 ಸಿದ್ಧ')}
                </span>
              )}
            </div>

            {isNoCredential ? (
              <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-6 py-10 text-center dark:border-charcoal-700 dark:bg-charcoal-800/60">
                <Ban className="h-7 w-7 text-charcoal-400" />
                <p className="mt-3 text-sm font-bold text-charcoal-800 dark:text-cream-50">
                  {tr('No valid credential presented — verification cannot start.', 'ಯಾವುದೇ ಮಾನ್ಯ ಗುರುತಿನ ದಾಖಲೆ ನೀಡಿಲ್ಲ — ಪರಿಶೀಲನೆ ಪ್ರಾರಂಭಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ.')}
                </p>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-charcoal-500 dark:text-sage-300/80">
                  {tr(
                    'Ask the customer to present the Aadhaar App QR, a Printed Card Secure QR, or an original physical Alt ID (DL / Voter ID / Passport).',
                    'ಗ್ರಾಹಕರನ್ನು ಆಧಾರ್ ಆಪ್ QR, ಪ್ರಿಂಟ್ ಕಾರ್ಡ್ ಸೆಕ್ಯೂರ್ QR ಅಥವಾ ಮೂಲ ಭೌತಿಕ ಪರ್ಯಾಯ ID (DL / ಮತದಾರರ ID / ಪಾಸ್‌ಪೋರ್ಟ್) ತೋರಿಸಲು ಕೇಳಿ.'
                  )}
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
                        className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-center text-xs font-semibold leading-snug whitespace-normal break-words transition ${
                          active
                            ? 'bg-white text-[#0B3423] shadow-sm dark:bg-charcoal-900 dark:text-cream-50'
                            : 'text-charcoal-600 hover:text-[#0B3423] dark:text-sage-300 dark:hover:text-cream-50'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{methodTabLabel(m.id)}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Tab A: Aadhaar App QR */}
                {methodTab === 'app_qr' && (
                  <div className="mt-4 space-y-3">
                    <CounterQrSvg terminalId={terminalId} approved={step1Done} />
                    <p className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                      {tr(
                        'Customer scans with the Aadhaar App and taps Approve to share only:',
                        'ಗ್ರಾಹಕರು ಆಧಾರ್ ಆಪ್ ಮೂಲಕ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ ಇದನ್ನು ಮಾತ್ರ ಹಂಚಲು ಅನುಮೋದಿಸಿ ಟ್ಯಾಪ್ ಮಾಡುತ್ತಾರೆ:'
                      )}{' '}
                      <strong className="text-[#0B3423] dark:text-cream-50">
                        {tr('Age Status (21+ / Under 21) + Signed Photo.', 'ವಯಸ್ಸಿನ ಸ್ಥಿತಿ (21+ / 21 ಕ್ಕಿಂತ ಕಡಿಮೆ) + ಸಹಿ ಮಾಡಿದ ಫೋಟೋ.')}
                      </strong>
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold leading-snug text-emerald-800 whitespace-normal break-words dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                        {tr(
                          'Offline Signature Verified (OVSE Demo) · No Central Server Call',
                          'ಆಫ್‌ಲೈನ್ ಸಹಿ ದೃಢೀಕರಿಸಲಾಗಿದೆ (OVSE ಡೆಮೊ) · ಕೇಂದ್ರ ಸರ್ವರ್ ಕರೆ ಇಲ್ಲ'
                        )}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={isOfflineBeforeMatch}
                      onClick={handleStep1Action}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-full bg-[#0B3423] px-5 py-2.5 text-center text-xs font-bold leading-snug text-white whitespace-normal break-words transition hover:bg-[#134631] disabled:cursor-not-allowed disabled:bg-[#C8CEC9] disabled:text-charcoal-600 dark:bg-marigold-400 dark:text-charcoal-950 dark:hover:bg-marigold-300"
                    >
                      <Smartphone className="h-4 w-4 shrink-0" />
                      {step1Done
                        ? tr('Customer Approval Received (Tap to Re-scan)', 'ಗ್ರಾಹಕರ ಅನುಮೋದನೆ ಸ್ವೀಕರಿಸಲಾಗಿದೆ (ಮತ್ತೆ ಸ್ಕ್ಯಾನ್ ಮಾಡಲು ಟ್ಯಾಪ್ ಮಾಡಿ)')
                        : tr('Simulate Customer Approve', 'ಗ್ರಾಹಕರ ಅನುಮೋದನೆ ಸಿಮ್ಯುಲೇಟ್ ಮಾಡಿ')}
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
                        {tr('Scan e-Aadhaar Printout / PVC Secure QR', 'ಇ-ಆಧಾರ್ ಪ್ರಿಂಟ್‌ಔಟ್ / PVC ಸೆಕ್ಯೂರ್ QR ಸ್ಕ್ಯಾನ್ ಮಾಡಿ')}
                      </p>
                      <button
                        type="button"
                        disabled={isOfflineBeforeMatch}
                        onClick={handleStep1Action}
                        className="mt-3 inline-flex min-h-[40px] items-center justify-center gap-2 rounded-full bg-[#0B3423] px-5 py-2.5 text-center text-xs font-bold leading-snug text-white whitespace-normal break-words transition hover:bg-[#134631] disabled:cursor-not-allowed disabled:bg-[#C8CEC9] disabled:text-charcoal-600 dark:bg-marigold-400 dark:text-charcoal-950 dark:hover:bg-marigold-300"
                      >
                        <QrCode className="h-4 w-4 shrink-0" />
                        {step1Done
                          ? tr('Card Secure QR Scanned ✓', 'ಕಾರ್ಡ್ ಸೆಕ್ಯೂರ್ QR ಸ್ಕ್ಯಾನ್ ಆಗಿದೆ ✓')
                          : tr('Simulate Card QR Scan', 'ಕಾರ್ಡ್ QR ಸ್ಕ್ಯಾನ್ ಸಿಮ್ಯುಲೇಟ್ ಮಾಡಿ')}
                      </button>
                    </div>

                    {step1Done && scenario !== 'minor' && (
                      <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold leading-snug text-teal-900 dark:border-teal-900/60 dark:bg-teal-950/40 dark:text-teal-200">
                        <Link2 className="h-4 w-4 shrink-0" />
                        {tr(
                          `Unified Token Matched: Same ${quota?.token || 'CTK-89F2-BLR'} account as Aadhaar App`,
                          `ಏಕೀಕೃತ ಟೋಕನ್ ಹೊಂದಿಕೆಯಾಗಿದೆ: ಆಧಾರ್ ಆಪ್‌ನಂತೆಯೇ ಅದೇ ${quota?.token || 'CTK-89F2-BLR'} ಖಾತೆ`
                        )}
                      </div>
                    )}

                    <p className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                      {tr(
                        'Reads the digitally signed Secure QR offline, checks 21+ status locally in RAM, and passes the embedded photo to Step 2. Both the Aadhaar App and Printed Secure QR resolve to the same anonymous token via an in-memory one-way salted hash.',
                        'ಡಿಜಿಟಲ್ ಸಹಿ ಮಾಡಿದ ಸೆಕ್ಯೂರ್ QR ಅನ್ನು ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಓದಿ, RAM ನಲ್ಲಿ 21+ ಸ್ಥಿತಿಯನ್ನು ಪರಿಶೀಲಿಸಿ, ಫೋಟೋವನ್ನು ಹಂತ 2 ಕ್ಕೆ ಕಳುಹಿಸುತ್ತದೆ. ಆಧಾರ್ ಆಪ್ ಮತ್ತು ಪ್ರಿಂಟ್ ಸೆಕ್ಯೂರ್ QR ಎರಡೂ ಒನ್-ವೇ ಸಾಲ್ಟೆಡ್ ಹ್ಯಾಶ್ ಮೂಲಕ ಒಂದೇ ಅನಾಮಧೇಯ ಟೋಕನ್‌ಗೆ ಜೋಡಣೆಯಾಗುತ್ತವೆ.'
                      )}
                    </p>
                    <p className="text-[11px] text-charcoal-500 dark:text-sage-300/75">
                      {tr(
                        'Older printed cards without a Secure QR photo cannot be verified here.',
                        'ಸೆಕ್ಯೂರ್ QR ಫೋಟೋ ಇಲ್ಲದ ಹಳೆಯ ಪ್ರಿಂಟ್ ಕಾರ್ಡ್‌ಗಳನ್ನು ಇಲ್ಲಿ ಪರಿಶೀಲಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ.'
                      )}
                    </p>
                  </div>
                )}

                {/* Tab C: Physical Alt ID */}
                {methodTab === 'alt_id' && (
                  <div className="mt-4 space-y-4">
                    <div>
                      <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-charcoal-500 dark:text-sage-300/80">
                        {tr('Select Original Physical ID Presented', 'ನೀಡಿರುವ ಮೂಲ ಭೌತಿಕ ID ಆಯ್ಕೆ ಮಾಡಿ')}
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
                              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold leading-snug whitespace-normal break-words transition ${
                                active
                                  ? 'border-[#0B3423] bg-[#0B3423] text-white dark:border-marigold-400 dark:bg-marigold-400 dark:text-charcoal-950'
                                  : 'border-[#D6D3C8] bg-white text-charcoal-700 hover:bg-[#F3F2EC] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200'
                              }`}
                            >
                              {altIdLabel(opt)}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-3.5 text-xs font-semibold leading-snug text-[#0B3423] dark:border-charcoal-700 dark:bg-charcoal-800/70 dark:text-cream-100">
                      <input
                        type="checkbox"
                        disabled={isOfflineBeforeMatch}
                        checked={altIdChecked}
                        onChange={(e) => handleAltIdCheckToggle(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-charcoal-300 accent-[#0B3423]"
                      />
                      <span>
                        {tr(
                          'I have visually checked the original physical ID and confirmed Legal Age (21+)',
                          'ನಾನು ಮೂಲ ಭೌತಿಕ ID ಯನ್ನು ದೃಶ್ಯವಾಗಿ ಪರಿಶೀಲಿಸಿ ಕಾನೂನು ವಯಸ್ಸನ್ನು (21+) ದೃಢೀಕರಿಸಿದ್ದೇನೆ'
                        )}
                      </span>
                    </label>

                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
                      <span>
                        {tr(
                          <><strong>Non-Aadhaar Fallback:</strong> Confirms legal age (Major), but manual physical checks cannot automatically unify cross-shop daily quotas like standardized QR credentials. Sales are logged separately as <strong>Alt ID (Unlinked)</strong>.</>,
                          <><strong>ಆಧಾರ್-ಯೇತರ ಪರ್ಯಾಯ:</strong> ಕಾನೂನು ವಯಸ್ಸನ್ನು (21+) ದೃಢೀಕರಿಸುತ್ತದೆ, ಆದರೆ ಹಸ್ತಚಾಲಿತ ಭೌತಿಕ ಪರಿಶೀಲನೆಯು QR ನಂತೆ ಅಂಗಡಿಗಳ ನಡುವೆ ದೈನಂದಿನ ಮಿತಿಯನ್ನು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಏಕೀಕರಿಸುವುದಿಲ್ಲ. ಮಾರಾಟವನ್ನು <strong>ಪರ್ಯಾಯ ID (ಜೋಡಣೆ ಇಲ್ಲ)</strong> ಎಂದು ಪ್ರತ್ಯೇಕವಾಗಿ ದಾಖಲಿಸಲಾಗುತ್ತದೆ.</>
                        )}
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

        {/* RIGHT COLUMN — Result, Quota & Tap-a-Bottle Picker */}
        <div className="space-y-5 lg:col-span-5">
          {/* Verification Result Card */}
          <section className="rounded-2xl border border-[#E5E3DA] bg-white p-5 shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
            <h2 className="text-sm font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50">
              {t('sk.verificationResult')}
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
                <dt className="text-charcoal-500 dark:text-sage-300/80">{tr('Method', 'ವಿಧಾನ')}</dt>
                <dd className="text-right font-semibold text-[#0B3423] dark:text-cream-50">{methodLabel}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-charcoal-500 dark:text-sage-300/80">{tr('Age Check', 'ವಯಸ್ಸಿನ ಪರಿಶೀಲನೆ')}</dt>
                <dd className="text-right font-semibold text-[#0B3423] dark:text-cream-50">{result.ageText}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-charcoal-500 dark:text-sage-300/80">{tr('Quota Token', 'ಕೋಟಾ ಟೋಕನ್')}</dt>
                <dd className="text-right font-mono font-bold text-[#0B3423] dark:text-cream-50">
                  {result.tokenText}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-charcoal-500 dark:text-sage-300/80">{tr('Cross-Shop Sync', 'ಅಂಗಡಿಗಳ ನಡುವೆ ಸಿಂಕ್')}</dt>
                <dd className="text-right font-semibold text-[#0B3423] dark:text-cream-50">{result.syncText}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-charcoal-500 dark:text-sage-300/80">{tr('Retention', 'ಡೇಟಾ ಸಂಗ್ರಹ')}</dt>
                <dd className="text-right font-semibold text-emerald-800 dark:text-emerald-300">
                  {tr('None · Purged from RAM (0 bytes)', 'ಇಲ್ಲ · RAM ನಿಂದ ಅಳಿಸಲಾಗಿದೆ (0 ಬೈಟ್ಸ್)')}
                </dd>
              </div>
            </dl>

            {showProxyCard && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
                <span>
                  {tr(
                    <><strong>Proxy Suspected (rule_based):</strong> Previous purchase ~11.9 km away within 22 min (&gt;8 km / 30 min rule). Flagged for human review; no automatic ban.</>,
                    <><strong>ಪ್ರಾಕ್ಸಿ ಶಂಕೆ (ನಿಯಮ-ಆಧಾರಿತ):</strong> ಹಿಂದಿನ ಖರೀದಿ 22 ನಿಮಿಷಗಳಲ್ಲಿ ~11.9 km ದೂರದಲ್ಲಿದೆ (&gt;8 km / 30 ನಿಮಿಷ ನಿಯಮ). ಮಾನವ ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸಲಾಗಿದೆ; ಸ್ವಯಂಚಾಲಿತ ನಿರ್ಬಂಧವಿಲ್ಲ.</>
                  )}
                </span>
              </div>
            )}
          </section>

          {/* Anonymous Quota Availability Card */}
          <section className="rounded-2xl border border-[#E5E3DA] bg-white p-5 shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50">
                {t('sk.quotaAvailability')}
              </h2>
              {!isAltId && !result.hideQuota && (
                <span className="font-mono text-[11px] font-bold text-[#0B3423] dark:text-marigold-300">
                  {quota?.token || 'CTK-89F2-BLR'}
                </span>
              )}
            </div>

            {isAltId ? (
              <div className="mt-3 space-y-2 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-4 text-xs leading-relaxed text-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-800/60 dark:text-sage-200">
                <div>
                  {tr(
                    <>Cross-shop quota balance unavailable for un-scanned physical IDs. Sale is logged under Manual Alt-ID audit trail (capped at <strong>{ALT_ID_MAX_ML} ml eq.</strong> per checkout).</>,
                    <>ಸ್ಕ್ಯಾನ್ ಮಾಡದ ಭೌತಿಕ ID ಗಳಿಗೆ ಅಂಗಡಿಗಳ ನಡುವೆ ಕೋಟಾ ಬಾಕಿ ಲಭ್ಯವಿಲ್ಲ. ಮಾರಾಟವನ್ನು ಹಸ್ತಚಾಲಿತ ಪರ್ಯಾಯ ID ಆಡಿಟ್ ಲಾಗ್‌ನಲ್ಲಿ ದಾಖಲಿಸಲಾಗುತ್ತದೆ (ಪ್ರತಿ ಚೆಕ್‌ಔಟ್‌ಗೆ ಗರಿಷ್ಠ <strong>{ALT_ID_MAX_ML} ml ಸಮಾನ</strong>).</>
                  )}
                </div>
                <div className="font-semibold text-[#0B3423] dark:text-emerald-300">
                  {getFitLine(ALT_ID_MAX_ML, lang)}
                </div>
              </div>
            ) : result.hideQuota ? (
              <div className="relative mt-3 overflow-hidden rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-4 dark:border-charcoal-700 dark:bg-charcoal-800/60">
                <div className="grid select-none grid-cols-3 gap-2 opacity-30 blur-[5px]" aria-hidden="true">
                  <div className="rounded-xl bg-white p-2.5 text-center dark:bg-charcoal-900">
                    <div className="text-[10px] font-bold">{tr('DAILY', 'ದೈನಂದಿನ')}</div>
                    <div className="mt-1 text-base font-extrabold">— ml</div>
                  </div>
                  <div className="rounded-xl bg-white p-2.5 text-center dark:bg-charcoal-900">
                    <div className="text-[10px] font-bold">{tr('WEEKLY', 'ಸಾಪ್ತಾಹಿಕ')}</div>
                    <div className="mt-1 text-base font-extrabold">— ml</div>
                  </div>
                  <div className="rounded-xl bg-white p-2.5 text-center dark:bg-charcoal-900">
                    <div className="text-[10px] font-bold">{tr('MONTHLY', 'ಮಾಸಿಕ')}</div>
                    <div className="mt-1 text-base font-extrabold">— ml</div>
                  </div>
                </div>
                <div className="absolute inset-0 flex items-center justify-center bg-white/40 px-4 text-center dark:bg-charcoal-900/50">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D6D3C8] bg-white px-3 py-1 text-[11px] font-semibold leading-snug text-charcoal-700 shadow-sm whitespace-normal break-words dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200">
                    <Lock className="h-3 w-3 shrink-0" />
                    {tr('Quota hidden until verification passes', 'ಪರಿಶೀಲನೆ ಯಶಸ್ವಿಯಾಗುವವರೆಗೆ ಕೋಟಾ ಮರೆಮಾಡಲಾಗಿದೆ')}
                  </span>
                </div>
              </div>
            ) : (
              <>
                {isEventBoostActive && (
                  <div className="mt-3 space-y-1">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D8E2DC] bg-[#F1F5F2] px-3 py-1 text-[11px] font-bold leading-snug text-[#0B3423] whitespace-normal break-words dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#2D6A4F] dark:text-emerald-300" />
                      {tr(
                        `Daily Cap: ${formatMlRaw(effectiveDailyCapMl)} · Govt-Approved 1-Day Limit`,
                        `ದೈನಂದಿನ ಮಿತಿ: ${formatMlRaw(effectiveDailyCapMl)} · ಸರ್ಕಾರ ಅನುಮೋದಿತ 1-ದಿನದ ಮಿತಿ`
                      )}
                    </span>
                    <p className="text-[10px] font-medium text-charcoal-500 dark:text-sage-300/80">
                      {tr('No action needed — automatically synced', 'ಯಾವುದೇ ಕ್ರಮ ಅಗತ್ಯವಿಲ್ಲ — ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಸಿಂಕ್ ಆಗಿದೆ')}
                    </p>
                  </div>
                )}

                {isEventBoostExpired && (
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#D6D3C8] bg-[#F3F2EC] px-3 py-1 text-[11px] font-semibold leading-snug text-charcoal-600 whitespace-normal break-words dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-300">
                    {tr(
                      `Standard daily cap active (${formatMlRaw(standardDailyCapMl)}).`,
                      `ಸಾಮಾನ್ಯ ದೈನಂದಿನ ಮಿತಿ ಸಕ್ರಿಯವಾಗಿದೆ (${formatMlRaw(standardDailyCapMl)}).`
                    )}
                  </div>
                )}

                <div className="mt-3 grid grid-cols-3 gap-2.5 tabular-nums">
                  <div
                    className={`rounded-xl border p-3 ${
                      effectiveDailyRemainingMl <= 0
                        ? 'border-red-200 bg-red-50/70 dark:border-red-900/60 dark:bg-red-950/30'
                        : 'border-[#0B3423]/20 bg-[#0B3423] text-white'
                    }`}
                  >
                    <div
                      className={`text-[9px] font-bold uppercase tracking-wider leading-snug break-words ${
                        effectiveDailyRemainingMl <= 0 ? 'text-red-800 dark:text-red-200' : 'text-[#C8DBD1]'
                      }`}
                    >
                      {tr('Daily Left', 'ದೈನಂದಿನ ಬಾಕಿ')}
                    </div>
                    <div
                      className={`mt-1 text-base font-extrabold ${
                        effectiveDailyRemainingMl <= 0 ? 'text-red-900 dark:text-red-100' : 'text-white'
                      }`}
                    >
                      {formatMlRaw(effectiveDailyRemainingMl)}
                    </div>
                    <div
                      className={`mt-0.5 text-[10px] leading-snug ${
                        effectiveDailyRemainingMl <= 0 ? 'text-red-700 dark:text-red-300' : 'text-[#C8DBD1]'
                      }`}
                    >
                      {isEventBoostActive
                        ? tr(`of ${formatMlRaw(effectiveDailyCapMl)} Event`, `${formatMlRaw(effectiveDailyCapMl)} ಈವೆಂಟ್‌ನಲ್ಲಿ`)
                        : tr(
                            `of ${formatMlRaw(standardDailyCapMl)}${quota?.voluntary_cap_active ? ' (Vol.)' : ''}`,
                            `${formatMlRaw(standardDailyCapMl)} ರಲ್ಲಿ${quota?.voluntary_cap_active ? ' (ಸ್ವಯಂ)' : ''}`
                          )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-3 dark:border-charcoal-700 dark:bg-charcoal-800/60">
                    <div className="text-[9px] font-bold uppercase tracking-wider leading-snug break-words text-charcoal-500 dark:text-sage-300">
                      {tr('Weekly Left', 'ಸಾಪ್ತಾಹಿಕ ಬಾಕಿ')}
                    </div>
                    <div className="mt-1 text-base font-extrabold text-[#0B3423] dark:text-cream-50">
                      {formatMlRaw(weeklyRemainingMl)}
                    </div>
                    <div className="mt-0.5 text-[10px] leading-snug text-charcoal-500 dark:text-sage-300/80">
                      {tr(`of ${formatMlRaw(weeklyCapMl)}`, `${formatMlRaw(weeklyCapMl)} ರಲ್ಲಿ`)}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-3 dark:border-charcoal-700 dark:bg-charcoal-800/60">
                    <div className="text-[9px] font-bold uppercase tracking-wider leading-snug break-words text-charcoal-500 dark:text-sage-300">
                      {tr('Monthly Left', 'ಮಾಸಿಕ ಬಾಕಿ')}
                    </div>
                    <div className="mt-1 text-base font-extrabold text-[#0B3423] dark:text-cream-50">
                      {formatMlRaw(monthlyRemainingMl)}
                    </div>
                    <div className="mt-0.5 text-[10px] leading-snug text-charcoal-500 dark:text-sage-300/80">
                      {tr(`of ${formatMlRaw(monthlyCapMl)}`, `${formatMlRaw(monthlyCapMl)} ರಲ್ಲಿ`)}
                    </div>
                  </div>
                </div>

                {/* Plain-language inline fit line (no click needed) */}
                <div className="mt-2.5 rounded-xl border border-[#DCE5DF] bg-[#F4F8F5] px-3 py-2 text-[11px] font-semibold leading-snug text-[#0B3423] dark:border-charcoal-700 dark:bg-charcoal-800/80 dark:text-emerald-200">
                  {fitLineText}
                </div>

                {queuedMlTotal > 0 && (
                  <p className="mt-1.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                    {tr(
                      `Includes ${formatMlRaw(queuedMlTotal)} saved offline & pending sync on this device.`,
                      `ಈ ಸಾಧನದಲ್ಲಿ ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಉಳಿಸಿದ ಮತ್ತು ಸಿಂಕ್‌ಗೆ ಬಾಕಿ ಇರುವ ${formatMlRaw(queuedMlTotal)} ಸೇರಿದೆ.`
                    )}
                  </p>
                )}

                {isEventBoostActive ? (
                  <p className="mt-2 text-[11px] font-medium leading-relaxed text-charcoal-600 tabular-nums dark:text-sage-300">
                    {limitedByWeekly
                      ? tr(
                          `Daily left: ${formatMlRaw(effectiveDailyRemainingMl)} · Max buyable now: ${formatMlRaw(maxBuyableNowMl)} (limited by weekly cap).`,
                          `ದೈನಂದಿನ ಬಾಕಿ: ${formatMlRaw(effectiveDailyRemainingMl)} · ಈಗ ಖರೀದಿಸಬಹುದಾದ ಗರಿಷ್ಠ ಮಿತಿ: ${formatMlRaw(maxBuyableNowMl)} (ಸಾಪ್ತಾಹಿಕ ಮಿತಿಯಿಂದ ಸೀಮಿತ).`
                        )
                      : tr(
                          `Max buyable now: ${formatMlRaw(maxBuyableNowMl)} · Reverts to standard ${formatMlRaw(standardDailyCapMl)} tomorrow.`,
                          `ಈಗ ಖರೀದಿಸಬಹುದಾದ ಗರಿಷ್ಠ ಮಿತಿ: ${formatMlRaw(maxBuyableNowMl)} · ನಾಳೆ ಸಾಮಾನ್ಯ ${formatMlRaw(standardDailyCapMl)} ಕ್ಕೆ ಮರಳುತ್ತದೆ.`
                        )}
                  </p>
                ) : (
                  <p className="mt-2 text-[10px] leading-relaxed text-charcoal-500 dark:text-sage-300/75">
                    {volumeTooltip}
                  </p>
                )}
              </>
            )}
          </section>

          {/* Authorize Purchase Card — Tap-a-Bottle Picker */}
          <section className="rounded-2xl border border-[#E5E3DA] bg-white p-5 shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50">
                {t('sk.authorizePurchase')}
              </h2>
              {isVerifiedSession && (
                <span className="rounded-full border border-[#D8E2DC] bg-[#F1F5F2] px-2.5 py-0.5 text-[10px] font-bold leading-snug tabular-nums text-[#0B3423] whitespace-normal break-words dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-emerald-300">
                  {selectedPackLabel}
                </span>
              )}
            </div>

            {isVerifiedSession ? (
              <div className="mt-3 space-y-3">
                <p className="text-[11px] font-medium text-charcoal-600 dark:text-sage-300">
                  {t('sk.packHelper')}
                </p>

                <div className="space-y-3">
                  {RETAIL_PACK_CATEGORIES.map((cat) => {
                    const packs = RETAIL_PACKS.filter((p) => p.category === cat.id);
                    return (
                      <div key={cat.id} className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-charcoal-500 dark:text-sage-300">
                          <span>{lang === 'kn' ? cat.labelKn : cat.labelEn}</span>
                          <span className="font-medium normal-case tracking-normal text-charcoal-400">
                            {cat.abvNote}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {packs.map((pack) => {
                            const overLimit = pack.eqMl > effectiveLimitForPacksMl;
                            const isSelected = !usingCustom && selectedPackId === pack.id;
                            return (
                              <button
                                key={pack.id}
                                type="button"
                                disabled={overLimit}
                                onClick={() => {
                                  setSelectedPackId(pack.id);
                                  setCustomSpiritsMl('');
                                }}
                                className={`flex flex-col items-start rounded-xl border px-2.5 py-1.5 text-left transition ${
                                  overLimit
                                    ? 'cursor-not-allowed border-[#E5E3DA] bg-[#F5F4EE] text-charcoal-400 opacity-70 dark:border-charcoal-700 dark:bg-charcoal-800/50'
                                    : isSelected
                                      ? 'border-[#0B3423] bg-[#0B3423] text-white shadow-sm dark:border-marigold-400 dark:bg-marigold-400 dark:text-charcoal-950'
                                      : 'border-[#D6D3C8] bg-[#FAF9F5] text-[#0B3423] hover:bg-[#EDF2EE] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-cream-100'
                                }`}
                              >
                                <span className="text-[11px] font-extrabold leading-tight">
                                  {pack.sizeLabel} {lang === 'kn' ? pack.labelKn : pack.labelEn}
                                </span>
                                <span
                                  className={`text-[9px] font-semibold tabular-nums ${
                                    isSelected
                                      ? 'text-emerald-200 dark:text-charcoal-800'
                                      : overLimit
                                        ? 'text-charcoal-400'
                                        : 'text-charcoal-500 dark:text-sage-300'
                                  }`}
                                >
                                  {overLimit
                                    ? t('sk.overLimit')
                                    : `${pack.eqMl} ml ${tr('eq.', 'ಸಮಾನ')}`}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Optional Custom ml Spirits Input */}
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3 py-2 dark:border-charcoal-700 dark:bg-charcoal-800/60">
                  <label htmlFor="custom-spirits-ml" className="text-[11px] font-semibold text-charcoal-700 dark:text-sage-200">
                    {t('sk.customSpirits')}
                  </label>
                  <input
                    id="custom-spirits-ml"
                    type="number"
                    min="10"
                    step="10"
                    max="1800"
                    placeholder={tr('e.g. 60', 'ಉದಾ. 60')}
                    value={customSpiritsMl}
                    onChange={(e) => setCustomSpiritsMl(e.target.value)}
                    className="w-24 rounded-lg border border-[#D6D3C8] bg-white px-2.5 py-1 text-right text-xs font-bold tabular-nums text-[#0B3423] dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-cream-100"
                  />
                </div>
              </div>
            ) : (
              <div className="mt-3 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3.5 py-3 text-xs leading-relaxed text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-800/60 dark:text-sage-300">
                <Lock className="mr-1.5 inline h-3.5 w-3.5 text-charcoal-400" />
                {tr(
                  `${t('sk.selectPack')} unlocks after Step 2 live face match succeeds (or physical Alt-ID check).`,
                  `ಹಂತ 2 ಲೈವ್ ಮುಖ ಹೊಂದಾಣಿಕೆ (ಅಥವಾ ಭೌತಿಕ ಪರ್ಯಾಯ ID ಪರಿಶೀಲನೆ) ಯಶಸ್ವಿಯಾದ ನಂತರ ${t('sk.selectPack')} ಅನ್‌ಲಾಕ್ ಆಗುತ್ತದೆ.`
                )}
              </div>
            )}

            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                disabled={!canAuthorize}
                onClick={handleApprove}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#0B3423] px-5 py-3 text-center text-xs font-bold leading-snug text-white whitespace-normal break-words transition hover:bg-[#134631] disabled:cursor-not-allowed disabled:bg-[#C8CEC9] disabled:text-charcoal-600 dark:bg-marigold-400 dark:text-charcoal-950 dark:hover:bg-marigold-300 dark:disabled:bg-charcoal-700 dark:disabled:text-sage-400"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {authorizing
                  ? t('sk.recordingSale')
                  : isOfflineAfterMatch
                    ? tr(
                        `Save Offline (${formatMlRaw(selectedEqMl)} eq.)`,
                        `ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಉಳಿಸಿ (${formatMlRaw(selectedEqMl)} ಸಮಾನ)`
                      )
                    : t('sk.approveRecord')}
              </button>

              {result.lockReason && (
                <p className="flex items-start gap-1.5 text-[11px] font-semibold leading-snug text-charcoal-600 dark:text-sage-300">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-charcoal-400" />
                  <span>{result.lockReason}</span>
                </p>
              )}

              <button
                type="button"
                onClick={resetTerminal}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full border border-[#D6D3C8] bg-white px-5 py-2.5 text-center text-xs font-semibold leading-snug text-charcoal-700 whitespace-normal break-words transition hover:bg-[#F3F2EC] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200 dark:hover:bg-charcoal-700"
              >
                {t('sk.clearTerminal')}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
