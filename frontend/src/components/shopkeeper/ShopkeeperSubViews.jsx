import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Database,
  IdCard,
  Landmark,
  Link2,
  Lock,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { formatMl, formatMlRaw } from '../../utils/volumeDisplay';
import { translateBackendMessage, translatePackText, useLanguage } from '../../i18n';

function MethodBadge({ method }) {
  const { tr } = useLanguage();
  const map = {
    'OVSE-App': {
      cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900/60',
      icon: Smartphone,
      label: tr('OVSE-App', 'OVSE-ಆಪ್'),
    },
    'OVSE-PrintQR': {
      cls: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/40 dark:text-teal-200 dark:border-teal-900/60',
      icon: QrCode,
      label: tr('OVSE-PrintQR', 'OVSE-ಪ್ರಿಂಟ್ QR'),
    },
    'Manual-AltID': {
      cls: 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-900/60',
      icon: IdCard,
      label: tr('Manual-AltID', 'ಪರ್ಯಾಯ ID (ಹಸ್ತಚಾಲಿತ)'),
    },
    None: {
      cls: 'bg-[#F3F2EC] text-charcoal-600 border-[#E5E3DA] dark:bg-charcoal-800 dark:text-sage-300 dark:border-charcoal-700',
      icon: Lock,
      label: tr('None', 'ಯಾವುದೂ ಇಲ್ಲ'),
    },
  };
  const cfg = map[method] || map.None;
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-snug whitespace-normal break-words ${cfg.cls}`}
    >
      <Icon className="h-3 w-3 shrink-0" />
      {cfg.label}
    </span>
  );
}

function OutcomeBadge({ outcome }) {
  const { tr } = useLanguage();
  const map = {
    Pass: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900/60',
    'Minor Blocked': 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-200 dark:border-red-900/60',
    Mismatch: 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-200 dark:border-red-900/60',
    'Liveness Fail': 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-200 dark:border-red-900/60',
    'Uncertain Retry': 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-900/60',
    'Alt-ID Fallback': 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800',
    'No ID Blocked': 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-200 dark:border-red-900/60',
  };
  const labelMap = {
    Pass: tr('Pass', 'ಯಶಸ್ವಿ'),
    'Minor Blocked': tr('Minor Blocked', 'ಅಪ್ರಾಪ್ತ ನಿರ್ಬಂಧಿತ'),
    Mismatch: tr('Mismatch', 'ಹೊಂದಿಕೆಯಾಗಿಲ್ಲ'),
    'Liveness Fail': tr('Liveness Fail', 'ಲೈವ್‌ನೆಸ್ ವಿಫಲ'),
    'Uncertain Retry': tr('Uncertain Retry', 'ಅಸ್ಪಷ್ಟ — ಮರುಪ್ರಯತ್ನ'),
    'Alt-ID Fallback': tr('Alt-ID Fallback', 'ಪರ್ಯಾಯ ID ಬಳಕೆ'),
    'No ID Blocked': tr('No ID Blocked', 'ID ಇಲ್ಲ — ನಿರ್ಬಂಧಿತ'),
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-snug whitespace-normal break-words ${
        map[outcome] || 'bg-[#F3F2EC] text-charcoal-700 border-[#E5E3DA]'
      }`}
    >
      {labelMap[outcome] || outcome}
    </span>
  );
}

function SaleStatusBadge({ status }) {
  const { tr } = useLanguage();
  const map = {
    Completed: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900/60',
    'Alt ID (Unlinked)': 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800',
    'Flagged (Review)': 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800',
  };
  const labelMap = {
    Completed: tr('Completed', 'ಪೂರ್ಣಗೊಂಡಿದೆ'),
    'Alt ID (Unlinked)': tr('Alt ID (Unlinked)', 'ಪರ್ಯಾಯ ID (ಜೋಡಣೆ ಇಲ್ಲ)'),
    'Flagged (Review)': tr('Flagged (Review)', 'ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸಲಾಗಿದೆ'),
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-snug whitespace-normal break-words ${
        map[status] || 'bg-[#F3F2EC] text-charcoal-700 border-[#E5E3DA]'
      }`}
    >
      {labelMap[status] || status}
    </span>
  );
}

function translateAltIdShort(label, tr) {
  if (label === 'Driving License' || label === 'Driving Licence') return tr('Driving License', 'ಚಾಲನಾ ಪರವಾನಗಿ');
  if (label === 'Voter ID' || label === 'Voter ID (EPIC)') return tr('Voter ID', 'ಮತದಾರರ ಗುರುತಿನ ಚೀಟಿ');
  if (label === 'Passport') return tr('Passport', 'ಪಾಸ್‌ಪೋರ್ಟ್');
  return label;
}

function formatTs(iso) {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function ShopkeeperDashboardView({ summary, quota, onNavigateVerify, onResetQuota }) {
  const { tr } = useLanguage();
  const split = summary?.methodSplit || { app: 0, printQr: 0, altId: 0 };
  const totalSales = Math.max(1, split.app + split.printQr + split.altId);
  const pctApp = Math.round((split.app / totalSales) * 100);
  const pctPrint = Math.round((split.printQr / totalSales) * 100);
  const pctAlt = Math.max(0, 100 - pctApp - pctPrint);

  const kpis = [
    {
      label: tr('Verified Today', 'ಇಂದು ಪರಿಶೀಲಿಸಿದವು'),
      value: summary?.verifiedToday ?? 0,
      helper: tr('Zero-PII pass & fallback checks', 'ಶೂನ್ಯ-PII ಯಶಸ್ವಿ ಮತ್ತು ಪರ್ಯಾಯ ಪರಿಶೀಲನೆಗಳು'),
      icon: CheckCircle2,
      accent: true,
    },
    {
      label: tr('Minors Blocked', 'ನಿರ್ಬಂಧಿಸಿದ ಅಪ್ರಾಪ್ತರು'),
      value: summary?.minorsBlocked ?? 0,
      helper: tr('Under 21 rejected at Step 1', 'ಹಂತ 1 ರಲ್ಲಿ 21 ವರ್ಷದೊಳಗಿನವರ ತಿರಸ್ಕಾರ'),
      icon: ShieldAlert,
    },
    {
      label: tr('Mismatches Blocked', 'ನಿರ್ಬಂಧಿಸಿದ ಹೊಂದಾಣಿಕೆ ದೋಷಗಳು'),
      value: summary?.mismatchesBlocked ?? 0,
      helper: tr('Liveness / spoof prevented', 'ಲೈವ್‌ನೆಸ್ / ಸ್ಪೂಫ್ ತಡೆಯಲಾಗಿದೆ'),
      icon: AlertTriangle,
    },
    {
      label: tr('Alt-ID Fallbacks', 'ಪರ್ಯಾಯ ID ಬಳಕೆಗಳು'),
      value: summary?.altIdFallbacks ?? 0,
      helper: tr('Unlinked manual visual checks', 'ಜೋಡಣೆ ಇಲ್ಲದ ದೃಶ್ಯ ಪರಿಶೀಲನೆಗಳು'),
      icon: IdCard,
    },
    {
      label: tr('Photos Stored', 'ಸಂಗ್ರಹಿಸಿದ ಫೋಟೋಗಳು'),
      value: tr('0 Photos Stored', '0 ಫೋಟೋಗಳು ಸಂಗ್ರಹ'),
      helper: tr('All frames purged from RAM', 'ಎಲ್ಲಾ ಫ್ರೇಮ್‌ಗಳನ್ನು RAM ನಿಂದ ಅಳಿಸಲಾಗಿದೆ'),
      icon: Trash2,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50 sm:text-xl">
            {tr('Dashboard', 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್')}
          </h2>
          <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
            {tr(
              'Zero-PII counter overview for Indiranagar Heritage Spirits (Demo).',
              'ಇಂದಿರಾನಗರ ಹೆರಿಟೇಜ್ ಸ್ಪಿರಿಟ್ಸ್ (ಡೆಮೊ) ಗಾಗಿ ಶೂನ್ಯ-PII ಕೌಂಟರ್ ಅವಲೋಕನ.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateVerify}
          className="inline-flex items-center gap-2 rounded-full bg-[#0B3423] px-4 py-2 text-xs font-bold leading-snug text-white whitespace-normal break-words transition hover:bg-[#134631] dark:bg-marigold-400 dark:text-charcoal-950"
        >
          {tr('Open Verify Customer', 'ಗ್ರಾಹಕರ ಪರಿಶೀಲನೆ ತೆರೆಯಿರಿ')}
        </button>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div
              key={k.label}
              className={`rounded-2xl border p-4 shadow-soft ${
                k.accent
                  ? 'border-[#0B3423] bg-[#0B3423] text-white'
                  : 'border-[#E5E3DA] bg-white text-[#0B3423] dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-cream-50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider leading-snug break-words ${
                    k.accent ? 'text-[#C8DBD1]' : 'text-charcoal-500 dark:text-sage-300'
                  }`}
                >
                  {k.label}
                </span>
                <Icon className={`h-4 w-4 shrink-0 ${k.accent ? 'text-marigold-300' : 'text-[#0B3423] dark:text-marigold-300'}`} />
              </div>
              <div
                className={`mt-2 font-extrabold tracking-tight leading-snug tabular-nums ${
                  String(k.value).length > 8 ? 'text-lg' : 'text-2xl'
                }`}
              >
                {k.value}
              </div>
              <div
                className={`mt-1 text-[11px] leading-snug ${
                  k.accent ? 'text-[#C8DBD1]/90' : 'text-charcoal-500 dark:text-sage-300/80'
                }`}
              >
                {k.helper}
              </div>
            </div>
          );
        })}
      </div>

      {/* Method Split Bar */}
      <div className="rounded-2xl border border-[#E5E3DA] bg-white p-5 shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-[#0B3423] dark:text-cream-50">
              {tr('Verification Method Split', 'ಪರಿಶೀಲನಾ ವಿಧಾನದ ವಿಭಜನೆ')}
            </h3>
            <p className="text-xs text-charcoal-500 dark:text-sage-300">
              {tr(
                'Aadhaar App QR vs Printed Secure QR vs Physical Alt ID across recorded demo sales.',
                'ದಾಖಲಾದ ಡೆಮೊ ಮಾರಾಟಗಳಲ್ಲಿ ಆಧಾರ್ ಆಪ್ QR, ಪ್ರಿಂಟ್ ಸೆಕ್ಯೂರ್ QR ಮತ್ತು ಭೌತಿಕ ಪರ್ಯಾಯ ID ಹಂಚಿಕೆ.'
              )}
            </p>
          </div>
          <span className="text-xs font-bold tabular-nums text-[#0B3423] dark:text-marigold-300">
            {split.app + split.printQr + split.altId} {tr('Total Sales', 'ಒಟ್ಟು ಮಾರಾಟ')}
          </span>
        </div>

        <div className="mt-4 flex h-3.5 w-full overflow-hidden rounded-full bg-[#EFECE3] dark:bg-charcoal-800">
          {pctApp > 0 && (
            <div
              className="h-full bg-[#0B3423] transition-all"
              style={{ width: `${pctApp}%` }}
              title={`${tr('Aadhaar App QR', 'ಆಧಾರ್ ಆಪ್ QR')}: ${split.app}`}
            />
          )}
          {pctPrint > 0 && (
            <div
              className="h-full bg-[#2D6A4F] transition-all"
              style={{ width: `${pctPrint}%` }}
              title={`${tr('Printed Card Secure QR', 'ಪ್ರಿಂಟ್ ಕಾರ್ಡ್ ಸೆಕ್ಯೂರ್ QR')}: ${split.printQr}`}
            />
          )}
          {pctAlt > 0 && (
            <div
              className="h-full bg-amber-500 transition-all"
              style={{ width: `${pctAlt}%` }}
              title={`${tr('Physical Alt ID', 'ಭೌತಿಕ ಪರ್ಯಾಯ ID')}: ${split.altId}`}
            />
          )}
        </div>

        <div className="mt-3 grid gap-3 text-xs sm:grid-cols-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3 py-2 dark:border-charcoal-700 dark:bg-charcoal-800/60">
            <span className="inline-flex items-center gap-2 font-semibold text-charcoal-700 dark:text-sage-200">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#0B3423]" />
              {tr('Aadhaar App QR', 'ಆಧಾರ್ ಆಪ್ QR')}
            </span>
            <span className="font-bold tabular-nums text-[#0B3423] dark:text-cream-50">
              {split.app} ({pctApp}%)
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3 py-2 dark:border-charcoal-700 dark:bg-charcoal-800/60">
            <span className="inline-flex items-center gap-2 font-semibold text-charcoal-700 dark:text-sage-200">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#2D6A4F]" />
              {tr('Printed Secure QR', 'ಪ್ರಿಂಟ್ ಸೆಕ್ಯೂರ್ QR')}
            </span>
            <span className="font-bold tabular-nums text-[#0B3423] dark:text-cream-50">
              {split.printQr} ({pctPrint}%)
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3 py-2 dark:border-charcoal-700 dark:bg-charcoal-800/60">
            <span className="inline-flex items-center gap-2 font-semibold text-charcoal-700 dark:text-sage-200">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" />
              {tr('Physical Alt ID', 'ಭೌತಿಕ ಪರ್ಯಾಯ ID')}
            </span>
            <span className="font-bold tabular-nums text-[#0B3423] dark:text-cream-50">
              {split.altId} ({pctAlt}%)
            </span>
          </div>
        </div>
      </div>

      {/* Shared Demo Token Status Card */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E3DA] bg-white px-5 py-4 shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
        <div className="text-xs leading-relaxed">
          <div className="font-bold text-[#0B3423] dark:text-cream-50">
            {tr('Active Shared Demo Quota Token:', 'ಸಕ್ರಿಯ ಹಂಚಿದ ಡೆಮೊ ಕೋಟಾ ಟೋಕನ್:')}{' '}
            <span className="font-mono">{quota?.token || 'CTK-89F2-BLR'}</span>
          </div>
          <p className="mt-0.5 text-charcoal-600 tabular-nums dark:text-sage-300">
            {tr('Daily Remaining:', 'ದೈನಂದಿನ ಉಳಿದ ಮಿತಿ:')}{' '}
            <strong>{formatMl(quota?.daily_remaining ?? 3.0)}</strong> /{' '}
            {formatMl(quota?.daily_cap ?? 6.0)} · {tr('Weekly:', 'ಸಾಪ್ತಾಹಿಕ:')}{' '}
            <strong>{formatMl(quota?.weekly_remaining ?? 9.87)}</strong> /{' '}
            {formatMl(quota?.weekly_cap ?? 18.0)} · {tr('Monthly:', 'ಮಾಸಿಕ:')}{' '}
            <strong>{formatMl(quota?.monthly_remaining ?? 25.38)}</strong> /{' '}
            {formatMl(quota?.monthly_cap ?? 60.0)}
          </p>
        </div>
        <button
          type="button"
          onClick={onResetQuota}
          className="rounded-full border border-[#D6D3C8] bg-[#FAF9F5] px-3.5 py-1.5 text-xs font-semibold leading-snug text-charcoal-700 whitespace-normal break-words transition hover:bg-[#EFEEE7] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200"
        >
          {tr('Reset Demo Quota', 'ಡೆಮೊ ಕೋಟಾ ಮರುಹೊಂದಿಸಿ')}
        </button>
      </div>
    </div>
  );
}

export function ShopkeeperSalesHistoryView({ sales = [], offlineQueue = [] }) {
  const { lang, tr } = useLanguage();
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50 sm:text-xl">
          {tr('Sales & History', 'ಮಾರಾಟ ಮತ್ತು ಇತಿಹಾಸ')}
        </h2>
        <p className="mt-0.5 text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
          {tr(
            'Zero-PII transaction ledger — displays only anonymous quota tokens or unlinked Alt-ID tags. Zero names, DOBs, or ID numbers.',
            'ಶೂನ್ಯ-PII ವಹಿವಾಟು ಲೆಡ್ಜರ್ — ಕೇವಲ ಅನಾಮಧೇಯ ಕೋಟಾ ಟೋಕನ್ ಅಥವಾ ಜೋಡಣೆ ಇಲ್ಲದ ಪರ್ಯಾಯ ID ಟ್ಯಾಗ್‌ಗಳನ್ನು ಮಾತ್ರ ತೋರಿಸುತ್ತದೆ. ಯಾವುದೇ ಹೆಸರು, ಜನ್ಮ ದಿನಾಂಕ ಅಥವಾ ID ಸಂಖ್ಯೆಗಳಿಲ್ಲ.'
          )}
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#E5E3DA] bg-white shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="border-b border-[#E5E3DA] bg-[#FAF9F5] text-[11px] font-bold uppercase tracking-wider text-charcoal-500 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-300">
            <tr>
              <th className="px-4 py-3 whitespace-normal break-words">{tr('Date', 'ದಿನಾಂಕ')}</th>
              <th className="px-4 py-3 whitespace-normal break-words">{tr('Ref', 'ಉಲ್ಲೇಖ')}</th>
              <th className="px-4 py-3 whitespace-normal break-words">{tr('Token', 'ಟೋಕನ್')}</th>
              <th className="px-4 py-3 whitespace-normal break-words">{tr('Method', 'ವಿಧಾನ')}</th>
              <th className="px-4 py-3 whitespace-normal break-words">{tr('Pack / Volume (ml eq.)', 'ಪ್ಯಾಕ್ / ಪ್ರಮಾಣ (ml ಸಮಾನ)')}</th>
              <th className="px-4 py-3 whitespace-normal break-words">{tr('Status', 'ಸ್ಥಿತಿ')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFECE3] dark:divide-charcoal-700">
            {offlineQueue.map((q) => (
              <tr key={q.idempotency_key} className="bg-amber-50/50 dark:bg-amber-950/20">
                <td className="px-4 py-3 text-xs tabular-nums text-charcoal-600 dark:text-sage-300">
                  {formatTs(q.timestamp)}
                </td>
                <td className="px-4 py-3 font-mono text-xs font-semibold text-amber-950 dark:text-amber-200">
                  {q.idempotency_key}
                </td>
                <td className="px-4 py-3 font-mono text-xs font-semibold text-charcoal-700 dark:text-sage-200">
                  {q.token === 'Unlinked' ? tr('Unlinked', 'ಜೋಡಣೆ ಇಲ್ಲ') : q.token}
                </td>
                <td className="px-4 py-3">
                  <MethodBadge method={q.method} />
                </td>
                <td className="px-4 py-3 text-xs font-extrabold tabular-nums text-[#0B3423] dark:text-cream-50">
                  {translatePackText(q.pack_label || formatMlRaw(q.eqMl), lang)}
                </td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold leading-snug text-amber-900 whitespace-normal break-words">
                    {tr('Pending Sync', 'ಸಿಂಕ್‌ಗೆ ಬಾಕಿ')}
                  </span>
                </td>
              </tr>
            ))}
            {sales.map((s) => (
              <tr key={s.id} className="hover:bg-[#FAF9F5]/70 dark:hover:bg-charcoal-800/40">
                <td className="px-4 py-3 text-xs tabular-nums text-charcoal-600 dark:text-sage-300">
                  {formatTs(s.timestamp)}
                </td>
                <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0B3423] dark:text-cream-50">
                  {s.ref}
                </td>
                <td className="px-4 py-3 font-mono text-xs font-semibold text-charcoal-700 dark:text-sage-200">
                  {s.token === 'Unlinked' ? tr('Unlinked', 'ಜೋಡಣೆ ಇಲ್ಲ') : s.token}
                  {s.altIdType ? (
                    <span className="ml-1.5 font-sans text-[10px] font-medium text-amber-800 dark:text-amber-300">
                      ({translateAltIdShort(s.altIdType, tr)})
                    </span>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  <MethodBadge method={s.method} />
                </td>
                <td className="px-4 py-3 text-xs font-extrabold tabular-nums text-[#0B3423] dark:text-cream-50">
                  {translatePackText(s.pack_label || formatMl(s.units), lang)}
                </td>
                <td className="px-4 py-3">
                  <SaleStatusBadge status={s.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ShopkeeperVerificationLogsView({ logs = [] }) {
  const { lang, tr } = useLanguage();
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50 sm:text-xl">
          {tr('Verification Logs', 'ಪರಿಶೀಲನಾ ಲಾಗ್‌ಗಳು')}
        </h2>
        <p className="mt-0.5 text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
          {tr(
            'Zero-image terminal audit trail recording outcome categories only — zero photos, IDs, or personal identifiers retained.',
            'ಕೇವಲ ಫಲಿತಾಂಶ ವಿಭಾಗಗಳನ್ನು ದಾಖಲಿಸುವ ಶೂನ್ಯ-ಚಿತ್ರ ಟರ್ಮಿನಲ್ ಆಡಿಟ್ ಲಾಗ್ — ಯಾವುದೇ ಫೋಟೋಗಳು, ID ಗಳು ಅಥವಾ ವೈಯಕ್ತಿಕ ಗುರುತುಗಳು ಉಳಿಯುವುದಿಲ್ಲ.'
          )}
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#E5E3DA] bg-white shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="border-b border-[#E5E3DA] bg-[#FAF9F5] text-[11px] font-bold uppercase tracking-wider text-charcoal-500 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-300">
            <tr>
              <th className="px-4 py-3 whitespace-normal break-words">{tr('Timestamp', 'ಸಮಯ')}</th>
              <th className="px-4 py-3 whitespace-normal break-words">{tr('Terminal ID', 'ಟರ್ಮಿನಲ್ ID')}</th>
              <th className="px-4 py-3 whitespace-normal break-words">{tr('Method', 'ವಿಧಾನ')}</th>
              <th className="px-4 py-3 whitespace-normal break-words">{tr('Outcome', 'ಫಲಿತಾಂಶ')}</th>
              <th className="px-4 py-3 whitespace-normal break-words">{tr('Zero-PII Audit Note', 'ಶೂನ್ಯ-PII ಆಡಿಟ್ ಟಿಪ್ಪಣಿ')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFECE3] dark:divide-charcoal-700">
            {logs.map((l) => (
              <tr key={l.id} className="hover:bg-[#FAF9F5]/70 dark:hover:bg-charcoal-800/40">
                <td className="px-4 py-3 text-xs tabular-nums text-charcoal-600 dark:text-sage-300">
                  {formatTs(l.timestamp)}
                </td>
                <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0B3423] dark:text-cream-50">
                  {l.terminalId}
                </td>
                <td className="px-4 py-3">
                  <MethodBadge method={l.method} />
                </td>
                <td className="px-4 py-3">
                  <OutcomeBadge outcome={l.outcome} />
                </td>
                <td className="px-4 py-3 text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                  {translateBackendMessage(l.note, lang)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ShopkeeperPrivacyStatusView({ counters }) {
  const { tr } = useLanguage();
  const cards = [
    {
      title: tr('1. Karnataka 21+ Policy Enforcement', '1. ಕರ್ನಾಟಕ 21+ ನೀತಿ ಜಾರಿ'),
      icon: Landmark,
      body: tr(
        'This outlet terminal is locked to Karnataka Excise Rule 10(1)(e), Licence Rules 1967 — minimum legal age 21+ (illustrative demo). Under-21 credentials are blocked immediately before Step 2 or quota lookup.',
        'ಈ ಮಳಿಗೆಯ ಟರ್ಮಿನಲ್ ಕರ್ನಾಟಕ ಅಬಕಾರಿ ನಿಯಮ 10(1)(e), ಪರವಾನಗಿ ನಿಯಮಗಳು 1967 — ಕನಿಷ್ಠ ಕಾನೂನು ವಯಸ್ಸು 21+ (ಮಾದರಿ ಡೆಮೊ) ಗೆ ಬದ್ಧವಾಗಿದೆ. 21 ವರ್ಷಕ್ಕಿಂತ ಕಡಿಮೆ ವಯಸ್ಸಿನವರನ್ನು ಹಂತ 2 ಅಥವಾ ಕೋಟಾ ಪರಿಶೀಲನೆಗೆ ಮುಂಚೆಯೇ ನಿರ್ಬಂಧಿಸಲಾಗುತ್ತದೆ.'
      ),
    },
    {
      title: tr('2. Zero-Storage Offline Verification', '2. ಶೂನ್ಯ-ಸಂಗ್ರಹ ಆಫ್‌ಲೈನ್ ಪರಿಶೀಲನೆ'),
      icon: ShieldCheck,
      body: tr(
        'Both the Aadhaar App Offline VC and Printed Card Secure QR are verified locally using digital signatures. Only Age Status (21+ / Under 21) and a temporary signed photo enter volatile RAM — and image & canvas buffers are wiped immediately after the 1:1 live check.',
        'ಆಧಾರ್ ಆಪ್ ಆಫ್‌ಲೈನ್ VC ಮತ್ತು ಪ್ರಿಂಟ್ ಕಾರ್ಡ್ ಸೆಕ್ಯೂರ್ QR ಎರಡನ್ನೂ ಡಿಜಿಟಲ್ ಸಹಿಯ ಮೂಲಕ ಸ್ಥಳೀಯವಾಗಿಯೇ ಪರಿಶೀಲಿಸಲಾಗುತ್ತದೆ. ಕೇವಲ ವಯಸ್ಸಿನ ಸ್ಥಿತಿ (21+ / 21 ಕ್ಕಿಂತ ಕಡಿಮೆ) ಮತ್ತು ತಾತ್ಕಾಲಿಕ ಸಹಿ ಮಾಡಿದ ಫೋಟೋ RAM ಗೆ ಬರುತ್ತವೆ — 1:1 ಲೈವ್ ಪರಿಶೀಲನೆಯ ನಂತರ ತಕ್ಷಣ ಅಳಿಸಲಾಗುತ್ತದೆ.'
      ),
    },
    {
      title: tr('3. Unified One-Way Salted Hash Token', '3. ಏಕೀಕೃತ ಒನ್-ವೇ ಸಾಲ್ಟೆಡ್ ಹ್ಯಾಶ್ ಟೋಕನ್'),
      icon: Link2,
      body: tr(
        'In RAM, both the Aadhaar App credential and the Printed Card Secure QR resolve through a one-way salted hash into the same anonymous quota token (CTK-89F2-BLR). Switching between phone and card never doubles daily, weekly, or monthly limits.',
        'RAM ನಲ್ಲಿ ಆಧಾರ್ ಆಪ್ ಮತ್ತು ಪ್ರಿಂಟ್ ಕಾರ್ಡ್ ಸೆಕ್ಯೂರ್ QR ಎರಡೂ ಒನ್-ವೇ ಸಾಲ್ಟೆಡ್ ಹ್ಯಾಶ್ ಮೂಲಕ ಒಂದೇ ಅನಾಮಧೇಯ ಕೋಟಾ ಟೋಕನ್ (CTK-89F2-BLR) ಗೆ ಜೋಡಣೆಯಾಗುತ್ತವೆ. ಫೋನ್ ಮತ್ತು ಕಾರ್ಡ್ ನಡುವೆ ಬದಲಾಯಿಸುವುದರಿಂದ ಮಿತಿ ದ್ವಿಗುಣವಾಗುವುದಿಲ್ಲ.'
      ),
    },
    {
      title: tr('4. Alt-ID Fallback & Non-Unified Quota Trade-off', '4. ಪರ್ಯಾಯ ID ಮತ್ತು ಏಕೀಕೃತವಲ್ಲದ ಮಿತಿಯ ವಿವರ'),
      icon: IdCard,
      body: tr(
        'When a customer lacks both a phone and a Secure QR card, clerks may visually inspect an original Driving License, Voter ID, or Passport to confirm 21+ status. Because un-scanned physical IDs cannot produce a unified token, cross-shop quotas cannot sync automatically — sales are logged separately as Alt ID (Unlinked) for audit transparency.',
        'ಗ್ರಾಹಕರ ಬಳಿ ಫೋನ್ ಅಥವಾ ಸೆಕ್ಯೂರ್ QR ಕಾರ್ಡ್ ಇಲ್ಲದಿದ್ದಾಗ, ಸಿಬ್ಬಂದಿ ಮೂಲ ಚಾಲನಾ ಪರವಾನಗಿ, ಮತದಾರರ ID ಅಥವಾ ಪಾಸ್‌ಪೋರ್ಟ್ ಅನ್ನು ದೃಶ್ಯವಾಗಿ ಪರಿಶೀಲಿಸಿ 21+ ದೃಢೀಕರಿಸಬಹುದು. ಸ್ಕ್ಯಾನ್ ಮಾಡದ ಭೌತಿಕ ID ಗಳು ಏಕೀಕೃತ ಟೋಕನ್ ನೀಡದ ಕಾರಣ, ಮಾರಾಟವನ್ನು ಆಡಿಟ್ ಪಾರದರ್ಶಕತೆಗಾಗಿ ಪರ್ಯಾಯ ID (ಜೋಡಣೆ ಇಲ್ಲ) ಎಂದು ಪ್ರತ್ಯೇಕವಾಗಿ ದಾಖಲಿಸಲಾಗುತ್ತದೆ.'
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50 sm:text-xl">
          {tr('Privacy & OVSE Status', 'ಗೌಪ್ಯತೆ ಮತ್ತು OVSE ಸ್ಥಿತಿ')}
        </h2>
        <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
          {tr(
            'Live zero-storage guarantees and offline credential verification architecture.',
            'ಲೈವ್ ಶೂನ್ಯ-ಸಂಗ್ರಹ ಖಾತರಿಗಳು ಮತ್ತು ಆಫ್‌ಲೈನ್ ಗುರುತಿನ ಪರಿಶೀಲನಾ ವಿನ್ಯಾಸ.'
          )}
        </p>
      </div>

      {/* Live Zero-Storage Counter Bar */}
      <div className="rounded-2xl border border-[#0B3423]/20 bg-[#0B3423] px-5 py-4 text-white shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#C8DBD1]">
            <Database className="h-4 w-4 shrink-0 text-marigold-300" />
            {tr('Live Storage Counters', 'ಲೈವ್ ಸಂಗ್ರಹ ಕೌಂಟರ್‌ಗಳು')}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm font-extrabold tabular-nums">
            <span>{tr('Photos Stored:', 'ಸಂಗ್ರಹಿಸಿದ ಫೋಟೋಗಳು:')} {counters?.photos_stored ?? 0}</span>
            <span className="text-[#6F8F7D]">·</span>
            <span>{tr('ID Numbers Stored:', 'ಸಂಗ್ರಹಿಸಿದ ID ಸಂಖ್ಯೆಗಳು:')} {counters?.id_numbers_stored ?? 0}</span>
            <span className="text-[#6F8F7D]">·</span>
            <span>{tr('Raw DOBs Stored:', 'ಸಂಗ್ರಹಿಸಿದ ಜನ್ಮ ದಿನಾಂಕಗಳು:')} {counters?.raw_dobs_stored ?? 0}</span>
          </div>
        </div>
      </div>

      {/* 4 Clean Architecture Summary Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.title}
              className="rounded-2xl border border-[#E5E3DA] bg-white p-5 shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900"
            >
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F2] text-[#0B3423] dark:bg-charcoal-800 dark:text-marigold-300">
                  <Icon className="h-4 w-4" />
                </span>
                <h3 className="text-sm font-extrabold leading-snug text-[#0B3423] dark:text-cream-50">
                  {c.title}
                </h3>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-charcoal-600 dark:text-sage-300">
                {c.body}
              </p>
            </div>
          );
        })}
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-[#E5E3DA] bg-white p-4 text-xs leading-relaxed text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
        <ClipboardList className="mt-0.5 h-4 w-4 shrink-0 text-[#0B3423] dark:text-marigold-300" />
        <span>
          {tr(
            'Prototype notice: This screen demonstrates selective-disclosure OVSE verification concepts with simulated demo data. No connection exists to UIDAI, DigiLocker, or any government server.',
            'ಮೂಲಮಾದರಿ ಸೂಚನೆ: ಈ ಪರದೆಯು ಸಿಮ್ಯುಲೇಟೆಡ್ ಡೆಮೊ ಡೇಟಾದೊಂದಿಗೆ ಆಯ್ದ-ಮಾಹಿತಿ OVSE ಪರಿಶೀಲನಾ ಪರಿಕಲ್ಪನೆಯನ್ನು ಪ್ರದರ್ಶಿಸುತ್ತದೆ. UIDAI, DigiLocker ಅಥವಾ ಯಾವುದೇ ಸರ್ಕಾರಿ ಸರ್ವರ್‌ಗೆ ಯಾವುದೇ ಸಂಪರ್ಕವಿಲ್ಲ.'
          )}
        </span>
      </div>
    </div>
  );
}
