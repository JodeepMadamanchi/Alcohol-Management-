import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Download,
  FileWarning,
  HeartHandshake,
  History,
  Info,
  LayoutDashboard,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../api/client';
import { PortalShell } from '../components/layout/PortalShell';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatCard,
  StatusBadge,
  SuccessBanner,
} from '../components/ui/StateViews';
import { CitizenSupportSection } from '../components/support/CitizenSupportSection';
import { EventRequestsView } from '../components/citizen/EventRequestsView';
import {
  addDaysToIso,
  formatDisplayDate,
  formatShortDayMonth,
  getApprovedVaultStatus,
  useEventRequests,
} from '../context/EventRequestsContext';
import { DemoDateControl } from '../components/ui/DemoDateControl';
import {
  translateBackendMessage,
  translateDisputeReason,
  translateDistrict,
  translateShopName,
  translateStatus,
  translateZone,
  useLanguage,
} from '../i18n';
import {
  describeTransactionPack,
  formatMl,
  formatMlRaw,
  getFitLine,
  mlToUnits,
  unitsToMl,
  VOLUME_TOOLTIP_EN,
  VOLUME_TOOLTIP_KN,
} from '../utils/volumeDisplay';

const COUNTABLE_STATUSES = new Set(['completed', 'flagged', 'disputed']);

function round1(n) {
  return Math.round(Number(n) * 10) / 10;
}

function getIstDateKey(isoOrMs) {
  return new Date(isoOrMs).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function computeAllowanceMath({
  transactions,
  standardDailyCap,
  weeklyCap,
  monthlyCap,
  activeTodayApproved,
  dailyUsedUnitsOverride,
  activeDemoDate,
}) {
  const todayIstKey = activeDemoDate || getIstDateKey(Date.now());
  const weekStartKey = addDaysToIso(todayIstKey, -6);
  const monthStartKey = addDaysToIso(todayIstKey, -29);

  let txnDailyUsed = 0;
  let weeklyUsed = 0;
  let monthlyUsed = 0;
  let count7d = 0;
  let count30d = 0;
  let totalAllShownUnits = 0;
  const in7DayIds = new Set();
  const isTodayIds = new Set();

  for (const txn of transactions) {
    const units = Number(txn.total_units) || 0;
    const ms = new Date(txn.occurred_at).getTime();
    const countable = COUNTABLE_STATUSES.has(String(txn.status || '').toLowerCase());
    if (countable) {
      totalAllShownUnits += units;
    }
    if (!Number.isFinite(ms)) continue;
    const txnIstKey = getIstDateKey(ms);
    if (txnIstKey > todayIstKey) continue;
    if (txnIstKey === todayIstKey) {
      isTodayIds.add(txn.id);
      if (countable) txnDailyUsed += units;
    }
    if (countable && txnIstKey >= weekStartKey && txnIstKey <= todayIstKey) {
      weeklyUsed += units;
      count7d += 1;
      in7DayIds.add(txn.id);
    }
    if (countable && txnIstKey >= monthStartKey && txnIstKey <= todayIstKey) {
      monthlyUsed += units;
      count30d += 1;
    }
  }

  const eventCapActive = Boolean(activeTodayApproved);
  const dailyCap = eventCapActive
    ? Number(activeTodayApproved.approvedDailyCap)
    : Number(standardDailyCap);

  const baseDailyUsed = round1(txnDailyUsed);
  const effectiveDailyUsed =
    eventCapActive && Number.isFinite(Number(dailyUsedUnitsOverride))
      ? round1(Math.max(baseDailyUsed, Number(dailyUsedUnitsOverride)))
      : baseDailyUsed;

  const extraShopkeeperDelta = round1(Math.max(0, effectiveDailyUsed - baseDailyUsed));
  const finalWeeklyUsed = round1(weeklyUsed + extraShopkeeperDelta);
  const finalMonthlyUsed = round1(monthlyUsed + extraShopkeeperDelta);

  const dailyRemaining = round1(Math.max(0, dailyCap - effectiveDailyUsed));
  const weeklyRemaining = round1(Math.max(0, Number(weeklyCap) - finalWeeklyUsed));
  const monthlyRemaining = round1(Math.max(0, Number(monthlyCap) - finalMonthlyUsed));
  const maxBuyableNow = round1(Math.min(dailyRemaining, weeklyRemaining, monthlyRemaining));

  let limitingCap = 'daily';
  if (weeklyRemaining <= dailyRemaining && weeklyRemaining <= monthlyRemaining) {
    limitingCap = 'weekly';
  } else if (monthlyRemaining <= dailyRemaining && monthlyRemaining < weeklyRemaining) {
    limitingCap = 'monthly';
  }

  return {
    eventCapActive,
    standardDailyCap: round1(standardDailyCap),
    dailyCap: round1(dailyCap),
    weeklyCap: round1(weeklyCap),
    monthlyCap: round1(monthlyCap),
    dailyUsed: effectiveDailyUsed,
    weeklyUsed: finalWeeklyUsed,
    monthlyUsed: finalMonthlyUsed,
    dailyRemaining,
    weeklyRemaining,
    monthlyRemaining,
    maxBuyableNow,
    limitingCap,
    count7d,
    count30d,
    totalShownCount: transactions.length,
    totalShownUnits: round1(totalAllShownUnits),
    in7DayIds,
    isTodayIds,
  };
}

function computeMonitoredRules(transactions, standardDailyCap, eventRequests) {
  const countableTxns = transactions.filter((t) =>
    COUNTABLE_STATUSES.has(String(t.status || '').toLowerCase())
  );

  // 1. Shop-Hopping Check: 3+ different shops in 1 IST calendar day
  const shopsByDay = new Map();
  for (const t of countableTxns) {
    const dayKey = getIstDateKey(t.occurred_at);
    if (!shopsByDay.has(dayKey)) shopsByDay.set(dayKey, new Set());
    shopsByDay.get(dayKey).add(t.shop_id ?? t.shop_name);
  }
  let maxShopsInDay = 0;
  for (const shopSet of shopsByDay.values()) {
    if (shopSet.size > maxShopsInDay) maxShopsInDay = shopSet.size;
  }

  // 2. Back-to-Back Purchases: 3+ separate purchases within 60 minutes
  const sortedTimes = countableTxns
    .map((t) => new Date(t.occurred_at).getTime())
    .filter((ms) => Number.isFinite(ms))
    .sort((a, b) => a - b);
  let maxIn60Min = sortedTimes.length ? 1 : 0;
  let left = 0;
  for (let right = 0; right < sortedTimes.length; right += 1) {
    while (sortedTimes[right] - sortedTimes[left] > 60 * 60 * 1000) {
      left += 1;
    }
    const count = right - left + 1;
    if (count > maxIn60Min) maxIn60Min = count;
  }

  // 3. Repeated Daily Cap Check: hitting daily cap 3 days in a row (auto-skip approved Event Vault dates)
  const approvedEventDates = new Map();
  for (const r of eventRequests || []) {
    if (r.status === 'Approved' && r.approvedDate) {
      approvedEventDates.set(r.approvedDate, r.refId);
    }
  }
  const unitsByDay = new Map();
  for (const t of countableTxns) {
    const dayKey = getIstDateKey(t.occurred_at);
    unitsByDay.set(dayKey, (unitsByDay.get(dayKey) || 0) + (Number(t.total_units) || 0));
  }
  const capHitDays = [...unitsByDay.entries()]
    .filter(([dayKey, units]) => !approvedEventDates.has(dayKey) && units >= standardDailyCap - 1e-6)
    .map(([dayKey]) => dayKey)
    .sort();
  let maxConsecutiveCapDays = capHitDays.length ? 1 : 0;
  let currentStreak = capHitDays.length ? 1 : 0;
  for (let i = 1; i < capHitDays.length; i += 1) {
    const prev = new Date(`${capHitDays[i - 1]}T00:00:00Z`).getTime();
    const curr = new Date(`${capHitDays[i]}T00:00:00Z`).getTime();
    if (Math.round((curr - prev) / 86400000) === 1) {
      currentStreak += 1;
      if (currentStreak > maxConsecutiveCapDays) maxConsecutiveCapDays = currentStreak;
    } else {
      currentStreak = 1;
    }
  }

  const sampleApprovedRef = [...approvedEventDates.values()][0] || null;

  return {
    shopHopping: {
      flagged: maxShopsInDay >= 3,
      maxShopsInDay,
    },
    backToBack: {
      flagged: maxIn60Min >= 3,
      maxIn60Min,
    },
    repeatedDailyCap: {
      flagged: maxConsecutiveCapDays >= 3,
      maxConsecutiveCapDays,
      sampleApprovedRef,
    },
  };
}

const NAV_ITEMS_DEF = [
  { id: 'overview', key: 'cit.overview', icon: LayoutDashboard },
  { id: 'history', key: 'cit.history', icon: History },
  { id: 'alerts', key: 'cit.alerts', icon: AlertTriangle },
  { id: 'limits', key: 'cit.limits', icon: SlidersHorizontal },
  { id: 'events', key: 'cit.events', icon: CalendarPlus },
  { id: 'support', key: 'cit.support', icon: HeartHandshake },
  { id: 'notifications', key: 'cit.notifications', icon: Bell },
  { id: 'privacy', key: 'cit.privacy', icon: ShieldCheck },
];

const DISPUTE_REASONS = [
  'Not my purchase',
  'Proxy / unauthorised use of my token',
  "Bill amount, time, or shop details don't match",
  'Repeated face-match failure (not me)',
  'Event pass limit not applied',
  'Other issue',
];

function formatIst(iso) {
  if (!iso) return '';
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

function translateCapName(cap, lang) {
  if (lang !== 'kn') return cap;
  if (cap === 'daily') return 'ದೈನಂದಿನ';
  if (cap === 'weekly') return 'ಸಾಪ್ತಾಹಿಕ';
  if (cap === 'monthly') return 'ಮಾಸಿಕ';
  return cap;
}

function translateAlertType(type, lang) {
  if (lang !== 'kn') return String(type || '').replace(/_/g, ' ');
  const key = String(type || '').toLowerCase();
  const map = {
    proxy_suspected: 'ಪ್ರಾಕ್ಸಿ / ದುರ್ಬಳಕೆ ಶಂಕೆ',
    anomaly: 'ಅಸಹಜ ಖರೀದಿ ಮಾದರಿ',
    early_warning: 'ಮುನ್ನೆಚ್ಚರಿಕೆ ಪ್ರವೃತ್ತಿ',
    offline_sync_overage: 'ಆಫ್‌ಲೈನ್ ಸಿಂಕ್ ಮಿತಿ ಮೀರಿದೆ',
    repeated_face_match_failure: 'ಪದೇ ಪದೇ ಮುಖ-ಹೊಂದಾಣಿಕೆ ವಿಫಲತೆ',
    shop_hopping: 'ಹಲವು ಮಳಿಗೆಗಳಲ್ಲಿ ಖರೀದಿ',
    back_to_back: 'ಸತತ ಖರೀದಿಗಳು',
    repeated_daily_cap: 'ಪದೇ ಪದೇ ದಿನನಿತ್ಯದ ಮಿತಿ ತಲುಪಿದೆ',
    high_velocity: 'ವೇಗದ ಖರೀದಿ ಮಾದರಿ',
    unusual_volume: 'ಅಸಾಮಾನ್ಯ ಖರೀದಿ ಪ್ರಮಾಣ',
    anomaly_review: 'ಪರಿಶೀಲನಾ ಸೂಚನೆ',
    rule_flag: 'ನಿಯಮ-ಆಧಾರಿತ ಸೂಚನೆ',
  };
  return map[key] || String(type || '').replace(/_/g, ' ');
}

export default function CitizenPortal() {
  const { lang, t, tr } = useLanguage();
  const {
    unifiedToken,
    activeDemoDate,
    resetDemoDate,
    eventRequests,
    eventNotifications,
    dailyUsedUnits,
    activeTodayApproved,
    markEventNotificationRead,
    markAllEventNotificationsRead,
  } = useEventRequests();
  const navItems = useMemo(
    () => NAV_ITEMS_DEF.map((item) => ({ id: item.id, label: t(item.key), icon: item.icon })),
    [t]
  );
  const volumeTooltip = lang === 'kn' ? VOLUME_TOOLTIP_KN : VOLUME_TOOLTIP_EN;
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [dashboard, setDashboard] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [supportData, setSupportData] = useState(null);

  const [disputeTxnId, setDisputeTxnId] = useState('');
  const [disputeReasonCategory, setDisputeReasonCategory] = useState(DISPUTE_REASONS[0]);
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeProofFile, setDisputeProofFile] = useState(null);
  const [localAlertDisputes, setLocalAlertDisputes] = useState([]);
  const [selectedTxn, setSelectedTxn] = useState(null);
  const [confirmResetPrivacy, setConfirmResetPrivacy] = useState(false);

  const [limitForm, setLimitForm] = useState({
    daily: '',
    weekly: '',
    monthly: '',
  });
  const [privacyForm, setPrivacyForm] = useState({
    share_anonymised_trends: true,
    support_prompts_enabled: true,
  });
  const [consentHistory, setConsentHistory] = useState(() => {
    const initIso = new Date(`${addDaysToIso(activeDemoDate, -20)}T14:30:00+05:30`).toISOString();
    return [
      {
        ts: initIso,
        eventEn: 'Anonymised area trends sharing: Enabled (initialised for demo)',
        eventKn: 'ಅನಾಮಧೇಯ ಪ್ರದೇಶ ಪ್ರವೃತ್ತಿ ಹಂಚಿಕೆ: ಸಕ್ರಿಯವಾಗಿದೆ (ಪ್ರದರ್ಶನಕ್ಕಾಗಿ ಆರಂಭಿಸಲಾಗಿದೆ)',
      },
      {
        ts: initIso,
        eventEn: 'Optional wellness support suggestions: Enabled (initialised for demo)',
        eventKn: 'ಐಚ್ಛಿಕ ಆರೋಗ್ಯ ಬೆಂಬಲ ಸಲಹೆಗಳು: ಸಕ್ರಿಯವಾಗಿದೆ (ಪ್ರದರ್ಶನಕ್ಕಾಗಿ ಆರಂಭಿಸಲಾಗಿದೆ)',
      },
    ];
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashRes, txnRes, alertRes, disputeRes, noteRes, supRes] = await Promise.all([
        apiRequest('/api/citizen/dashboard'),
        apiRequest('/api/citizen/transactions'),
        apiRequest('/api/citizen/alerts'),
        apiRequest('/api/citizen/disputes'),
        apiRequest('/api/citizen/notifications'),
        apiRequest('/api/citizen/support'),
      ]);
      setDashboard(dashRes);
      setTransactions(txnRes.transactions || []);
      setAlerts(alertRes.alerts || []);
      setDisputes(disputeRes.disputes || []);
      setNotifications(noteRes.notifications || []);
      setSupportData(supRes);

      const eff = dashRes.usage.effective_limits;
      setLimitForm({
        daily: String(unitsToMl(eff.daily_limit_units)),
        weekly: String(unitsToMl(eff.weekly_limit_units)),
        monthly: String(unitsToMl(eff.monthly_limit_units)),
      });
      setPrivacyForm({
        share_anonymised_trends: dashRes.profile.share_anonymised_trends,
        support_prompts_enabled: dashRes.profile.support_prompts_enabled,
      });
    } catch (err) {
      setError(err.message || 'Could not load citizen portal data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const weeklyCooldown = dashboard?.weekly_limit_cooldown || null;
  const currentWeeklyLimitMl =
    dashboard?.usage?.effective_limits?.weekly_limit_units != null
      ? unitsToMl(dashboard.usage.effective_limits.weekly_limit_units)
      : null;
  const parsedWeeklyInputMl = limitForm.weekly === '' ? NaN : Number(limitForm.weekly);
  const isWeeklyIncrease =
    currentWeeklyLimitMl !== null &&
    Number.isFinite(parsedWeeklyInputMl) &&
    parsedWeeklyInputMl - currentWeeklyLimitMl > 0;
  const isWeeklyDecrease =
    currentWeeklyLimitMl !== null &&
    Number.isFinite(parsedWeeklyInputMl) &&
    parsedWeeklyInputMl - currentWeeklyLimitMl < 0;
  const nextWeeklyIncreaseLabel = weeklyCooldown?.next_increase_allowed_at
    ? new Date(weeklyCooldown.next_increase_allowed_at).toLocaleString()
    : null;
  const isWeeklyIncreaseBlocked = Boolean(weeklyCooldown?.is_cooldown_active && isWeeklyIncrease);

  const handleSaveLimits = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (isWeeklyIncreaseBlocked) {
      setError(
        lang === 'kn'
          ? `ಸಾಪ್ತಾಹಿಕ ಮಿತಿ ಹೆಚ್ಚಳಕ್ಕೆ 7-ದಿನದ ವಿರಾಮ ಅವಧಿಯಿದೆ. ನಿಮ್ಮ ಮುಂದಿನ ಹೆಚ್ಚಳಕ್ಕೆ ${nextWeeklyIncreaseLabel} ರಂದು ಅನುಮತಿ ಸಿಗುತ್ತದೆ. ನಿಮ್ಮ ಸಾಪ್ತಾಹಿಕ ಮಿತಿಯನ್ನು ಈಗಲೇ ಕಡಿಮೆ ಮಾಡಬಹುದು.`
          : `Weekly limit increases have a 7-day cooldown. Your next increase will be permitted on ${nextWeeklyIncreaseLabel}. You can still decrease your weekly limit immediately.`
      );
      return;
    }
    try {
      const res = await apiRequest('/api/citizen/limits', {
        method: 'PUT',
        body: JSON.stringify({
          voluntary_daily_limit_units: mlToUnits(Number(limitForm.daily)),
          voluntary_weekly_limit_units: mlToUnits(Number(limitForm.weekly)),
          voluntary_monthly_limit_units: mlToUnits(Number(limitForm.monthly)),
        }),
      });
      if (isWeeklyIncrease && res?.weekly_limit_cooldown?.next_increase_allowed_at) {
        const allowedAt = new Date(res.weekly_limit_cooldown.next_increase_allowed_at).toLocaleString();
        setSuccess(
          lang === 'kn'
            ? `ಸ್ವಯಂಪ್ರೇರಿತ ಸಾಪ್ತಾಹಿಕ ಮಿತಿಯನ್ನು ಹೆಚ್ಚಿಸಲಾಗಿದೆ. ನಿಮ್ಮ ಮುಂದಿನ ಹೆಚ್ಚಳಕ್ಕೆ ${allowedAt} ರಂದು ಅನುಮತಿ ಸಿಗುತ್ತದೆ.`
            : `Voluntary weekly limit increased. Your next increase will be permitted on ${allowedAt}.`
        );
      } else if (isWeeklyDecrease) {
        setSuccess(
          tr(
            'Voluntary weekly limit decreased immediately. No cooldown was applied or reset.',
            'ಸ್ವಯಂಪ್ರೇರಿತ ಸಾಪ್ತಾಹಿಕ ಮಿತಿಯನ್ನು ತಕ್ಷಣವೇ ಕಡಿಮೆ ಮಾಡಲಾಗಿದೆ. ಯಾವುದೇ ವಿರಾಮ ಅವಧಿ ಅನ್ವಯಿಸಿಲ್ಲ.'
          )
        );
      } else {
        setSuccess(tr('Voluntary personal limits updated.', 'ಸ್ವಯಂಪ್ರೇರಿತ ವೈಯಕ್ತಿಕ ಮಿತಿಗಳನ್ನು ನವೀಕರಿಸಲಾಗಿದೆ.'));
      }
      loadAll();
    } catch (err) {
      if (err.data?.weekly_limit_cooldown) {
        setDashboard((prev) =>
          prev ? { ...prev, weekly_limit_cooldown: err.data.weekly_limit_cooldown } : prev
        );
      }
      setError(err.message);
    }
  };

  const handleCreateDispute = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (disputeTxnId === 'alert:face-match') {
      setLocalAlertDisputes((prev) => [
        {
          id: `ALT-${prev.length + 1}`,
          dispute_code: `DSP-ALT-${101 + prev.length}`,
          status: 'open',
          reason_category: disputeReasonCategory,
          reason: disputeReason.trim(),
          proof_filename: disputeProofFile?.name || null,
          resolution_note: '',
          isAlertDispute: true,
        },
        ...prev,
      ]);
      setDisputeReason('');
      setDisputeTxnId('');
      setDisputeProofFile(null);
      setSuccess(
        tr(
          'Alert dispute submitted for human review (0 ml charged).',
          'ಎಚ್ಚರಿಕೆ ಆಕ್ಷೇಪಣೆಯನ್ನು ಮಾನವ ಪರಿಶೀಲನೆಗೆ ಸಲ್ಲಿಸಲಾಗಿದೆ (0 ml ಲೆಕ್ಕಹಾಕಲಾಗಿದೆ).'
        )
      );
      return;
    }
    try {
      const optionalTxn = ['Event pass limit not applied', 'Other issue'].includes(disputeReasonCategory);
      const res = await apiRequest('/api/citizen/disputes', {
        method: 'POST',
        body: JSON.stringify({
          transaction_id: disputeTxnId ? Number(disputeTxnId) : optionalTxn ? null : '',
          reason_category: disputeReasonCategory,
          reason: disputeReason,
          proof_filename: disputeProofFile?.name || null,
        }),
      });
      setDisputeReason('');
      setDisputeTxnId('');
      setDisputeProofFile(null);
      setSuccess(
        lang === 'kn'
          ? `ಆಕ್ಷೇಪಣೆ ${res.dispute_code || ''} ಅನ್ನು ಮಾನವ ಪರಿಶೀಲನೆಗೆ ಸಲ್ಲಿಸಲಾಗಿದೆ.`
          : `Dispute ${res.dispute_code || ''} submitted for human review.`
      );
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDemoFillDispute = () => {
    const flagged = transactions.find((tx) => tx.status === 'flagged') || transactions[0];
    setDisputeReasonCategory("Bill amount, time, or shop details don't match");
    setDisputeTxnId(flagged ? String(flagged.id) : '');
    setDisputeReason(
      lang === 'kn'
        ? `ನನ್ನ ಭೇಟಿಯ ರಸೀದಿಯಲ್ಲಿ ಬೇರೆ ಖರೀದಿ ಸಮಯ ಮತ್ತು ಮಳಿಗೆ ಇದೆ. ${flagged?.reference_code || 'ಈ ದಾಖಲೆ'} ಮೇಲೆ ಮಾನವ ಪರಿಶೀಲನೆ ಕೋರುತ್ತಿದ್ದೇನೆ.`
        : `Receipt from my visit shows a different purchase time and shop. Requesting human review on ${flagged?.reference_code || 'this entry'}.`
    );
    setDisputeProofFile({ name: 'demo-shop-receipt.jpg', isDemo: true });
    setError('');
  };

  const handleDisputeFaceMatchAlert = () => {
    setError('');
    setSuccess('');
    setDisputeReasonCategory('Repeated face-match failure (not me)');
    setDisputeTxnId('alert:face-match');
    setDisputeReason(
      lang === 'kn'
        ? `${unifiedToken} ಟೋಕನ್ ಮೇಲೆ ನಡೆದ ಈ 3 ವಿಫಲ ಮುಖ-ಹೊಂದಾಣಿಕೆ ಪ್ರಯತ್ನಗಳನ್ನು ನಾನು ಮಾಡಿಲ್ಲ (0 ml ಲೆಕ್ಕಹಾಕಲಾಗಿದೆ). ದಯವಿಟ್ಟು ಪರಿಶೀಲಿಸಿ.`
        : `I did not attempt these 3 failed live face-match checks on token ${unifiedToken} (0 ml charged). Please review.`
    );
    const el = document.getElementById('dispute-form-card');
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleSavePrivacy = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiRequest('/api/citizen/privacy', {
        method: 'PUT',
        body: JSON.stringify(privacyForm),
      });
      setConsentHistory((prev) => [
        {
          ts: new Date().toISOString(),
          eventEn: `Preferences saved · Anonymised trends: ${
            privacyForm.share_anonymised_trends ? 'Enabled' : 'Disabled'
          }, Wellness suggestions: ${
            privacyForm.support_prompts_enabled ? 'Enabled' : 'Disabled'
          }`,
          eventKn: `ಆದ್ಯತೆಗಳನ್ನು ಉಳಿಸಲಾಗಿದೆ · ಅನಾಮಧೇಯ ಪ್ರವೃತ್ತಿಗಳು: ${
            privacyForm.share_anonymised_trends ? 'ಸಕ್ರಿಯ' : 'ನಿಷ್ಕ್ರಿಯ'
          }, ಆರೋಗ್ಯ ಸಲಹೆಗಳು: ${
            privacyForm.support_prompts_enabled ? 'ಸಕ್ರಿಯ' : 'ನಿಷ್ಕ್ರಿಯ'
          }`,
        },
        ...prev,
      ]);
      setSuccess(tr('Privacy and support preferences saved.', 'ಗೌಪ್ಯತೆ ಮತ್ತು ಬೆಂಬಲ ಆದ್ಯತೆಗಳನ್ನು ಉಳಿಸಲಾಗಿದೆ.'));
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDownloadMyData = () => {
    const exportPayload = {
      exported_at: new Date().toISOString(),
      anonymous_token: unifiedToken,
      profile: dashboard?.profile || null,
      allowance_summary: {
        daily_remaining: effectiveDailyRemainingToday,
        weekly_remaining: weeklyRemainingVal,
        monthly_remaining: monthlyRemainingVal,
      },
      transactions_30d: transactions,
      disputes: mergedDisputes,
      event_requests: eventRequests.map((r) => ({
        refId: r.refId,
        eventType: r.eventType,
        eventDate: r.eventDate,
        status: r.status,
        requestedUnits: r.requestedUnits,
        approvedDailyCap: r.approvedDailyCap,
      })),
      note: 'Simulated local demo data export. Zero real identity documents stored.',
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `civitrack-my-data-${unifiedToken}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setSuccess(
      tr(
        'Downloaded your simulated demo data export (JSON).',
        'ನಿಮ್ಮ ಪ್ರದರ್ಶನ ಡೇಟಾ ರಫ್ತು (JSON) ಡೌನ್‌ಲೋಡ್ ಆಗಿದೆ.'
      )
    );
  };

  const handleResetDemoData = () => {
    setLocalAlertDisputes([]);
    setConfirmResetPrivacy(false);
    setPrivacyForm({ share_anonymised_trends: true, support_prompts_enabled: true });
    resetDemoDate();
    setConsentHistory((prev) => [
      {
        ts: new Date().toISOString(),
        eventEn: 'Local demo preferences and active demo date reset to today (IST)',
        eventKn: 'ಸ್ಥಳೀಯ ಪ್ರದರ್ಶನ ಆದ್ಯತೆಗಳು ಮತ್ತು ಸಕ್ರಿಯ ಪ್ರದರ್ಶನ ದಿನಾಂಕವನ್ನು ಇಂದಿನ ದಿನಾಂಕಕ್ಕೆ (IST) ಮರುಹೊಂದಿಸಲಾಗಿದೆ',
      },
      ...prev,
    ]);
    setSuccess(
      tr(
        'Local demo alert disputes, privacy preferences, and active demo date reset to today (IST).',
        'ಸ್ಥಳೀಯ ಪ್ರದರ್ಶನ ಎಚ್ಚರಿಕೆ ಆಕ್ಷೇಪಣೆಗಳು, ಗೌಪ್ಯತಾ ಆದ್ಯತೆಗಳು ಮತ್ತು ಸಕ್ರಿಯ ದಿನಾಂಕವನ್ನು ಇಂದಿನ ದಿನಾಂಕಕ್ಕೆ (IST) ಮರುಹೊಂದಿಸಲಾಗಿದೆ.'
      )
    );
  };

  const handleMarkRead = async (note) => {
    if (note.is_event_notification) {
      markEventNotificationRead(note.id);
      return;
    }
    try {
      await apiRequest(`/api/citizen/notifications/${note.id}/read`, { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => (n.id === note.id ? { ...n, is_read: true } : n)));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleMarkAllRead = async () => {
    markAllEventNotificationsRead();
    const unreadServer = notifications.filter((n) => !n.is_read);
    try {
      await Promise.all(
        unreadServer.map((n) =>
          apiRequest(`/api/citizen/notifications/${n.id}/read`, { method: 'PATCH' })
        )
      );
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setSuccess(tr('All notifications marked as read.', 'ಎಲ್ಲಾ ಸೂಚನೆಗಳನ್ನು ಓದಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ.'));
    } catch (err) {
      setError(err.message);
    }
  };

  const mergedNotifications = [...eventNotifications, ...notifications];

  const handleTabChange = (nextTab) => {
    setTab(nextTab);
    setError('');
    setSuccess('');
  };

  const shopkeeperSwitcher = (
    <div className="mt-2.5 space-y-1.5">
      <p className="text-center text-[10px] leading-snug text-charcoal-500 dark:text-sage-300/75">
        {tr(
          'Demo login alias — never shared with shops',
          'ಪ್ರದರ್ಶನ ಲಾಗಿನ್ ಉಪನಾಮ — ಮಳಿಗೆಗಳೊಂದಿಗೆ ಎಂದಿಗೂ ಹಂಚಿಕೊಳ್ಳುವುದಿಲ್ಲ'
        )}
      </p>
      <Link
        to="/login"
        className="inline-flex w-full items-center justify-center gap-1.5 whitespace-normal break-words rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3 py-1.5 text-center text-[11px] font-semibold leading-snug text-charcoal-600 transition hover:bg-[#F3F2EC] hover:text-[#0B3423] dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-300 dark:hover:bg-charcoal-700"
      >
        <ArrowLeftRight className="h-3 w-3 shrink-0" />
        {t('nav.switchShopkeeper')}
      </Link>
    </div>
  );

  const allowanceMath = useMemo(
    () =>
      computeAllowanceMath({
        transactions,
        standardDailyCap: Number(dashboard?.usage?.effective_limits?.daily_limit_units ?? 6.0),
        weeklyCap: Number(dashboard?.usage?.effective_limits?.weekly_limit_units ?? 18.0),
        monthlyCap: Number(dashboard?.usage?.effective_limits?.monthly_limit_units ?? 60.0),
        activeTodayApproved,
        dailyUsedUnitsOverride: dailyUsedUnits,
        activeDemoDate,
      }),
    [transactions, dashboard, activeTodayApproved, dailyUsedUnits, activeDemoDate]
  );

  const {
    eventCapActive,
    standardDailyCap,
    dailyCap: effectiveDailyCapToday,
    dailyUsed: effectiveDailyUsedToday,
    weeklyUsed: weeklyUsedVal,
    monthlyUsed: monthlyUsedVal,
    dailyRemaining: effectiveDailyRemainingToday,
    weeklyRemaining: weeklyRemainingVal,
    monthlyRemaining: monthlyRemainingVal,
    maxBuyableNow,
    limitingCap,
  } = allowanceMath;

  const limitedByWeekly =
    eventCapActive && effectiveDailyRemainingToday > weeklyRemainingVal && limitingCap === 'weekly';
  const limitedByMonthly =
    eventCapActive && effectiveDailyRemainingToday > monthlyRemainingVal && limitingCap === 'monthly';

  const monitoredRules = useMemo(
    () => computeMonitoredRules(transactions, standardDailyCap, eventRequests),
    [transactions, standardDailyCap, eventRequests]
  );

  const mergedDisputes = [...localAlertDisputes, ...disputes];

  const approvedVaultCount = eventRequests.filter((r) => r.status === 'Approved').length;
  const pendingVaultCount = eventRequests.filter((r) => r.status === 'Pending Review').length;
  const otherEventRequests = eventRequests.filter(
    (r) => !activeTodayApproved || r.refId !== activeTodayApproved.refId
  );

  const usedLabel = tr('Used', 'ಬಳಸಿದ್ದು');
  const remainingLabel = tr('Remaining', 'ಉಳಿದಿರುವುದು');

  const allowanceChart = dashboard
    ? [
        {
          period: tr('Daily', 'ದೈನಂದಿನ'),
          [usedLabel]: unitsToMl(effectiveDailyUsedToday),
          [remainingLabel]: unitsToMl(effectiveDailyRemainingToday),
        },
        {
          period: tr('Weekly', 'ಸಾಪ್ತಾಹಿಕ'),
          [usedLabel]: unitsToMl(weeklyUsedVal),
          [remainingLabel]: unitsToMl(weeklyRemainingVal),
        },
        {
          period: tr('Monthly', 'ಮಾಸಿಕ'),
          [usedLabel]: unitsToMl(monthlyUsedVal),
          [remainingLabel]: unitsToMl(monthlyRemainingVal),
        },
      ]
    : [];

  const maxBuyableMl = unitsToMl(maxBuyableNow);
  const fitLineText = getFitLine(maxBuyableMl, lang);

  return (
    <PortalShell
      title={t('portal.citizen')}
      operatorName={tr('Aarav Rao (Demo Citizen)', 'ಆರವ್ ರಾವ್ (ಪ್ರದರ್ಶನ ನಾಗರಿಕ)')}
      subtitle={
        dashboard
          ? `${unifiedToken} · ${translateZone(dashboard.profile.zone, lang)}`
          : `${unifiedToken} · ${tr(
              'Your personal allowance, 30-day history & voluntary support',
              'ನಿಮ್ಮ ವೈಯಕ್ತಿಕ ಮಿತಿ, 30-ದಿನದ ಇತಿಹಾಸ ಮತ್ತು ಸ್ವಯಂಪ್ರೇರಿತ ಬೆಂಬಲ'
            )}`
      }
      navItems={navItems}
      activeTab={tab}
      onTabChange={handleTabChange}
      footerExtra={shopkeeperSwitcher}
    >
      <div className="space-y-5">
        <DemoDateControl compact />
        <ErrorBanner message={error ? translateBackendMessage(error, lang) : ''} onRetry={loadAll} />
        <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

        {loading ? (
          <LoadingState />
        ) : !dashboard ? (
          <EmptyState
            title={tr('Dashboard unavailable', 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ಲಭ್ಯವಿಲ್ಲ')}
            description={tr(
              'Please verify the backend server is running.',
              'ದಯವಿಟ್ಟು ಬ್ಯಾಕೆಂಡ್ ಸರ್ವರ್ ಚಾಲನೆಯಲ್ಲಿದೆಯೇ ಎಂದು ಪರಿಶೀಲಿಸಿ.'
            )}
          />
        ) : (
          <>
            {tab === 'overview' && (
              <div className="space-y-6">
                <div className="space-y-3">
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <StatCard
                      accent
                      label={t('cit.dailyRemaining')}
                      value={formatMl(effectiveDailyRemainingToday)}
                      helper={
                        eventCapActive ? (
                          <span className="break-words">
                            {activeTodayApproved.refId} · {formatMl(effectiveDailyCapToday)}{' '}
                            {tr('Event Cap', 'ಕಾರ್ಯಕ್ರಮ ಮಿತಿ')}
                          </span>
                        ) : lang === 'kn' ? (
                          `${formatMl(dashboard.usage.effective_limits.daily_limit_units)} ಮಿತಿಯಲ್ಲಿ`
                        ) : (
                          `of ${formatMl(dashboard.usage.effective_limits.daily_limit_units)} cap`
                        )
                      }
                      icon={ShieldCheck}
                    />
                    <StatCard
                      label={t('cit.weeklyRemaining')}
                      value={formatMl(weeklyRemainingVal)}
                      helper={
                        lang === 'kn'
                          ? `${formatMl(allowanceMath.weeklyCap)} ಮಿತಿಯಲ್ಲಿ`
                          : `of ${formatMl(allowanceMath.weeklyCap)} cap`
                      }
                    />
                    <StatCard
                      label={t('cit.monthlyRemaining')}
                      value={formatMl(monthlyRemainingVal)}
                      helper={
                        lang === 'kn'
                          ? `${formatMl(allowanceMath.monthlyCap)} ಮಿತಿಯಲ್ಲಿ`
                          : `of ${formatMl(allowanceMath.monthlyCap)} cap`
                      }
                    />
                    <StatCard
                      label={t('cit.purchases30d')}
                      value={
                        lang === 'kn'
                          ? `${dashboard.counts.transactions_30d} ವಹಿವಾಟುಗಳು`
                          : `${dashboard.counts.transactions_30d} ${dashboard.counts.transactions_30d === 1 ? 'transaction' : 'transactions'}`
                      }
                      helper={
                        lang === 'kn'
                          ? `${dashboard.counts.open_disputes} ತೆರೆದ ಆಕ್ಷೇಪಣೆ(ಗಳು)`
                          : `${dashboard.counts.open_disputes} open dispute(s)`
                      }
                      icon={History}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE5DF] bg-[#F4F8F5] px-4 py-2.5 text-xs dark:border-charcoal-700 dark:bg-charcoal-900">
                    <span className="font-semibold text-[#0B3423] dark:text-emerald-200">
                      {fitLineText}
                    </span>
                    <span className="text-[11px] text-charcoal-600 dark:text-sage-300">
                      {volumeTooltip}
                    </span>
                  </div>
                </div>

                {/* Event Vault · 1-Day Approved Limits */}
                <div className="civic-card space-y-4 border-[#E5E3DA] bg-white p-5 sm:p-6 dark:border-charcoal-700 dark:bg-charcoal-800">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="flex items-center gap-2 text-base font-bold text-[#0B3423] dark:text-cream-50">
                        <CalendarCheck2 className="h-4.5 w-4.5 shrink-0 text-[#0B3423] dark:text-marigold-300" />
                        {t('cit.eventVaultTitle')}
                      </h2>
                      <span className="inline-flex items-center whitespace-normal break-words rounded-full border border-[#E5E3DA] bg-[#FAF9F5] px-2.5 py-0.5 text-[11px] font-semibold leading-snug text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-sage-200">
                        {lang === 'kn'
                          ? `${approvedVaultCount} ಅನುಮೋದಿತ · ${pendingVaultCount} ಬಾಕಿ`
                          : `${approvedVaultCount} Approved · ${pendingVaultCount} Pending`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('events')}
                      className="inline-flex items-center gap-1.5 whitespace-normal break-words rounded-full border border-[#0B3423]/25 bg-white px-3.5 py-1.5 text-xs font-semibold leading-snug text-[#0B3423] transition hover:bg-[#F1F5F2] dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-cream-100 dark:hover:bg-charcoal-700"
                    >
                      {t('cit.openEvents')}
                    </button>
                  </div>

                  {activeTodayApproved ? (
                    <div className="rounded-2xl border border-emerald-200 bg-[#F6FAF7] p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-extrabold text-[#0B3423] dark:text-cream-50">
                            {activeTodayApproved.refId}
                          </span>
                          <span className="inline-flex items-center gap-1 whitespace-normal break-words rounded-full bg-[#0B3423] px-2.5 py-0.5 text-[11px] font-bold leading-snug text-white">
                            <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-300" />
                            {lang === 'kn'
                              ? `ಸಕ್ರಿಯ · ${formatDisplayDate(activeTodayApproved.approvedDate)} ಮಾತ್ರ`
                              : `Active · ${formatDisplayDate(activeTodayApproved.approvedDate)} Only`}
                          </span>
                        </div>
                        <span className="text-[11px] font-medium text-charcoal-600 dark:text-sage-300">
                          {tr(
                            'Replaces normal cap today (does not add on top)',
                            'ಇಂದು ಸಾಮಾನ್ಯ ಮಿತಿಯನ್ನು ಬದಲಿಸುತ್ತದೆ (ಮೇಲೆ ಸೇರಿಸುವುದಿಲ್ಲ)'
                          )}
                        </span>
                      </div>

                      <div className="mt-3 grid gap-3 sm:grid-cols-3">
                        <div className="rounded-xl border border-[#E5E3DA] bg-white px-3.5 py-2.5 dark:border-charcoal-700 dark:bg-charcoal-900">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-500 dark:text-sage-300">
                            {tr('Standard Daily Cap', 'ಸಾಮಾನ್ಯ ದಿನನಿತ್ಯದ ಮಿತಿ')}
                          </div>
                          <div className="mt-0.5 text-lg font-extrabold tabular-nums text-charcoal-700 dark:text-sage-200">
                            {formatMl(standardDailyCap)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-[#0B3423]/20 bg-white px-3.5 py-2.5 dark:border-emerald-900/60 dark:bg-charcoal-900">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#0B3423] dark:text-emerald-300">
                            {tr('Reviewer Accepted Cap', 'ಪರಿಶೀಲಕರು ಅನುಮೋದಿಸಿದ ಮಿತಿ')}
                          </div>
                          <div className="mt-0.5 text-lg font-extrabold tabular-nums text-[#0B3423] dark:text-cream-50">
                            {formatMl(effectiveDailyCapToday)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 dark:border-emerald-900/60 dark:bg-charcoal-900">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                            {tr('Remaining Today', 'ಇಂದು ಉಳಿದಿರುವುದು')}
                          </div>
                          <div className="mt-0.5 text-lg font-extrabold tabular-nums text-emerald-800 dark:text-emerald-200">
                            {formatMl(effectiveDailyRemainingToday)} {tr('left', 'ಉಳಿದಿದೆ')}
                          </div>
                        </div>
                      </div>

                      {limitedByWeekly && (
                        <div className="mt-2.5 rounded-xl border border-amber-300/70 bg-amber-50/90 px-3 py-2 text-[11px] font-medium tabular-nums text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-200">
                          {lang === 'kn' ? (
                            <>
                              ಕಾರ್ಯಕ್ರಮ ಮಿತಿ <strong>{formatMl(effectiveDailyRemainingToday)}</strong> ದಿನನಿತ್ಯ ನೀಡುತ್ತದೆ · ಈಗ ಖರೀದಿಸಬಹುದಾದ ಗರಿಷ್ಠ ಪ್ರಮಾಣ: <strong>{formatMl(maxBuyableNow)}</strong> (ಸಾಪ್ತಾಹಿಕ ಮಿತಿಯಿಂದ ಸೀಮಿತವಾಗಿದೆ).
                            </>
                          ) : (
                            <>
                              Event cap gives <strong>{formatMl(effectiveDailyRemainingToday)}</strong> daily · Actual max buyable now: <strong>{formatMl(maxBuyableNow)}</strong> (limited by weekly cap).
                            </>
                          )}
                        </div>
                      )}
                      {limitedByMonthly && (
                        <div className="mt-2.5 rounded-xl border border-amber-300/70 bg-amber-50/90 px-3 py-2 text-[11px] font-medium tabular-nums text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-200">
                          {lang === 'kn' ? (
                            <>
                              ಕಾರ್ಯಕ್ರಮ ಮಿತಿ <strong>{formatMl(effectiveDailyRemainingToday)}</strong> ದಿನನಿತ್ಯ ನೀಡುತ್ತದೆ · ಈಗ ಖರೀದಿಸಬಹುದಾದ ಗರಿಷ್ಠ ಪ್ರಮಾಣ: <strong>{formatMl(maxBuyableNow)}</strong> (ಮಾಸಿಕ ಮಿತಿಯಿಂದ ಸೀಮಿತವಾಗಿದೆ).
                            </>
                          ) : (
                            <>
                              Event cap gives <strong>{formatMl(effectiveDailyRemainingToday)}</strong> daily · Actual max buyable now: <strong>{formatMl(maxBuyableNow)}</strong> (limited by monthly cap).
                            </>
                          )}
                        </div>
                      )}

                      <p className="mt-2 text-[11px] font-semibold text-[#0B3423] dark:text-emerald-300">
                        {fitLineText}
                      </p>

                      <p className="mt-1.5 text-[11px] font-medium text-charcoal-600 dark:text-sage-300">
                        {tr(
                          'Permanent daily/weekly/monthly caps stay unchanged · Resets tomorrow.',
                          'ಶಾಶ್ವತ ದೈನಂದಿನ/ಸಾಪ್ತಾಹಿಕ/ಮಾಸಿಕ ಮಿತಿಗಳು ಬದಲಾಗುವುದಿಲ್ಲ · ನಾಳೆ ಮರುಹೊಂದಿಕೆಯಾಗುತ್ತದೆ.'
                        )}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-4 py-3 text-xs text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900/60 dark:text-sage-300">
                      {lang === 'kn'
                        ? `ಇಂದಿಗೆ ಯಾವುದೇ ಸಕ್ರಿಯ 1-ದಿನದ ಕಾರ್ಯಕ್ರಮ ಮಿತಿ ಇಲ್ಲ. ಸಾಮಾನ್ಯ ದಿನನಿತ್ಯದ ಮಿತಿ (${formatMl(standardDailyCap)}) ಅನ್ವಯಿಸುತ್ತದೆ.`
                        : `No active 1-day event cap for today. Standard daily cap (${formatMl(standardDailyCap)}) applies.`}
                    </div>
                  )}

                  {otherEventRequests.length > 0 && (
                    <div className="divide-y divide-[#ECEAE2] rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] dark:divide-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-900/50">
                      {otherEventRequests.map((req) => {
                        const vaultState =
                          req.status === 'Approved'
                            ? getApprovedVaultStatus(req.approvedDate, activeDemoDate)
                            : null;
                        const labelText =
                          req.status === 'Approved'
                            ? vaultState === 'expired'
                              ? tr('Expired', 'ಅವಧಿ ಮುಗಿದಿದೆ')
                              : vaultState === 'upcoming'
                                ? tr('Upcoming', 'ಮುಂಬರುವ')
                                : tr('Active Today', 'ಇಂದು ಸಕ್ರಿಯ')
                            : translateStatus(req.status, lang);
                        const badgeCls =
                          req.status === 'Approved' && vaultState === 'upcoming'
                            ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                            : req.status === 'Approved' && vaultState === 'expired'
                              ? 'border-[#D6D3C8] bg-[#EFEEE7] text-charcoal-600 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-300'
                              : req.status === 'Pending Review'
                                ? 'border-[#D6D3C8] bg-white text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200'
                                : req.status === 'More Proof Requested'
                                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                                  : 'border-red-200 bg-red-50 text-red-800';
                        return (
                          <div
                            key={req.refId}
                            className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-charcoal-700 dark:text-sage-200">
                              <span className="font-mono font-bold text-[#0B3423] dark:text-cream-50">
                                {req.refId}
                              </span>
                              <span className="text-charcoal-400">·</span>
                              <span>{formatDisplayDate(req.eventDate)}</span>
                              <span className="text-charcoal-400">·</span>
                              <span className="tabular-nums">
                                {req.status === 'Approved' && req.approvedDailyCap
                                  ? `${tr('Accepted', 'ಅನುಮೋದಿತ')} ${formatMl(req.approvedDailyCap)}`
                                  : `${tr('Requested', 'ಕೋರಿದ್ದು')} ${formatMl(req.requestedUnits)}`}
                              </span>
                            </div>
                            <span
                              className={`inline-flex items-center gap-1 whitespace-normal break-words rounded-full border px-2 py-0.5 text-[10px] font-bold leading-snug ${badgeCls}`}
                            >
                              {req.status === 'Pending Review' && <Clock className="h-2.5 w-2.5 shrink-0" />}
                              {labelText}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="grid gap-6 lg:grid-cols-12">
                  <div className="civic-card p-6 lg:col-span-7">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-bold text-forest-900 dark:text-cream-50">
                          {t('cit.remainingVsUsage')}
                        </h2>
                        <p className="text-xs text-charcoal-600 dark:text-sage-300">
                          {lang === 'kn'
                            ? `ಪ್ರದರ್ಶನ ನೀತಿ v${dashboard.common_policy.version} (ml · ಸ್ಪಿರಿಟ್ 42.8% ಸಮಾನ)`
                            : `Demo policy v${dashboard.common_policy.version} (ml · spirits 42.8% eq.)`}
                        </p>
                      </div>
                      {dashboard.usage.effective_limits.has_voluntary_override && (
                        <span className="civic-pill whitespace-normal break-words text-[11px] leading-snug">
                          {(() => {
                            const eff = dashboard.usage.effective_limits;
                            const pol = dashboard.common_policy;
                            const active = [];
                            if (eff.daily_limit_units < pol.daily_limit_units) active.push(tr('Daily', 'ದೈನಂದಿನ'));
                            if (eff.weekly_limit_units < pol.weekly_limit_units) active.push(tr('Weekly', 'ಸಾಪ್ತಾಹಿಕ'));
                            if (eff.monthly_limit_units < pol.monthly_limit_units) active.push(tr('Monthly', 'ಮಾಸಿಕ'));
                            return active.length
                              ? `${tr('Voluntary Cap:', 'ಸ್ವಯಂಪ್ರೇರಿತ ಮಿತಿ:')} ${active.join('/')}`
                              : tr('Voluntary Cap Active', 'ಸ್ವಯಂಪ್ರೇರಿತ ಮಿತಿ ಸಕ್ರಿಯ');
                          })()}
                        </span>
                      )}
                    </div>
                    <div className="h-[260px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={allowanceChart}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#C7D6CA" opacity={0.45} />
                          <XAxis dataKey="period" tick={{ fontSize: 12 }} />
                          <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `${v} ml`} width={64} />
                          <Tooltip formatter={(value) => [`${value} ml`, '']} />
                          <Legend verticalAlign="top" height={26} />
                          <Bar dataKey={usedLabel} stackId="a" fill="#D99326" radius={[0, 0, 6, 6]} />
                          <Bar dataKey={remainingLabel} stackId="a" fill="#2D6A4F" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="civic-card p-6 lg:col-span-5">
                    <h2 className="text-base font-bold text-forest-900 dark:text-cream-50">
                      {t('cit.policyTransparency')}
                    </h2>
                    <p className="mt-2 text-xs leading-relaxed text-charcoal-600 dark:text-sage-200/85">
                      {translateBackendMessage(dashboard.common_policy.disclaimer, lang)}
                    </p>
                    <div className="mt-5 grid grid-cols-3 gap-2.5 text-center tabular-nums">
                      <div className="rounded-xl bg-sage-50 p-3 dark:bg-charcoal-900">
                        <div className="text-[10px] font-semibold uppercase text-charcoal-600 dark:text-sage-300">
                          {tr('Daily', 'ದೈನಂದಿನ')}
                        </div>
                        <div className="mt-1 text-base font-extrabold text-forest-900 dark:text-cream-50">
                          {formatMl(dashboard.common_policy.daily_limit_units)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-sage-50 p-3 dark:bg-charcoal-900">
                        <div className="text-[10px] font-semibold uppercase text-charcoal-600 dark:text-sage-300">
                          {tr('Weekly', 'ಸಾಪ್ತಾಹಿಕ')}
                        </div>
                        <div className="mt-1 text-base font-extrabold text-forest-900 dark:text-cream-50">
                          {formatMl(dashboard.common_policy.weekly_limit_units)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-sage-50 p-3 dark:bg-charcoal-900">
                        <div className="text-[10px] font-semibold uppercase text-charcoal-600 dark:text-sage-300">
                          {tr('Monthly', 'ಮಾಸಿಕ')}
                        </div>
                        <div className="mt-1 text-base font-extrabold text-forest-900 dark:text-cream-50">
                          {formatMl(dashboard.common_policy.monthly_limit_units)}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 space-y-1 rounded-xl border border-sage-200 bg-cream-50 px-3 py-2 text-xs tabular-nums text-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-200">
                      <div>
                        {tr('Available to purchase now:', 'ಈಗ ಖರೀದಿಸಲು ಲಭ್ಯವಿದೆ:')}{' '}
                        <strong className="text-forest-900 dark:text-cream-50">
                          {formatMl(maxBuyableNow)}
                        </strong>{' '}
                        {limitedByWeekly
                          ? tr('(limited by weekly cap)', '(ಸಾಪ್ತಾಹಿಕ ಮಿತಿಯಿಂದ ಸೀಮಿತವಾಗಿದೆ)')
                          : limitedByMonthly
                            ? tr('(limited by monthly cap)', '(ಮಾಸಿಕ ಮಿತಿಯಿಂದ ಸೀಮಿತವಾಗಿದೆ)')
                            : eventCapActive
                              ? `(${tr('1-day event cap:', '1-ದಿನದ ಕಾರ್ಯಕ್ರಮ ಮಿತಿ:')} ${activeTodayApproved.refId})`
                              : tr('(lowest remaining allowance)', '(ಕನಿಷ್ಠ ಉಳಿದ ಮಿತಿ)')}
                      </div>
                      <div className="text-[11px] font-medium text-[#0B3423] dark:text-emerald-300">
                        {fitLineText}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('limits')}
                      className="btn-secondary mt-5 w-full whitespace-normal break-words py-2.5 text-xs leading-snug"
                    >
                      {t('cit.setVoluntaryCap')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {tab === 'history' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                      {t('cit.historyTitle')}
                    </h2>
                    <p className="text-xs text-charcoal-600 dark:text-sage-300">
                      {lang === 'kn'
                        ? `${transactions.length} ವಹಿವಾಟುಗಳು ದಾಖಲಾಗಿವೆ · ವಿವರಗಳನ್ನು ನೋಡಲು ಅಥವಾ ಆಕ್ಷೇಪಣೆ ಸಲ್ಲಿಸಲು ಯಾವುದೇ ಸಾಲನ್ನು ಕ್ಲಿಕ್ ಮಾಡಿ.`
                        : `${transactions.length} ${transactions.length === 1 ? 'transaction' : 'transactions'} recorded · Click any row to view details or challenge a transaction.`}
                    </p>
                  </div>
                  <span className="whitespace-normal break-words rounded-full border border-[#D6D3C8] bg-[#FAF9F5] px-3 py-1 text-[11px] font-semibold leading-snug text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200">
                    {volumeTooltip}
                  </span>
                </div>
                {/* Live Exact Allowance Math Summary Strip */}
                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="civic-card border-[#E5E3DA] bg-white p-4 dark:border-charcoal-700 dark:bg-charcoal-800">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-500 dark:text-sage-300">
                      {tr('Today', 'ಇಂದು')} ({formatShortDayMonth(activeDemoDate)})
                    </div>
                    <div className="mt-1.5 text-xl font-extrabold tabular-nums text-[#0B3423] dark:text-cream-50">
                      {formatMl(effectiveDailyRemainingToday)} {tr('left', 'ಉಳಿದಿದೆ')}
                    </div>
                    <div className="mt-1 text-[11px] font-medium tabular-nums text-charcoal-600 dark:text-sage-300">
                      {tr('Cap', 'ಮಿತಿ')} {formatMl(effectiveDailyCapToday)}
                      {eventCapActive ? ` (${activeTodayApproved.refId})` : ''} − {tr('Used', 'ಬಳಸಿದ್ದು')}{' '}
                      {formatMl(effectiveDailyUsedToday)} = {formatMl(effectiveDailyRemainingToday)} {tr('left', 'ಉಳಿದಿದೆ')}
                    </div>
                  </div>

                  <div className="civic-card border-[#E5E3DA] bg-white p-4 dark:border-charcoal-700 dark:bg-charcoal-800">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-500 dark:text-sage-300">
                      {tr('Last 7 Days (Rolling)', 'ಕಳೆದ 7 ದಿನಗಳು (ಸತತ)')}
                    </div>
                    <div className="mt-1.5 text-xl font-extrabold tabular-nums text-[#0B3423] dark:text-cream-50">
                      {formatMl(weeklyRemainingVal)} {tr('left', 'ಉಳಿದಿದೆ')}
                    </div>
                    <div className="mt-1 text-[11px] font-medium tabular-nums text-charcoal-600 dark:text-sage-300">
                      {tr('Cap', 'ಮಿತಿ')} {formatMl(allowanceMath.weeklyCap)} − {tr('Used', 'ಬಳಸಿದ್ದು')} {formatMl(weeklyUsedVal)} ={' '}
                      {formatMl(weeklyRemainingVal)} {tr('left', 'ಉಳಿದಿದೆ')} ({allowanceMath.count7d} {tr('rows', 'ಸಾಲುಗಳು')})
                    </div>
                  </div>

                  <div className="civic-card border-[#E5E3DA] bg-white p-4 dark:border-charcoal-700 dark:bg-charcoal-800">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-500 dark:text-sage-300">
                      {tr('Last 30 Days', 'ಕಳೆದ 30 ದಿನಗಳು')}
                    </div>
                    <div className="mt-1.5 text-xl font-extrabold tabular-nums text-[#0B3423] dark:text-cream-50">
                      {formatMl(monthlyRemainingVal)} {tr('left', 'ಉಳಿದಿದೆ')}
                    </div>
                    <div className="mt-1 text-[11px] font-medium tabular-nums text-charcoal-600 dark:text-sage-300">
                      {tr('Cap', 'ಮಿತಿ')} {formatMl(allowanceMath.monthlyCap)} − {tr('Used', 'ಬಳಸಿದ್ದು')} {formatMl(monthlyUsedVal)} ={' '}
                      {formatMl(monthlyRemainingVal)} {tr('left', 'ಉಳಿದಿದೆ')}
                    </div>
                  </div>

                  <div className="civic-card border-[#0B3423]/25 bg-[#0B3423] p-4 text-white">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#C8DBD1]">
                      {t('cit.maxBuyableNow')}
                    </div>
                    <div className="mt-1.5 text-xl font-extrabold tabular-nums text-white">
                      {formatMl(maxBuyableNow)}
                    </div>
                    <div className="mt-1 text-[11px] font-medium tabular-nums text-emerald-200">
                      {lang === 'kn'
                        ? `${translateCapName(limitingCap, lang)} ಮಿತಿಯಿಂದ ಸೀಮಿತವಾಗಿದೆ: ${formatMl(maxBuyableNow)}`
                        : `Limited by ${limitingCap} cap: ${formatMl(maxBuyableNow)}`}
                    </div>
                  </div>
                </div>

                {transactions.length === 0 ? (
                  <EmptyState
                    title={tr(
                      'No transactions in the last 30 days',
                      'ಕಳೆದ 30 ದಿನಗಳಲ್ಲಿ ಯಾವುದೇ ವಹಿವಾಟುಗಳಿಲ್ಲ'
                    )}
                  />
                ) : (
                  <div className="civic-card overflow-x-auto">
                    {eventCapActive && (
                      <div className="flex items-start gap-2 border-b border-emerald-200 bg-[#F2F7F4] px-4 py-2.5 text-xs font-medium leading-relaxed text-[#0B3423] dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0B3423] dark:text-emerald-300" />
                        <span>
                          {lang === 'kn' ? (
                            <>
                              <strong>ಕಾರ್ಯಕ್ರಮ ಪಾಸ್ ಸೂಚನೆ</strong> · {activeTodayApproved.refId} ಇಂದಿನ ದೈನಂದಿನ ಮಿತಿಯನ್ನು {formatMl(standardDailyCap)} → {formatMl(effectiveDailyCapToday)} ಕ್ಕೆ ಹೆಚ್ಚಿಸಿದೆ ({formatDisplayDate(activeTodayApproved.approvedDate)} ಮಾತ್ರ). ಇದು ಖರೀದಿಯಲ್ಲ — ಯಾವುದೇ ಪ್ರಮಾಣವನ್ನು ಲೆಕ್ಕಹಾಕಲಾಗುವುದಿಲ್ಲ.
                            </>
                          ) : (
                            <>
                              <strong>Event Pass Note</strong> · {activeTodayApproved.refId} raised today&apos;s daily cap from {formatMl(standardDailyCap)} → {formatMl(effectiveDailyCapToday)} (valid {formatDisplayDate(activeTodayApproved.approvedDate)} only). Not a purchase — no volume charged.
                            </>
                          )}
                        </span>
                      </div>
                    )}
                    <table className="w-full min-w-[760px] text-left text-sm">
                      <thead className="border-b border-sage-200 bg-sage-50/70 text-[11px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                        <tr>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('Date', 'ದಿನಾಂಕ')}</th>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('Reference', 'ಉಲ್ಲೇಖ')}</th>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('Shop', 'ಮಳಿಗೆ')}</th>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('Pack / Volume (ml eq.)', 'ಪ್ಯಾಕ್ / ಪ್ರಮಾಣ (ml ಸಮಾನ)')}</th>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('Amount', 'ಮೊತ್ತ')}</th>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('Status', 'ಸ್ಥಿತಿ')}</th>
                          <th className="whitespace-normal break-words px-4 py-3 leading-snug">{tr('Action', 'ಕ್ರಿಯೆ')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                        {transactions.map((txn) => {
                          const isIn7Days = allowanceMath.in7DayIds.has(txn.id);
                          const isTodayRow = allowanceMath.isTodayIds.has(txn.id);
                          const isFlagged = String(txn.status || '').toLowerCase() === 'flagged';
                          return (
                            <tr
                              key={txn.id}
                              onClick={() => setSelectedTxn(txn)}
                              className="cursor-pointer transition hover:bg-sage-50/70 dark:hover:bg-charcoal-700/40"
                            >
                              <td className="px-4 py-3 text-xs tabular-nums">
                                <div>
                                  {new Date(txn.occurred_at).toLocaleString('en-IN', {
                                    timeZone: 'Asia/Kolkata',
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    hour12: true,
                                  })}{' '}
                                  <span className="text-[10px] text-charcoal-500 dark:text-sage-300/70">IST</span>
                                </div>
                                {isIn7Days && (
                                  <span className="mt-1 inline-block rounded bg-[#F1F0EA] px-1.5 py-0.5 text-[10px] font-medium text-charcoal-600 dark:bg-charcoal-700 dark:text-sage-300">
                                    {tr('In 7-day count', '7-ದಿನದ ಎಣಿಕೆಯಲ್ಲಿ')}
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 font-mono text-xs">
                                <div>{txn.reference_code}</div>
                                {isTodayRow && eventCapActive && (
                                  <span className="mt-1 inline-flex items-center gap-1 whitespace-normal break-words rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold leading-snug text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                                    {lang === 'kn'
                                      ? `${activeTodayApproved.refId} ಮಿತಿ ಸಕ್ರಿಯ (${formatMl(effectiveDailyCapToday)})`
                                      : `${activeTodayApproved.refId} cap active (${formatMl(effectiveDailyCapToday)})`}
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-xs font-medium">{translateShopName(txn.shop_name, lang)}</td>
                              <td className="px-4 py-3 text-xs font-bold tabular-nums text-[#0B3423] dark:text-cream-50">
                                {describeTransactionPack(txn, lang)}
                              </td>
                              <td className="px-4 py-3 text-xs tabular-nums">₹{txn.total_amount_inr}</td>
                              <td className="px-4 py-3">
                                <StatusBadge value={txn.status} />
                                {isFlagged && (
                                  <div className="mt-1 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                                    {tr('counted pending review', 'ಪರಿಶೀಲನೆ ಬಾಕಿ ಇರುವಾಗ ಲೆಕ್ಕಹಾಕಲಾಗಿದೆ')}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDisputeTxnId(String(txn.id));
                                    setTab('alerts');
                                  }}
                                  className="text-xs font-semibold text-forest-700 hover:underline dark:text-marigold-300"
                                >
                                  {tr('Dispute', 'ಆಕ್ಷೇಪಿಸಿ')}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="border-t border-sage-200 bg-[#FAF9F5] dark:border-charcoal-700 dark:bg-charcoal-900/80">
                        <tr>
                          <td
                            colSpan={7}
                            className="px-4 py-3 text-xs font-semibold tabular-nums text-[#0B3423] dark:text-cream-100"
                          >
                            {lang === 'kn' ? (
                              <>
                                30-ದಿನದ ಒಟ್ಟು ತೋರಿಸಿದವು: {allowanceMath.totalShownCount} ವಹಿವಾಟುಗಳು · {formatMl(allowanceMath.totalShownUnits)} ಬಳಸಲಾಗಿದೆ
                                {transactions.some((tx) => String(tx.status || '').toLowerCase() === 'flagged') && (
                                  <span className="ml-2 font-normal text-charcoal-600 dark:text-sage-300">
                                    (ಪರಿಶೀಲನೆ ಬಾಕಿ ಇರುವ ಗುರುತಿಸಿದ ಸಾಲುಗಳು ಒಳಗೊಂಡಿವೆ)
                                  </span>
                                )}
                              </>
                            ) : (
                              <>
                                Shown in 30-day total: {allowanceMath.totalShownCount}{' '}
                                {allowanceMath.totalShownCount === 1 ? 'transaction' : 'transactions'} ·{' '}
                                {formatMl(allowanceMath.totalShownUnits)} used
                                {transactions.some((tx) => String(tx.status || '').toLowerCase() === 'flagged') && (
                                  <span className="ml-2 font-normal text-charcoal-600 dark:text-sage-300">
                                    (includes Flagged rows pending review)
                                  </span>
                                )}
                              </>
                            )}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}

                {selectedTxn && (
                  <div className="civic-card p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-forest-900 dark:text-cream-50">
                          {tr('Transaction Detail', 'ವಹಿವಾಟಿನ ವಿವರ')} · {selectedTxn.reference_code}
                        </h3>
                        <p className="mt-1 text-xs text-charcoal-600 dark:text-sage-300">
                          {translateShopName(selectedTxn.shop_name, lang)} ({translateZone(selectedTxn.zone, lang)}, {translateDistrict(selectedTxn.district, lang)}) ·{' '}
                          {describeTransactionPack(selectedTxn, lang)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedTxn(null)}
                        className="text-xs font-semibold underline"
                      >
                        {tr('Close', 'ಮುಚ್ಚಿ')}
                      </button>
                    </div>
                    {selectedTxn.flag_reason && (
                      <p className="mt-3 rounded-xl bg-marigold-300/20 px-3 py-2 text-xs font-medium text-forest-900 dark:text-marigold-300">
                        {tr('Advisory note:', 'ಸಲಹಾ ಟಿಪ್ಪಣಿ:')} {translateBackendMessage(selectedTxn.flag_reason, lang)}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {tab === 'alerts' && (
              <div className="grid items-start gap-6 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-7">
                  <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                    {t('cit.explainableAlerts')}
                  </h2>
                  {alerts.length === 0 ? (
                    <EmptyState
                      title={tr('No alerts on your account', 'ನಿಮ್ಮ ಖಾತೆಯಲ್ಲಿ ಯಾವುದೇ ಎಚ್ಚರಿಕೆಗಳಿಲ್ಲ')}
                      description={tr(
                        'Alerts never automatically restrict you.',
                        'ಎಚ್ಚರಿಕೆಗಳು ನಿಮ್ಮನ್ನು ಎಂದಿಗೂ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ನಿರ್ಬಂಧಿಸುವುದಿಲ್ಲ.'
                      )}
                    />
                  ) : (
                    alerts.map((a) => (
                      <div key={a.id} className="civic-card p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <FileWarning className="h-4 w-4 shrink-0 text-marigold-500" />
                            <span className="text-sm font-bold">
                              {translateAlertType(a.alert_type, lang)}
                            </span>
                            <span className="whitespace-normal break-words rounded bg-sage-100 px-2 py-0.5 text-[10px] font-semibold leading-snug dark:bg-charcoal-700">
                              {tr('Rule-based', 'ನಿಯಮ-ಆಧಾರಿತ')}
                            </span>
                            {a.transaction_ref && (
                              <span className="rounded border border-[#E5E3DA] bg-[#FAF9F5] px-2 py-0.5 font-mono text-[10px] font-semibold text-charcoal-700 dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200">
                                {a.transaction_ref}
                              </span>
                            )}
                          </div>
                          <StatusBadge value={a.review_status} />
                        </div>
                        <p className="mt-2.5 text-sm text-charcoal-700 dark:text-sage-100">
                          {translateBackendMessage(a.explanation_summary, lang)}
                        </p>
                        <ul className="mt-3 space-y-1 text-xs text-charcoal-600 dark:text-sage-300">
                          {(a.contributing_factors || []).map((f) => (
                            <li key={f}>• {translateBackendMessage(f, lang)}</li>
                          ))}
                        </ul>
                        {a.review_note && (
                          <div className="mt-3 rounded-xl bg-sage-50 p-2.5 text-xs dark:bg-charcoal-900">
                            {tr('Reviewer note:', 'ಪರಿಶೀಲಕರ ಟಿಪ್ಪಣಿ:')} {translateBackendMessage(a.review_note, lang)}
                          </div>
                        )}
                      </div>
                    ))
                  )}

                  {/* Alert #2: Repeated Face-Match Failures (rule_based, zero purchase math impact) */}
                  <div className="civic-card border-[#E5E3DA] p-5 dark:border-charcoal-700">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <FileWarning className="h-4 w-4 shrink-0 text-marigold-500" />
                        <span className="text-sm font-bold text-[#0B3423] dark:text-cream-50">
                          {tr('Repeated Face-Match Failures', 'ಪದೇ ಪದೇ ಮುಖ-ಹೊಂದಾಣಿಕೆ ವಿಫಲತೆಗಳು')}
                        </span>
                        <span className="whitespace-normal break-words rounded bg-sage-100 px-2 py-0.5 text-[10px] font-semibold leading-snug text-charcoal-700 dark:bg-charcoal-700 dark:text-sage-200">
                          {tr('Rule-based', 'ನಿಯಮ-ಆಧಾರಿತ')}
                        </span>
                      </div>
                      <StatusBadge value="pending_review" />
                    </div>
                    <p className="mt-2.5 text-sm leading-relaxed text-charcoal-700 dark:text-sage-100">
                      {lang === 'kn' ? (
                        <>
                          ಮಾನವ ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸಲಾಗಿದೆ: <span className="font-mono font-semibold">{unifiedToken}</span> ಟೋಕನ್ ಮೇಲೆ 2 ಮಳಿಗೆಗಳಲ್ಲಿ 18 ನಿಮಿಷಗಳ ಒಳಗೆ 3 ವಿಫಲ ನೇರ ಮುಖ-ಹೊಂದಾಣಿಕೆ ಪ್ರಯತ್ನಗಳು ನಡೆದಿವೆ (ಯಾವುದೇ ಮಾರಾಟ ಪೂರ್ಣಗೊಂಡಿಲ್ಲ).
                        </>
                      ) : (
                        <>
                          Flagged for human review: 3 failed live face-match attempts occurred on token{' '}
                          <span className="font-mono font-semibold">{unifiedToken}</span> within 18 minutes across 2 outlets (no sale was completed).
                        </>
                      )}
                    </p>
                    <ul className="mt-3 space-y-1 text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                      <li>• {tr('Failed liveness / face-match attempts: 3 attempts in 18 minutes', 'ವಿಫಲ ಜೀವಂತಿಕೆ / ಮುಖ-ಹೊಂದಾಣಿಕೆ ಪ್ರಯತ್ನಗಳು: 18 ನಿಮಿಷಗಳಲ್ಲಿ 3 ಪ್ರಯತ್ನಗಳು')}</li>
                      <li>• {tr('Rule threshold: 3 or more failed checks within 60 minutes', 'ನಿಯಮದ ಮಿತಿ: 60 ನಿಮಿಷಗಳಲ್ಲಿ 3 ಅಥವಾ ಹೆಚ್ಚು ವಿಫಲ ಪರಿಶೀಲನೆಗಳು')}</li>
                      <li>• {tr('Volume charged: 0 ml (blocked at counter — does not change 30-Day History totals)', 'ಲೆಕ್ಕಹಾಕಿದ ಪ್ರಮಾಣ: 0 ml (ಕೌಂಟರ್‌ನಲ್ಲಿ ತಡೆಯಲಾಗಿದೆ — 30-ದಿನದ ಇತಿಹಾಸ ಬದಲಾಗುವುದಿಲ್ಲ)')}</li>
                      <li>• {tr('No automatic restriction applied; pending human review.', 'ಯಾವುದೇ ಸ್ವಯಂಚಾಲಿತ ನಿರ್ಬಂಧ ವಿಧಿಸಿಲ್ಲ; ಮಾನವ ಪರಿಶೀಲನೆ ಬಾಕಿಯಿದೆ.')}</li>
                    </ul>
                    <div className="mt-4">
                      <button
                        type="button"
                        onClick={handleDisputeFaceMatchAlert}
                        className="inline-flex items-center whitespace-normal break-words rounded-full border border-[#0B3423]/25 bg-white px-3.5 py-1.5 text-xs font-semibold leading-snug text-[#0B3423] transition hover:bg-[#F1F5F2] dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-cream-100 dark:hover:bg-charcoal-700"
                      >
                        {tr('Not Me — Dispute This', 'ಇದು ನಾನಲ್ಲ — ಇದನ್ನು ಆಕ್ಷೇಪಿಸಿ')}
                      </button>
                    </div>
                  </div>

                  {/* Other Rules Monitored (Auto-Checked Live) */}
                  <div className="civic-card border-[#E5E3DA] p-5 dark:border-charcoal-700">
                    <h3 className="text-sm font-bold text-[#0B3423] dark:text-cream-50">
                      {tr('Other Rules Monitored (Auto-Checked)', 'ಮೇಲ್ವಿಚಾರಣೆ ಮಾಡುವ ಇತರ ನಿಯಮಗಳು (ಸ್ವಯಂ-ಪರಿಶೀಲಿತ)')}
                    </h3>
                    <div className="mt-3 divide-y divide-[#ECEAE2] rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] dark:divide-charcoal-700 dark:border-charcoal-700 dark:bg-charcoal-900/50">
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                        <div>
                          <div className="font-semibold text-[#0B3423] dark:text-cream-50">
                            {tr('Shop-Hopping Check', 'ಹಲವು ಮಳಿಗೆ ಖರೀದಿ ಪರಿಶೀಲನೆ')}
                          </div>
                          <div className="text-[11px] text-charcoal-600 dark:text-sage-300">
                            {tr('Rule: 3+ different shops in 1 calendar day', 'ನಿಯಮ: 1 ದಿನದಲ್ಲಿ 3+ ಬೇರೆ ಬೇರೆ ಮಳಿಗೆಗಳು')}
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center whitespace-normal break-words rounded-full border px-2.5 py-0.5 text-[11px] font-bold leading-snug ${
                            monitoredRules.shopHopping.flagged
                              ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                          }`}
                        >
                          {monitoredRules.shopHopping.flagged ? tr('Flagged', 'ಗುರುತಿಸಲಾಗಿದೆ') : tr('Clear', 'ಸರಿ ಇದೆ')} ·{' '}
                          {lang === 'kn'
                            ? `ಗರಿಷ್ಠ ${monitoredRules.shopHopping.maxShopsInDay} ಮಳಿಗೆಗಳು/ದಿನ`
                            : `Max ${monitoredRules.shopHopping.maxShopsInDay} shops/day`}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                        <div>
                          <div className="font-semibold text-[#0B3423] dark:text-cream-50">
                            {tr('Back-to-Back Purchases', 'ಸತತ ಖರೀದಿಗಳು')}
                          </div>
                          <div className="text-[11px] text-charcoal-600 dark:text-sage-300">
                            {tr('Rule: 3+ separate purchases within 60 minutes', 'ನಿಯಮ: 60 ನಿಮಿಷಗಳಲ್ಲಿ 3+ ಪ್ರತ್ಯೇಕ ಖರೀದಿಗಳು')}
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center whitespace-normal break-words rounded-full border px-2.5 py-0.5 text-[11px] font-bold leading-snug ${
                            monitoredRules.backToBack.flagged
                              ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                          }`}
                        >
                          {monitoredRules.backToBack.flagged ? tr('Flagged', 'ಗುರುತಿಸಲಾಗಿದೆ') : tr('Clear', 'ಸರಿ ಇದೆ')} ·{' '}
                          {lang === 'kn'
                            ? `ಗರಿಷ್ಠ ${monitoredRules.backToBack.maxIn60Min} (60 ನಿಮಿಷಗಳಲ್ಲಿ)`
                            : `Max ${monitoredRules.backToBack.maxIn60Min} in 60 min`}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                        <div>
                          <div className="font-semibold text-[#0B3423] dark:text-cream-50">
                            {tr('Repeated Daily Cap Check', 'ಪದೇ ಪದೇ ದೈನಂದಿನ ಮಿತಿ ಪರಿಶೀಲನೆ')}
                          </div>
                          <div className="text-[11px] text-charcoal-600 dark:text-sage-300">
                            {tr('Rule: hitting daily cap 3 days in a row', 'ನಿಯಮ: ಸತತ 3 ದಿನ ದೈನಂದಿನ ಮಿತಿ ತಲುಪುವುದು')}
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center whitespace-normal break-words rounded-full border px-2.5 py-0.5 text-[11px] font-bold leading-snug ${
                            monitoredRules.repeatedDailyCap.flagged
                              ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                          }`}
                        >
                          {monitoredRules.repeatedDailyCap.flagged ? tr('Flagged', 'ಗುರುತಿಸಲಾಗಿದೆ') : tr('Clear', 'ಸರಿ ಇದೆ')} ·{' '}
                          {monitoredRules.repeatedDailyCap.sampleApprovedRef
                            ? lang === 'kn'
                              ? `${monitoredRules.repeatedDailyCap.sampleApprovedRef} ನಂತಹ ಅನುಮೋದಿತ ಕಾರ್ಯಕ್ರಮ ದಿನಗಳಲ್ಲಿ ಸ್ವಯಂ-ಬಿಟ್ಟುಬಿಡಲಾಗಿದೆ`
                              : `Auto-skipped on approved Event Vault dates like ${monitoredRules.repeatedDailyCap.sampleApprovedRef}`
                            : lang === 'kn'
                              ? `ಗರಿಷ್ಠ ${monitoredRules.repeatedDailyCap.maxConsecutiveCapDays} ಸತತ ದಿನ(ಗಳು)`
                              : `Max ${monitoredRules.repeatedDailyCap.maxConsecutiveCapDays} consecutive day(s)`}
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-charcoal-500 dark:text-sage-300/80">
                    {tr(
                      'All alerts use simple, explainable rules only and go to human review — no automatic bans.',
                      'ಎಲ್ಲಾ ಎಚ್ಚರಿಕೆಗಳು ಸರಳ, ವಿವರಿಸಬಹುದಾದ ನಿಯಮಗಳನ್ನು ಮಾತ್ರ ಬಳಸುತ್ತವೆ ಮತ್ತು ಮಾನವ ಪರಿಶೀಲನೆಗೆ ಹೋಗುತ್ತವೆ — ಯಾವುದೇ ಸ್ವಯಂಚಾಲಿತ ನಿರ್ಬಂಧಗಳಿಲ್ಲ.'
                    )}
                  </p>
                </div>

                <div className="space-y-5 lg:col-span-5">
                  <form id="dispute-form-card" onSubmit={handleCreateDispute} className="civic-card space-y-4 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-forest-900 dark:text-cream-50">
                        {t('cit.submitDisputeTitle')}
                      </h3>
                      <button
                        type="button"
                        onClick={handleDemoFillDispute}
                        className="inline-flex items-center gap-1 whitespace-normal break-words rounded-full border border-[#0B3423]/25 bg-white px-2.5 py-1 text-[11px] font-semibold leading-snug text-[#0B3423] hover:bg-[#F1F5F2] dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-cream-100"
                      >
                        <Sparkles className="h-3 w-3 shrink-0" />
                        {tr('Demo Fill Dispute', 'ಪ್ರದರ್ಶನ ಆಕ್ಷೇಪಣೆ ತುಂಬಿ')}
                      </button>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{tr('Dispute Reason', 'ಆಕ್ಷೇಪಣೆಯ ಕಾರಣ')}</label>
                      <select
                        value={disputeReasonCategory}
                        onChange={(e) => setDisputeReasonCategory(e.target.value)}
                        className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                      >
                        {DISPUTE_REASONS.map((r) => (
                          <option key={r} value={r}>
                            {translateDisputeReason(r, lang)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        {tr('Transaction / Alert', 'ವಹಿವಾಟು / ಎಚ್ಚರಿಕೆ')}{' '}
                        {['Event pass limit not applied', 'Other issue'].includes(disputeReasonCategory)
                          ? tr('(optional)', '(ಐಚ್ಛಿಕ)')
                          : '*'}
                      </label>
                      <select
                        required={!['Event pass limit not applied', 'Other issue'].includes(disputeReasonCategory)}
                        value={disputeTxnId}
                        onChange={(e) => setDisputeTxnId(e.target.value)}
                        className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                      >
                        <option value="">
                          {['Event pass limit not applied', 'Other issue'].includes(disputeReasonCategory)
                            ? tr('Optional — none selected', 'ಐಚ್ಛಿಕ — ಯಾವುದನ್ನೂ ಆಯ್ಕೆ ಮಾಡಿಲ್ಲ')
                            : tr('Select a transaction or alert...', 'ವಹಿವಾಟು ಅಥವಾ ಎಚ್ಚರಿಕೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ...')}
                        </option>
                        <option value="alert:face-match">
                          {tr(
                            'Alert: Repeated Face-Match Failures (0 ml · 3 failed checks)',
                            'ಎಚ್ಚರಿಕೆ: ಪದೇ ಪದೇ ಮುಖ-ಹೊಂದಾಣಿಕೆ ವಿಫಲತೆಗಳು (0 ml · 3 ವಿಫಲ ಪರಿಶೀಲನೆಗಳು)'
                          )}
                        </option>
                        {transactions.map((tx) => (
                          <option key={tx.id} value={tx.id}>
                            {tx.reference_code} ({formatMl(tx.total_units)} · {translateZone(tx.zone, lang)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">{tr('Explanation', 'ವಿವರಣೆ')}</label>
                      <textarea
                        required
                        minLength={5}
                        rows={3}
                        value={disputeReason}
                        onChange={(e) => setDisputeReason(e.target.value)}
                        placeholder={tr(
                          'Explain why you are challenging this transaction or alert...',
                          'ನೀವು ಈ ವಹಿವಾಟು ಅಥವಾ ಎಚ್ಚರಿಕೆಯನ್ನು ಏಕೆ ಆಕ್ಷೇಪಿಸುತ್ತಿದ್ದೀರಿ ಎಂದು ವಿವರಿಸಿ...'
                        )}
                        className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs dark:border-charcoal-600 dark:bg-charcoal-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        {tr(
                          'Optional Proof Attachment (in-browser demo)',
                          'ಐಚ್ಛಿಕ ಪುರಾವೆ ಲಗತ್ತು (ಬ್ರೌಸರ್ ಪ್ರದರ್ಶನ)'
                        )}
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 whitespace-normal break-words rounded-full border border-[#D6D3C8] bg-[#FAF9F5] px-3 py-1.5 text-[11px] font-semibold leading-snug text-[#0B3423] hover:bg-sage-50 dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-sage-200">
                          <Upload className="h-3 w-3 shrink-0" />
                          {disputeProofFile
                            ? tr('Replace Proof', 'ಪುರಾವೆ ಬದಲಾಯಿಸಿ')
                            : tr('Attach Receipt / Image', 'ರಸೀದಿ / ಚಿತ್ರ ಲಗತ್ತಿಸಿ')}
                          <input
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) setDisputeProofFile({ name: file.name, isDemo: false });
                            }}
                          />
                        </label>
                        {disputeProofFile && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200">
                            {disputeProofFile.name}
                            <button
                              type="button"
                              onClick={() => setDisputeProofFile(null)}
                              aria-label={tr('Remove proof', 'ಪುರಾವೆ ತೆಗೆದುಹಾಕಿ')}
                              className="hover:text-red-700"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </span>
                        )}
                      </div>
                    </div>
                    <button type="submit" className="btn-primary w-full whitespace-normal break-words py-2.5 text-xs leading-snug">
                      {t('cit.submitDispute')}
                    </button>
                  </form>

                  <div className="civic-card p-5">
                    <h3 className="mb-3 text-sm font-bold text-forest-900 dark:text-cream-50">
                      {tr('Your Disputes', 'ನಿಮ್ಮ ಆಕ್ಷೇಪಣೆಗಳು')} ({mergedDisputes.length})
                    </h3>
                    {mergedDisputes.length === 0 ? (
                      <p className="text-xs text-charcoal-600 dark:text-sage-300">
                        {tr('No disputes submitted yet.', 'ಇನ್ನೂ ಯಾವುದೇ ಆಕ್ಷೇಪಣೆಗಳನ್ನು ಸಲ್ಲಿಸಲಾಗಿಲ್ಲ.')}
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {mergedDisputes.map((d) => (
                          <div key={d.id} className="rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-3 text-xs dark:border-charcoal-700 dark:bg-charcoal-900">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono font-bold text-[#0B3423] dark:text-marigold-300">
                                {d.dispute_code || (d.isAlertDispute ? `${tr('Alert Dispute', 'ಎಚ್ಚರಿಕೆ ಆಕ್ಷೇಪಣೆ')} ${d.id}` : `DSP-SIM-${100 + d.id}`)}
                              </span>
                              <StatusBadge value={d.status} />
                            </div>
                            {d.reason_category && (
                              <div className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-charcoal-500 dark:text-sage-300">
                                {translateDisputeReason(d.reason_category, lang)}
                                {d.transaction_ref ? ` · ${d.transaction_ref}` : ''}
                              </div>
                            )}
                            <p className="mt-1 text-charcoal-700 dark:text-sage-200">
                              {translateBackendMessage(d.reason, lang)}
                            </p>
                            {d.proof_filename && (
                              <div className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-charcoal-800 dark:text-emerald-200">
                                {tr('Proof:', 'ಪುರಾವೆ:')} {d.proof_filename}
                              </div>
                            )}
                            {d.resolution_note && (
                              <p className="mt-1.5 font-medium text-forest-800 dark:text-marigold-300">
                                {tr('Resolution:', 'ಪರಿಹಾರ:')} {translateBackendMessage(d.resolution_note, lang)}
                                {d.units_restored ? tr(' · Allowance restored.', ' · ಮಿತಿ ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ.') : ''}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {tab === 'limits' && (
              <form onSubmit={handleSaveLimits} className="civic-card max-w-xl space-y-4 p-6">
                <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                  {t('cit.voluntaryLimitsTitle')}
                </h2>
                <p className="text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                  {lang === 'kn' ? (
                    <>
                      ನೀವು ಸಾಮಾನ್ಯ ಪ್ರದರ್ಶನ ನೀತಿಗಿಂತ ({formatMl(dashboard.common_policy.daily_limit_units)} /{' '}
                      {formatMl(dashboard.common_policy.weekly_limit_units)} /{' '}
                      {formatMl(dashboard.common_policy.monthly_limit_units)} ಸಮಾನ) ಸ್ವಯಂಪ್ರೇರಿತವಾಗಿ <strong>ಕಡಿಮೆ</strong> ಮಿತಿಗಳನ್ನು ಹೊಂದಿಸಬಹುದು. ಹೆಚ್ಚಿನ ಮಿತಿಗಳನ್ನು ವಿರಾಮ ಅವಧಿ ನಿಯಮದಿಂದ ತಡೆಯಲಾಗುತ್ತದೆ.
                    </>
                  ) : (
                    <>
                      You may voluntarily set <strong>lower</strong> caps than the common demo policy (
                      {formatMl(dashboard.common_policy.daily_limit_units)} /{' '}
                      {formatMl(dashboard.common_policy.weekly_limit_units)} /{' '}
                      {formatMl(dashboard.common_policy.monthly_limit_units)} eq.). Higher limits are blocked by
                      the app&apos;s cooldown rule (demo).
                    </>
                  )}
                </p>
                <div className="grid gap-2 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-3 text-[11px] leading-relaxed text-charcoal-700 sm:grid-cols-3 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-200">
                  <div>
                    <strong>{tr('Daily Cap:', 'ದೈನಂದಿನ ಮಿತಿ:')}</strong>{' '}
                    {tr('Lower anytime; increases blocked above common cap.', 'ಯಾವಾಗ ಬೇಕಾದರೂ ಕಡಿಮೆ ಮಾಡಿ; ಸಾಮಾನ್ಯ ಮಿತಿಗಿಂತ ಹೆಚ್ಚಳಕ್ಕೆ ನಿರ್ಬಂಧ.')}
                  </div>
                  <div>
                    <strong>{tr('Weekly Cap:', 'ಸಾಪ್ತಾಹಿಕ ಮಿತಿ:')}</strong>{' '}
                    {tr('Lower anytime; increases have a 7-day cooldown.', 'ಯಾವಾಗ ಬೇಕಾದರೂ ಕಡಿಮೆ ಮಾಡಿ; ಹೆಚ್ಚಳಕ್ಕೆ 7-ದಿನದ ವಿರಾಮ.')}
                  </div>
                  <div>
                    <strong>{tr('Monthly Cap:', 'ಮಾಸಿಕ ಮಿತಿ:')}</strong>{' '}
                    {tr('Lower anytime; increases follow common policy cap.', 'ಯಾವಾಗ ಬೇಕಾದರೂ ಕಡಿಮೆ ಮಾಡಿ; ಹೆಚ್ಚಳ ಸಾಮಾನ್ಯ ನೀತಿಗೆ ಒಳಪಟ್ಟಿರುತ್ತದೆ.')}
                  </div>
                </div>
                {weeklyCooldown?.is_cooldown_active && (
                  <div
                    role="status"
                    className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                      isWeeklyIncreaseBlocked
                        ? 'border-amber-400/70 bg-amber-50 text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/35 dark:text-amber-100'
                        : 'border-sage-200 bg-sage-50 text-forest-900 dark:border-charcoal-600 dark:bg-charcoal-900 dark:text-sage-200'
                    }`}
                  >
                    {lang === 'kn' ? (
                      <>
                        <strong>ಸಾಪ್ತಾಹಿಕ ಹೆಚ್ಚಳದ ವಿರಾಮ ಅವಧಿ ಸಕ್ರಿಯವಾಗಿದೆ.</strong> ನಿಮ್ಮ ಮುಂದಿನ ಸಾಪ್ತಾಹಿಕ ಮಿತಿ ಹೆಚ್ಚಳಕ್ಕೆ <strong>{nextWeeklyIncreaseLabel}</strong> ರಂದು ಅನುಮತಿ ಸಿಗುತ್ತದೆ. ಈ ಅವಧಿಯನ್ನು ಬದಲಾಯಿಸದೆ ನಿಮ್ಮ ಸಾಪ್ತಾಹಿಕ ಮಿತಿಯನ್ನು ತಕ್ಷಣ ಕಡಿಮೆ ಮಾಡಬಹುದು.
                      </>
                    ) : (
                      <>
                        <strong>Weekly increase cooldown active.</strong> Your next weekly limit increase will be permitted on <strong>{nextWeeklyIncreaseLabel}</strong>. You can still decrease your weekly limit immediately without resetting or extending this cooldown.
                      </>
                    )}
                  </div>
                )}
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">{tr('Daily (ml eq.)', 'ದಿನನಿತ್ಯ (ml ಸಮಾನ)')}</label>
                    <input
                      type="number"
                      step="10"
                      min="30"
                      max={unitsToMl(dashboard.common_policy.daily_limit_units)}
                      required
                      value={limitForm.daily}
                      onChange={(e) => setLimitForm((p) => ({ ...p, daily: e.target.value }))}
                      className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-sm tabular-nums dark:border-charcoal-600 dark:bg-charcoal-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">{tr('Weekly (ml eq.)', 'ವಾರದ (ml ಸಮಾನ)')}</label>
                    <input
                      type="number"
                      step="10"
                      min="30"
                      max={unitsToMl(dashboard.common_policy.weekly_limit_units)}
                      required
                      value={limitForm.weekly}
                      onChange={(e) => setLimitForm((p) => ({ ...p, weekly: e.target.value }))}
                      className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-sm tabular-nums dark:border-charcoal-600 dark:bg-charcoal-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">{tr('Monthly (ml eq.)', 'ತಿಂಗಳ (ml ಸಮಾನ)')}</label>
                    <input
                      type="number"
                      step="30"
                      min="30"
                      max={unitsToMl(dashboard.common_policy.monthly_limit_units)}
                      required
                      value={limitForm.monthly}
                      onChange={(e) => setLimitForm((p) => ({ ...p, monthly: e.target.value }))}
                      className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-sm tabular-nums dark:border-charcoal-600 dark:bg-charcoal-900"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-[#0B3423] dark:text-marigold-300">
                    {tr('Daily cap', 'ದೈನಂದಿನ ಮಿತಿ')} ({formatMlRaw(Number(limitForm.daily) || 0)}):{' '}
                    {getFitLine(Number(limitForm.daily) || 0, lang)}
                  </p>
                  <p className="text-[11px] text-charcoal-500 dark:text-sage-300">
                    {volumeTooltip}
                  </p>
                  <p className="text-[11px] leading-relaxed text-charcoal-500 dark:text-sage-300">
                    {tr(
                      'Illustrative demo caps informed by international adult low-risk benchmarks (~300–500 ml/week spirits eq.) and rounded to real sealed retail packs (180 ml Quarter). Not medical advice — voluntary lower caps available anytime.',
                      'ಅಂತರರಾಷ್ಟ್ರೀಯ ವಯಸ್ಕ ಕಡಿಮೆ-ಅಪಾಯದ ಮಾರ್ಗಸೂಚಿಗಳಿಂದ (~300–500 ml/ವಾರ ಸ್ಪಿರಿಟ್ ಸಮಾನ) ಪ್ರೇರಿತವಾದ ಮತ್ತು ನೈಜ ಸೀಲ್ ಮಾಡಿದ ಪ್ಯಾಕ್‌ಗಳಿಗೆ (180 ml ಕ್ವಾರ್ಟರ್) ಸರಿಹೊಂದಿಸಿದ ಪ್ರದರ್ಶನ ಮಿತಿಗಳು. ಇದು ವೈದ್ಯಕೀಯ ಸಲಹೆಯಲ್ಲ — ಯಾವಾಗ ಬೇಕಾದರೂ ಕಡಿಮೆ ಸ್ವಯಂಪ್ರೇರಿತ ಮಿತಿಯನ್ನು ಹೊಂದಿಸಬಹುದು.'
                    )}
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={isWeeklyIncreaseBlocked}
                  className="btn-primary whitespace-normal break-words py-2.5 text-xs leading-snug disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {t('cit.saveLimits')}
                </button>
              </form>
            )}

            {tab === 'events' && (
              <EventRequestsView
                currentDailyCap={dashboard.usage.effective_limits.daily_limit_units}
                onSubmitted={(msg) => setSuccess(msg)}
              />
            )}

            {tab === 'support' && (
              <CitizenSupportSection
                supportData={supportData}
                onOpenPrivacy={() => setTab('privacy')}
              />
            )}

            {tab === 'notifications' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                    {lang === 'kn'
                      ? `ಸೂಚನೆಗಳು (${mergedNotifications.filter((n) => !n.is_read).length} ಓದದವು)`
                      : `Notifications (${mergedNotifications.filter((n) => !n.is_read).length} unread)`}
                  </h2>
                  {mergedNotifications.some((n) => !n.is_read) && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="btn-secondary whitespace-normal break-words px-3.5 py-1.5 text-xs leading-snug"
                    >
                      {tr('Mark all read', 'ಎಲ್ಲವನ್ನೂ ಓದಲಾಗಿದೆ ಎಂದು ಗುರುತಿಸಿ')}
                    </button>
                  )}
                </div>
                {mergedNotifications.length === 0 ? (
                  <EmptyState title={tr("You're all caught up", 'ಎಲ್ಲಾ ಸೂಚನೆಗಳನ್ನು ಓದಿದ್ದೀರಿ')} />
                ) : (
                  mergedNotifications.map((n) => {
                    const lowerTitle = `${n.title} ${n.message}`.toLowerCase();
                    const jumpAction = lowerTitle.includes('evt-') || lowerTitle.includes('event')
                      ? { label: tr('Open Event Vault', 'ಕಾರ್ಯಕ್ರಮ ವಾಲ್ಟ್ ತೆರೆಯಿರಿ'), tab: 'overview' }
                      : lowerTitle.includes('dispute') || lowerTitle.includes('flagged')
                        ? { label: tr('View Dispute', 'ಆಕ್ಷೇಪಣೆ ನೋಡಿ'), tab: 'alerts' }
                        : lowerTitle.includes('wellness') || lowerTitle.includes('support')
                          ? { label: tr('Open Wellness Tips', 'ಆರೋಗ್ಯ ಸಲಹೆಗಳನ್ನು ತೆರೆಯಿರಿ'), tab: 'support' }
                          : null;
                    return (
                      <div
                        key={n.id}
                        className={`civic-card flex flex-wrap items-center justify-between gap-3 p-4 ${
                          !n.is_read ? 'border-marigold-400/60' : 'opacity-80'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-forest-900 dark:text-cream-50">
                              {translateBackendMessage(n.title, lang)}
                            </span>
                            {n.created_at && (
                              <span className="text-[10px] font-medium tabular-nums text-charcoal-500 dark:text-sage-300">
                                {formatIst(n.created_at)}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                            {translateBackendMessage(n.message, lang)}
                          </p>
                          {jumpAction && (
                            <button
                              type="button"
                              onClick={() => handleTabChange(jumpAction.tab)}
                              className="mt-1.5 text-[11px] font-bold text-[#0B3423] underline hover:text-emerald-800 dark:text-marigold-300"
                            >
                              {jumpAction.label}
                            </button>
                          )}
                        </div>
                        {!n.is_read && (
                          <button
                            type="button"
                            onClick={() => handleMarkRead(n)}
                            className="btn-secondary shrink-0 whitespace-normal break-words px-3 py-1.5 text-xs leading-snug"
                          >
                            {tr('Mark read', 'ಓದಲಾಗಿದೆ')}
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {tab === 'privacy' && (
              <div className="grid gap-6 lg:grid-cols-12">
                <form onSubmit={handleSavePrivacy} className="civic-card space-y-5 p-6 lg:col-span-7">
                  <h2 className="text-lg font-extrabold text-forest-900 dark:text-cream-50">
                    {tr('Privacy & Support Settings', 'ಗೌಪ್ಯತೆ ಮತ್ತು ಬೆಂಬಲ ಸೆಟ್ಟಿಂಗ್‌ಗಳು')}
                  </h2>
                  <label className="flex items-start gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={privacyForm.share_anonymised_trends}
                      onChange={(e) =>
                        setPrivacyForm((p) => ({ ...p, share_anonymised_trends: e.target.checked }))
                      }
                      className="mt-1 h-4 w-4 shrink-0 rounded accent-forest-700"
                    />
                    <span>
                      <strong>{tr('Include in anonymised area trends', 'ಅನಾಮಧೇಯ ಪ್ರದೇಶ ಪ್ರವೃತ್ತಿಗಳಲ್ಲಿ ಸೇರಿಸಿ')}</strong>
                      <span className="block text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                        {tr(
                          'Allows your district/age-band counts to appear in aggregated public-health reports (minimum cohort size 5). Never shares your identity.',
                          'ಒಟ್ಟು ಸಾರ್ವಜನಿಕ ಆರೋಗ್ಯ ವರದಿಗಳಲ್ಲಿ (ಕನಿಷ್ಠ ಗುಂಪು ಗಾತ್ರ 5) ನಿಮ್ಮ ಜಿಲ್ಲೆ/ವಯೋಮಾನ ಎಣಿಕೆಗಳು ಕಾಣಿಸಲು ಅನುಮತಿಸುತ್ತದೆ. ನಿಮ್ಮ ಗುರುತನ್ನು ಎಂದಿಗೂ ಹಂಚಿಕೊಳ್ಳುವುದಿಲ್ಲ.'
                        )}
                      </span>
                    </span>
                  </label>

                  <label className="flex items-start gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={privacyForm.support_prompts_enabled}
                      onChange={(e) =>
                        setPrivacyForm((p) => ({ ...p, support_prompts_enabled: e.target.checked }))
                      }
                      className="mt-1 h-4 w-4 shrink-0 rounded accent-forest-700"
                    />
                    <span>
                      <strong>{tr('Show optional wellness support suggestions', 'ಐಚ್ಛಿಕ ಆರೋಗ್ಯ ಬೆಂಬಲ ಸಲಹೆಗಳನ್ನು ತೋರಿಸಿ')}</strong>
                      <span className="block text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                        {tr(
                          'Voluntary and non-judgmental. Disable anytime with zero impact on your account.',
                          'ಸ್ವಯಂಪ್ರೇರಿತ ಮತ್ತು ತೀರ್ಪು-ರಹಿತ. ನಿಮ್ಮ ಖಾತೆಯ ಮೇಲೆ ಯಾವುದೇ ಪರಿಣಾಮವಿಲ್ಲದೆ ಯಾವಾಗ ಬೇಕಾದರೂ ನಿಷ್ಕ್ರಿಯಗೊಳಿಸಬಹುದು.'
                        )}
                      </span>
                    </span>
                  </label>

                  <button type="submit" className="btn-primary whitespace-normal break-words py-2.5 text-xs leading-snug">
                    {tr('Save Preferences', 'ಆದ್ಯತೆಗಳನ್ನು ಉಳಿಸಿ')}
                  </button>

                  <div className="border-t border-[#E5E3DA] pt-4 dark:border-charcoal-700">
                    <h3 className="text-sm font-bold text-[#0B3423] dark:text-cream-50">
                      {tr('Your Demo Data Controls', 'ನಿಮ್ಮ ಪ್ರದರ್ಶನ ಡೇಟಾ ನಿಯಂತ್ರಣಗಳು')}
                    </h3>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadMyData}
                        className="btn-secondary whitespace-normal break-words px-3.5 py-2 text-xs leading-snug"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        {tr('Download My Data (JSON)', 'ನನ್ನ ಡೇಟಾ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ (JSON)')}
                      </button>
                      {!confirmResetPrivacy ? (
                        <button
                          type="button"
                          onClick={() => setConfirmResetPrivacy(true)}
                          className="inline-flex items-center gap-1.5 whitespace-normal break-words rounded-full border border-red-300 bg-white px-3.5 py-2 text-xs font-semibold leading-snug text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-charcoal-900 dark:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5 shrink-0" />
                          {tr('Reset / Delete Demo Data', 'ಪ್ರದರ್ಶನ ಡೇಟಾ ಮರುಹೊಂದಿಸಿ / ಅಳಿಸಿ')}
                        </button>
                      ) : (
                        <span className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] font-semibold text-red-900">
                          {tr(
                            'Reset local demo preferences & draft disputes?',
                            'ಸ್ಥಳೀಯ ಪ್ರದರ್ಶನ ಆದ್ಯತೆಗಳು ಮತ್ತು ಆಕ್ಷೇಪಣೆಗಳನ್ನು ಮರುಹೊಂದಿಸುವುದೇ?'
                          )}
                          <button
                            type="button"
                            onClick={handleResetDemoData}
                            className="rounded-full bg-red-700 px-2.5 py-0.5 text-[10px] font-bold text-white"
                          >
                            {tr('Confirm', 'ದೃಢೀಕರಿಸಿ')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmResetPrivacy(false)}
                            className="underline"
                          >
                            {tr('Cancel', 'ರದ್ದುಗೊಳಿಸಿ')}
                          </button>
                        </span>
                      )}
                    </div>
                  </div>
                </form>

                <div className="space-y-4 lg:col-span-5">
                  <div className="civic-card space-y-3 p-5">
                    <h3 className="text-sm font-bold text-[#0B3423] dark:text-cream-50">
                      {tr('Consent History Log', 'ಒಪ್ಪಿಗೆ ಇತಿಹಾಸ ಲಾಗ್')}
                    </h3>
                    <div className="space-y-2">
                      {consentHistory.map((item, idx) => (
                        <div
                          key={`${item.ts}-${idx}`}
                          className="rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] p-2.5 text-xs dark:border-charcoal-700 dark:bg-charcoal-900"
                        >
                          <div className="text-[10px] font-medium tabular-nums text-charcoal-500">
                            {formatIst(item.ts)}
                          </div>
                          <div className="mt-0.5 text-charcoal-700 dark:text-sage-200">
                            {lang === 'kn' ? item.eventKn || item.eventEn : item.eventEn}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="civic-card space-y-1.5 p-5 text-xs">
                    <h3 className="text-sm font-bold text-[#0B3423] dark:text-cream-50">
                      {tr('Grievance Officer (Demo)', 'ಕುಂದುಕೊರತೆ ಅಧಿಕಾರಿ (ಪ್ರದರ್ಶನ)')}
                    </h3>
                    <p className="leading-relaxed text-charcoal-600 dark:text-sage-300">
                      {tr(
                        'For privacy concerns, anonymisation queries, or dispute escalations in this prototype:',
                        'ಈ ಮಾದರಿಯಲ್ಲಿನ ಗೌಪ್ಯತಾ ಕಾಳಜಿಗಳು, ಅನಾಮಧೇಯ ಪ್ರಶ್ನೆಗಳು ಅಥವಾ ಆಕ್ಷೇಪಣೆ ಮೇಲ್ಮನವಿಗಳಿಗಾಗಿ:'
                      )}
                    </p>
                    <p className="font-mono font-semibold text-[#0B3423] dark:text-marigold-300">
                      grievance.demo@civitrack.local
                    </p>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </PortalShell>
  );
}
