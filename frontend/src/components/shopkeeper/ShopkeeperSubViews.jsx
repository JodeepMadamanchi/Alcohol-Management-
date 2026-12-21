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

function MethodBadge({ method }) {
  const map = {
    'OVSE-App': {
      cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900/60',
      icon: Smartphone,
    },
    'OVSE-PrintQR': {
      cls: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/40 dark:text-teal-200 dark:border-teal-900/60',
      icon: QrCode,
    },
    'Manual-AltID': {
      cls: 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-900/60',
      icon: IdCard,
    },
    None: {
      cls: 'bg-[#F3F2EC] text-charcoal-600 border-[#E5E3DA] dark:bg-charcoal-800 dark:text-sage-300 dark:border-charcoal-700',
      icon: Lock,
    },
  };
  const cfg = map[method] || map.None;
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cfg.cls}`}
    >
      <Icon className="h-3 w-3" />
      {method}
    </span>
  );
}

function OutcomeBadge({ outcome }) {
  const map = {
    Pass: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900/60',
    'Minor Blocked': 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-200 dark:border-red-900/60',
    Mismatch: 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-200 dark:border-red-900/60',
    'Liveness Fail': 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-200 dark:border-red-900/60',
    'Uncertain Retry': 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-900/60',
    'Alt-ID Fallback': 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800',
    'No ID Blocked': 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/40 dark:text-red-200 dark:border-red-900/60',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
        map[outcome] || 'bg-[#F3F2EC] text-charcoal-700 border-[#E5E3DA]'
      }`}
    >
      {outcome}
    </span>
  );
}

function SaleStatusBadge({ status }) {
  const map = {
    Completed: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900/60',
    'Alt ID (Unlinked)': 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800',
    'Flagged (Review)': 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
        map[status] || 'bg-[#F3F2EC] text-charcoal-700 border-[#E5E3DA]'
      }`}
    >
      {status}
    </span>
  );
}

function formatTs(iso) {
  try {
    return new Date(iso).toLocaleString(undefined, {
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
  const split = summary?.methodSplit || { app: 0, printQr: 0, altId: 0 };
  const totalSales = Math.max(1, split.app + split.printQr + split.altId);
  const pctApp = Math.round((split.app / totalSales) * 100);
  const pctPrint = Math.round((split.printQr / totalSales) * 100);
  const pctAlt = Math.max(0, 100 - pctApp - pctPrint);

  const kpis = [
    {
      label: 'Verified Today',
      value: summary?.verifiedToday ?? 0,
      helper: 'Zero-PII pass & fallback checks',
      icon: CheckCircle2,
      accent: true,
    },
    {
      label: 'Minors Blocked',
      value: summary?.minorsBlocked ?? 0,
      helper: 'Under 21 rejected at Step 1',
      icon: ShieldAlert,
    },
    {
      label: 'Mismatches Blocked',
      value: summary?.mismatchesBlocked ?? 0,
      helper: 'Liveness / spoof prevented',
      icon: AlertTriangle,
    },
    {
      label: 'Alt-ID Fallbacks',
      value: summary?.altIdFallbacks ?? 0,
      helper: 'Unlinked manual visual checks',
      icon: IdCard,
    },
    {
      label: 'Photos Stored',
      value: '0 Photos Stored',
      helper: 'All frames purged from RAM',
      icon: Trash2,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50 sm:text-xl">
            Dashboard
          </h2>
          <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
            Zero-PII counter overview for Indiranagar Heritage Spirits (Demo).
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateVerify}
          className="inline-flex items-center gap-2 rounded-full bg-[#0B3423] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#134631] dark:bg-marigold-400 dark:text-charcoal-950"
        >
          Open Verify Customer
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
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider ${
                    k.accent ? 'text-[#C8DBD1]' : 'text-charcoal-500 dark:text-sage-300'
                  }`}
                >
                  {k.label}
                </span>
                <Icon className={`h-4 w-4 shrink-0 ${k.accent ? 'text-marigold-300' : 'text-[#0B3423] dark:text-marigold-300'}`} />
              </div>
              <div
                className={`mt-2 font-extrabold tracking-tight tabular-nums ${
                  String(k.value).length > 8 ? 'text-lg' : 'text-2xl'
                }`}
              >
                {k.value}
              </div>
              <div
                className={`mt-1 text-[11px] ${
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
              Verification Method Split
            </h3>
            <p className="text-xs text-charcoal-500 dark:text-sage-300">
              Aadhaar App QR vs Printed Secure QR vs Physical Alt ID across recorded demo sales.
            </p>
          </div>
          <span className="text-xs font-bold tabular-nums text-[#0B3423] dark:text-marigold-300">
            {split.app + split.printQr + split.altId} Total Sales
          </span>
        </div>

        <div className="mt-4 flex h-3.5 w-full overflow-hidden rounded-full bg-[#EFECE3] dark:bg-charcoal-800">
          {pctApp > 0 && (
            <div
              className="h-full bg-[#0B3423] transition-all"
              style={{ width: `${pctApp}%` }}
              title={`Aadhaar App QR: ${split.app}`}
            />
          )}
          {pctPrint > 0 && (
            <div
              className="h-full bg-[#2D6A4F] transition-all"
              style={{ width: `${pctPrint}%` }}
              title={`Printed Card Secure QR: ${split.printQr}`}
            />
          )}
          {pctAlt > 0 && (
            <div
              className="h-full bg-amber-500 transition-all"
              style={{ width: `${pctAlt}%` }}
              title={`Physical Alt ID: ${split.altId}`}
            />
          )}
        </div>

        <div className="mt-3 grid gap-3 text-xs sm:grid-cols-3">
          <div className="flex items-center justify-between rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3 py-2 dark:border-charcoal-700 dark:bg-charcoal-800/60">
            <span className="inline-flex items-center gap-2 font-semibold text-charcoal-700 dark:text-sage-200">
              <span className="h-2.5 w-2.5 rounded-full bg-[#0B3423]" />
              Aadhaar App QR
            </span>
            <span className="font-bold tabular-nums text-[#0B3423] dark:text-cream-50">
              {split.app} ({pctApp}%)
            </span>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3 py-2 dark:border-charcoal-700 dark:bg-charcoal-800/60">
            <span className="inline-flex items-center gap-2 font-semibold text-charcoal-700 dark:text-sage-200">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2D6A4F]" />
              Printed Secure QR
            </span>
            <span className="font-bold tabular-nums text-[#0B3423] dark:text-cream-50">
              {split.printQr} ({pctPrint}%)
            </span>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3 py-2 dark:border-charcoal-700 dark:bg-charcoal-800/60">
            <span className="inline-flex items-center gap-2 font-semibold text-charcoal-700 dark:text-sage-200">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              Physical Alt ID
            </span>
            <span className="font-bold tabular-nums text-[#0B3423] dark:text-cream-50">
              {split.altId} ({pctAlt}%)
            </span>
          </div>
        </div>
      </div>

      {/* Shared Demo Token Status Card */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E3DA] bg-white px-5 py-4 shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
        <div className="text-xs">
          <div className="font-bold text-[#0B3423] dark:text-cream-50">
            Active Shared Demo Quota Token:{' '}
            <span className="font-mono">{quota?.token || 'CTK-89F2-BLR'}</span>
          </div>
          <p className="mt-0.5 text-charcoal-600 dark:text-sage-300 tabular-nums">
            Daily Remaining: <strong>{formatMl(quota?.daily_remaining ?? 3.0)}</strong> /{' '}
            {formatMl(quota?.daily_cap ?? 6.0)} · Weekly:{' '}
            <strong>{formatMl(quota?.weekly_remaining ?? 9.87)}</strong> /{' '}
            {formatMl(quota?.weekly_cap ?? 18.0)} · Monthly:{' '}
            <strong>{formatMl(quota?.monthly_remaining ?? 25.38)}</strong> /{' '}
            {formatMl(quota?.monthly_cap ?? 60.0)}
          </p>
        </div>
        <button
          type="button"
          onClick={onResetQuota}
          className="rounded-full border border-[#D6D3C8] bg-[#FAF9F5] px-3.5 py-1.5 text-xs font-semibold text-charcoal-700 transition hover:bg-[#EFEEE7] dark:border-charcoal-600 dark:bg-charcoal-800 dark:text-sage-200"
        >
          Reset Demo Quota
        </button>
      </div>
    </div>
  );
}

export function ShopkeeperSalesHistoryView({ sales = [], offlineQueue = [] }) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50 sm:text-xl">
          Sales &amp; History
        </h2>
        <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
          Zero-PII transaction ledger — displays only anonymous quota tokens or unlinked Alt-ID tags. Zero names, DOBs, or ID numbers.
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#E5E3DA] bg-white shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="border-b border-[#E5E3DA] bg-[#FAF9F5] text-[11px] font-bold uppercase tracking-wider text-charcoal-500 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-300">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Ref</th>
              <th className="px-4 py-3">Token</th>
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3">Pack / Volume (ml eq.)</th>
              <th className="px-4 py-3">Status</th>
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
                  {q.token}
                </td>
                <td className="px-4 py-3">
                  <MethodBadge method={q.method} />
                </td>
                <td className="px-4 py-3 text-xs font-extrabold tabular-nums text-[#0B3423] dark:text-cream-50">
                  {q.pack_label || formatMlRaw(q.eqMl)}
                </td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                    Pending Sync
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
                  {s.token}
                  {s.altIdType ? (
                    <span className="ml-1.5 font-sans text-[10px] font-medium text-amber-800 dark:text-amber-300">
                      ({s.altIdType})
                    </span>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  <MethodBadge method={s.method} />
                </td>
                <td className="px-4 py-3 text-xs font-extrabold tabular-nums text-[#0B3423] dark:text-cream-50">
                  {s.pack_label || formatMl(s.units)}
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
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50 sm:text-xl">
          Verification Logs
        </h2>
        <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
          Zero-image terminal audit trail recording outcome categories only — zero photos, IDs, or personal identifiers retained.
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#E5E3DA] bg-white shadow-soft dark:border-charcoal-700 dark:bg-charcoal-900">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="border-b border-[#E5E3DA] bg-[#FAF9F5] text-[11px] font-bold uppercase tracking-wider text-charcoal-500 dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-300">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Terminal ID</th>
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3">Outcome</th>
              <th className="px-4 py-3">Zero-PII Audit Note</th>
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
                <td className="px-4 py-3 text-xs text-charcoal-600 dark:text-sage-300">
                  {l.note}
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
  const cards = [
    {
      title: '1. Karnataka 21+ Policy Enforcement',
      icon: Landmark,
      body: 'This outlet terminal is locked to Karnataka Excise Rule 10(1)(e), Licence Rules 1967 — minimum legal age 21+ (illustrative hackathon demo). Under-21 credentials are blocked immediately before Step 2 or quota lookup.',
    },
    {
      title: '2. Zero-Storage Offline Verification',
      icon: ShieldCheck,
      body: 'Both the Aadhaar App Offline VC and Printed Card Secure QR are verified locally using digital signatures. Only Age Status (21+ / Under 21) and a temporary signed photo enter volatile RAM — and image & canvas buffers are wiped immediately after the 1:1 live check.',
    },
    {
      title: '3. Unified One-Way Salted Hash Token',
      icon: Link2,
      body: 'In RAM, both the Aadhaar App credential and the Printed Card Secure QR resolve through a one-way salted hash into the same anonymous quota token (CTK-89F2-BLR). Switching between phone and card never doubles daily, weekly, or monthly limits.',
    },
    {
      title: '4. Alt-ID Fallback & Non-Unified Quota Trade-off',
      icon: IdCard,
      body: 'When a customer lacks both a phone and a Secure QR card, clerks may visually inspect an original Driving License, Voter ID, or Passport to confirm 21+ status. Because un-scanned physical IDs cannot produce a unified token, cross-shop quotas cannot sync automatically — sales are logged separately as Alt ID (Unlinked) for audit transparency.',
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-extrabold tracking-tight text-[#0B3423] dark:text-cream-50 sm:text-xl">
          Privacy &amp; OVSE Status
        </h2>
        <p className="mt-0.5 text-xs text-charcoal-600 dark:text-sage-300">
          Live zero-storage guarantees and offline credential verification architecture.
        </p>
      </div>

      {/* Live Zero-Storage Counter Bar */}
      <div className="rounded-2xl border border-[#0B3423]/20 bg-[#0B3423] px-5 py-4 text-white shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#C8DBD1]">
            <Database className="h-4 w-4 text-marigold-300" />
            Live Storage Counters
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm font-extrabold tabular-nums">
            <span>Photos Stored: {counters?.photos_stored ?? 0}</span>
            <span className="text-[#6F8F7D]">·</span>
            <span>ID Numbers Stored: {counters?.id_numbers_stored ?? 0}</span>
            <span className="text-[#6F8F7D]">·</span>
            <span>Raw DOBs Stored: {counters?.raw_dobs_stored ?? 0}</span>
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
                <h3 className="text-sm font-extrabold text-[#0B3423] dark:text-cream-50">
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

      <div className="flex items-start gap-2.5 rounded-2xl border border-[#E5E3DA] bg-white p-4 text-xs text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
        <ClipboardList className="mt-0.5 h-4 w-4 shrink-0 text-[#0B3423] dark:text-marigold-300" />
        <span>
          Prototype notice: This screen demonstrates selective-disclosure OVSE verification concepts with simulated hackathon data. No connection exists to UIDAI, DigiLocker, or any government server.
        </span>
      </div>
    </div>
  );
}
