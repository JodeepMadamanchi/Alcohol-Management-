import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  CheckCircle2,
  ClipboardList,
  LayoutDashboard,
  ReceiptText,
  ScanFace,
  ShieldCheck,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { PortalShell } from '../components/layout/PortalShell';
import { ErrorBanner, LoadingState } from '../components/ui/StateViews';
import { VerifyCustomerView } from '../components/shopkeeper/VerifyCustomerView';
import {
  ShopkeeperDashboardView,
  ShopkeeperPrivacyStatusView,
  ShopkeeperSalesHistoryView,
  ShopkeeperVerificationLogsView,
} from '../components/shopkeeper/ShopkeeperSubViews';
import { useEventRequests } from '../context/EventRequestsContext';
import { DemoDateControl } from '../components/ui/DemoDateControl';
import { translatePackText, useLanguage } from '../i18n';
import { formatMl, formatMlRaw, unitsToMl } from '../utils/volumeDisplay';

const OFFLINE_QUEUE_KEY = 'civitrack_offline_queue_v1';

const NAV_ITEMS_DEF = [
  { id: 'dashboard', key: 'sk.dashboard', icon: LayoutDashboard },
  { id: 'verify', key: 'sk.verify', icon: ScanFace },
  { id: 'sales', key: 'sk.sales', icon: ReceiptText },
  { id: 'logs', key: 'sk.logs', icon: ClipboardList },
  { id: 'privacy', key: 'sk.privacy', icon: ShieldCheck },
];

function readInitialOfflineQueue() {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function buildOfflineIdempotencyKey(activeDemoDate) {
  const datePart = String(activeDemoDate || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `OFF-SIM-${datePart}-${rand}`;
}

export default function ShopkeeperPortal() {
  const { lang, t, tr } = useLanguage();
  const {
    activeDemoDate,
    latestApprovedBoost,
    terminalDateMode,
    setTerminalDateMode,
    syncDailyUsed,
  } = useEventRequests();

  const navItems = useMemo(
    () => NAV_ITEMS_DEF.map((item) => ({ id: item.id, label: t(item.key), icon: item.icon })),
    [t]
  );

  const [tab, setTab] = useState('verify');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [authorizing, setAuthorizing] = useState(false);
  const [toast, setToast] = useState(null);

  const [ovseState, setOvseState] = useState(null);

  // Offline Queue (Part 3)
  const [offlineMode, setOfflineMode] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState(() => readInitialOfflineQueue());
  const [syncStatus, setSyncStatus] = useState('idle'); // 'idle' | 'syncing' | 'synced'
  const [lastSyncBanner, setLastSyncBanner] = useState(null);
  const syncInFlightRef = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(offlineQueue));
    } catch {
      // Ignore restricted storage
    }
  }, [offlineQueue]);

  const showToast = useCallback((message, tone = 'success') => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadState = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/api/shopkeeper/ovse/state');
      setOvseState(data);
      if (data?.quota?.daily_used !== undefined) {
        syncDailyUsed(data.quota.daily_used);
      }
    } catch (err) {
      setError(err.message || tr('Could not load Shopkeeper OVSE terminal state.', 'ಅಂಗಡಿಯವರ OVSE ಟರ್ಮಿನಲ್ ಸ್ಥಿತಿಯನ್ನು ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.'));
    } finally {
      setLoading(false);
    }
  }, [syncDailyUsed, tr]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const handleLogVerification = useCallback(async ({ method, outcome, note }) => {
    try {
      const res = await apiRequest('/api/shopkeeper/ovse/logs', {
        method: 'POST',
        body: JSON.stringify({ method, outcome, note }),
      });
      setOvseState((prev) =>
        prev
          ? {
              ...prev,
              summary: res.summary,
              zero_storage_counters: res.zero_storage_counters,
              verification_logs: [res.entry, ...(prev.verification_logs || [])].slice(0, 150),
            }
          : prev
      );
    } catch {
      // Non-blocking audit log write
    }
  }, []);

  const queuedMlTotal = useMemo(
    () =>
      offlineQueue
        .filter((item) => item.method !== 'Manual-AltID')
        .reduce((sum, item) => sum + Number(item.eqMl || 0), 0),
    [offlineQueue]
  );

  const handleSyncOfflineQueue = useCallback(async () => {
    if (syncInFlightRef.current || offlineQueue.length === 0) return;
    syncInFlightRef.current = true;
    setSyncStatus('syncing');
    setLastSyncBanner(null);
    const snapshot = [...offlineQueue];

    try {
      await new Promise((resolve) => setTimeout(resolve, 950));
      let syncedCount = 0;
      let duplicateSkipped = 0;
      let flaggedCount = 0;
      let lastRes = null;

      for (const receipt of snapshot) {
        try {
          const res = await apiRequest('/api/shopkeeper/ovse/authorize', {
            method: 'POST',
            body: JSON.stringify({
              method: receipt.method,
              units: receipt.units,
              proxy_alert: receipt.proxyAlert,
              alt_id_type: receipt.altIdType,
              pack_label: receipt.pack_label,
              active_demo_date: receipt.active_demo_date || activeDemoDate,
              offline_sync: true,
              idempotency_key: receipt.idempotency_key,
              queued_at: receipt.timestamp,
              ...(receipt.eventDailyCap
                ? { event_daily_cap: receipt.eventDailyCap, event_ref_id: receipt.eventRefId }
                : {}),
            }),
          });
          lastRes = res;
          if (res?.duplicate_skipped) {
            duplicateSkipped += 1;
          } else {
            syncedCount += 1;
            if (res?.flagged_overage || res?.sale?.status === 'Flagged (Review)') {
              flaggedCount += 1;
            }
          }
        } catch (err) {
          setError(err.message || tr('One or more queued receipts failed to sync.', 'ಒಂದು ಅಥವಾ ಹೆಚ್ಚು ಕ್ಯೂ ರಸೀದಿಗಳು ಸಿಂಕ್ ಆಗಲು ವಿಫಲವಾಗಿವೆ.'));
        }
      }

      if (lastRes?.quota) {
        setOvseState((prev) => ({
          ...prev,
          quota: lastRes.quota,
          summary: lastRes.summary,
          sales_history: lastRes.sales_history,
          verification_logs: lastRes.verification_logs,
          zero_storage_counters: lastRes.zero_storage_counters,
        }));
        syncDailyUsed(lastRes.quota.daily_used);
      } else {
        await loadState();
      }

      setOfflineQueue([]);
      setSyncStatus('synced');
      const bannerMsg =
        flaggedCount > 0
          ? tr(
              `Back Online — Synced ${syncedCount} sale(s) · No duplicates (${flaggedCount} flagged for Govt Admin review).`,
              `ಮತ್ತೆ ಆನ್‌ಲೈನ್ — ${syncedCount} ಮಾರಾಟ(ಗಳು) ಸಿಂಕ್ ಆಗಿವೆ · ಯಾವುದೇ ನಕಲು ಇಲ್ಲ (${flaggedCount} ಸರ್ಕಾರಿ ಆಡಳಿತ ಪರಿಶೀಲನೆಗೆ ಗುರುತಿಸಲಾಗಿದೆ).`
            )
          : duplicateSkipped > 0
            ? tr(
                `Back Online — Synced ${syncedCount} sale(s) · ${duplicateSkipped} duplicate(s) safely skipped.`,
                `ಮತ್ತೆ ಆನ್‌ಲೈನ್ — ${syncedCount} ಮಾರಾಟ(ಗಳು) ಸಿಂಕ್ ಆಗಿವೆ · ${duplicateSkipped} ನಕಲು(ಗಳು) ಸುರಕ್ಷಿತವಾಗಿ ಬಿಟ್ಟುಬಿಡಲಾಗಿದೆ.`
              )
            : tr(
                `Back Online — Synced ${syncedCount} sale(s) · No duplicates.`,
                `ಮತ್ತೆ ಆನ್‌ಲೈನ್ — ${syncedCount} ಮಾರಾಟ(ಗಳು) ಸಿಂಕ್ ಆಗಿವೆ · ಯಾವುದೇ ನಕಲು ಇಲ್ಲ.`
              );
      setLastSyncBanner({ count: syncedCount, flaggedCount, message: bannerMsg });
      showToast(bannerMsg);
    } finally {
      syncInFlightRef.current = false;
    }
  }, [offlineQueue, activeDemoDate, loadState, showToast, syncDailyUsed, tr]);

  const handleToggleOfflineMode = useCallback(
    (nextOffline) => {
      setOfflineMode(nextOffline);
      if (!nextOffline && offlineQueue.length > 0) {
        handleSyncOfflineQueue();
      }
      if (nextOffline) {
        setLastSyncBanner(null);
      }
    },
    [offlineQueue.length, handleSyncOfflineQueue]
  );

  const handleAuthorizeSale = useCallback(
    async ({ method, units, eqMl, packLabel, proxyAlert, altIdType, eventDailyCap, eventRefId }) => {
      setAuthorizing(true);
      setError('');

      // Offline post-verification safe queueing
      if (offlineMode) {
        const key = buildOfflineIdempotencyKey(activeDemoDate);
        const nowIso = new Date().toISOString();
        const queuedReceipt = {
          idempotency_key: key,
          method,
          units,
          eqMl: Number(eqMl || unitsToMl(units)),
          pack_label: packLabel || formatMl(units),
          token: method === 'Manual-AltID' ? 'Unlinked' : ovseState?.quota?.token || 'CTK-89F2-BLR',
          timestamp: nowIso,
          active_demo_date: activeDemoDate,
          status: 'pending_sync',
          proxyAlert: Boolean(proxyAlert),
          altIdType: altIdType || null,
          eventDailyCap: eventDailyCap || null,
          eventRefId: eventRefId || null,
        };
        setOfflineQueue((prev) => [queuedReceipt, ...prev]);
        const localizedPack = translatePackText(queuedReceipt.pack_label, lang);
        showToast(
          tr(
            `Saved Offline · ${key} (${localizedPack}) queued for sync — 0 PII stored.`,
            `ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ · ${key} (${localizedPack}) ಸಿಂಕ್‌ಗೆ ಸಿದ್ಧ — 0 PII ಸಂಗ್ರಹ.`
          )
        );
        setAuthorizing(false);
        return true;
      }

      try {
        const res = await apiRequest('/api/shopkeeper/ovse/authorize', {
          method: 'POST',
          body: JSON.stringify({
            method,
            units,
            proxy_alert: proxyAlert,
            alt_id_type: altIdType,
            pack_label: packLabel || formatMl(units),
            active_demo_date: activeDemoDate,
            ...(eventDailyCap ? { event_daily_cap: eventDailyCap, event_ref_id: eventRefId } : {}),
          }),
        });
        setOvseState((prev) => ({
          ...prev,
          quota: res.quota,
          summary: res.summary,
          sales_history: res.sales_history,
          verification_logs: res.verification_logs,
          zero_storage_counters: res.zero_storage_counters,
        }));
        if (res?.quota?.daily_used !== undefined) {
          syncDailyUsed(res.quota.daily_used);
        }
        const saleRef = res.sale?.ref || 'TXN-SIM';
        const simTimeNote = res.sale?.counter_time_note ? ` · ${res.sale.counter_time_note}` : '';
        const volText = translatePackText(packLabel || formatMl(units), lang);
        if (method === 'Manual-AltID') {
          showToast(
            tr(
              `Sale ${saleRef} (${volText}) logged under Alt ID (Unlinked) · 0 bytes stored${simTimeNote}.`,
              `ಮಾರಾಟ ${saleRef} (${volText}) ಪರ್ಯಾಯ ID (ಜೋಡಣೆ ಇಲ್ಲ) ಅಡಿಯಲ್ಲಿ ದಾಖಲಾಗಿದೆ · 0 ಬೈಟ್ಸ್ ಸಂಗ್ರಹ${simTimeNote}.`
            )
          );
        } else if (eventDailyCap) {
          const remainingMl = Math.max(
            0,
            unitsToMl(eventDailyCap) - unitsToMl(res.quota?.daily_used ?? 0)
          );
          showToast(
            tr(
              `Sale ${saleRef} (${volText}) approved under ${eventRefId} · Event cap remaining: ${formatMlRaw(remainingMl)} of ${formatMl(eventDailyCap)}${simTimeNote}.`,
              `ಮಾರಾಟ ${saleRef} (${volText}) ${eventRefId} ಅಡಿಯಲ್ಲಿ ಅನುಮೋದಿಸಲಾಗಿದೆ · ಉಳಿದ ಈವೆಂಟ್ ಮಿತಿ: ${formatMl(eventDailyCap)} ರಲ್ಲಿ ${formatMlRaw(remainingMl)}${simTimeNote}.`
            )
          );
        } else {
          showToast(
            tr(
              `Sale ${saleRef} (${volText}) approved via ${method} · Shared quota now ${formatMl(
                res.quota?.daily_remaining ?? 0
              )} remaining${simTimeNote}.`,
              `ಮಾರಾಟ ${saleRef} (${volText}) ${method} ಮೂಲಕ ಅನುಮೋದಿಸಲಾಗಿದೆ · ಉಳಿದ ಹಂಚಿದ ಮಿತಿ: ${formatMl(
                res.quota?.daily_remaining ?? 0
              )}${simTimeNote}.`
            )
          );
        }
        return true;
      } catch (err) {
        setError(err.message || tr('Could not authorize sale.', 'ಮಾರಾಟ ಅನುಮೋದಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.'));
        return false;
      } finally {
        setAuthorizing(false);
      }
    },
    [offlineMode, activeDemoDate, ovseState?.quota?.token, showToast, syncDailyUsed, lang, tr]
  );

  const handleResetQuota = useCallback(async () => {
    try {
      const res = await apiRequest('/api/shopkeeper/ovse/reset-quota', {
        method: 'POST',
      });
      setOvseState((prev) =>
        prev
          ? {
              ...prev,
              quota: res.quota,
              summary: res.summary,
            }
          : prev
      );
      if (res?.quota?.daily_used !== undefined) {
        syncDailyUsed(res.quota.daily_used);
      }
      showToast(
        tr(
          'Demo quota for CTK-89F2-BLR reset to 90 ml daily remaining (296 ml weekly left).',
          'CTK-89F2-BLR ಡೆಮೊ ಕೋಟಾವನ್ನು 90 ml ದೈನಂದಿನ ಉಳಿದ ಮಿತಿಗೆ ಮರುಹೊಂದಿಸಲಾಗಿದೆ (296 ml ಸಾಪ್ತಾಹಿಕ ಬಾಕಿ).'
        )
      );
    } catch (err) {
      setError(err.message || tr('Could not reset demo quota.', 'ಡೆಮೊ ಕೋಟಾ ಮರುಹೊಂದಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.'));
    }
  }, [showToast, syncDailyUsed, tr]);

  const citizenSwitcher = (
    <Link
      to="/login"
      className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3 py-1.5 text-[11px] font-semibold text-charcoal-600 transition hover:bg-[#F3F2EC] hover:text-[#0B3423] dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-300 dark:hover:bg-charcoal-700"
    >
      <ArrowLeftRight className="h-3 w-3" />
      {t('nav.switchCitizen')}
    </Link>
  );

  return (
    <PortalShell
      title={t('portal.shopkeeper')}
      subtitle={tr(
        'Indiranagar Heritage Spirits (Demo) · Indiranagar, Bengaluru, Karnataka · Policy: 21+',
        'ಇಂದಿರಾನಗರ ಹೆರಿಟೇಜ್ ಸ್ಪಿರಿಟ್ಸ್ (ಡೆಮೊ) · ಇಂದಿರಾನಗರ, ಬೆಂಗಳೂರು, ಕರ್ನಾಟಕ · ನೀತಿ: 21+'
      )}
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
      bannerText={t('app.shopkeeperBanner')}
      sidebarLabel={t('portal.shopkeeper').toUpperCase()}
      operatorName={tr('Rajesh Kumar (Store Manager)', 'ರಾಜೇಶ್ ಕುಮಾರ್ (ಮಳಿಗೆ ವ್ಯವಸ್ಥಾಪಕ)')}
      operatorEmail="indiranagar.spirits@civitrack.local"
      footerExtra={citizenSwitcher}
      shopkeeperTheme
    >
      <div className="space-y-5">
        <ErrorBanner message={error} onRetry={loadState} />

        {loading ? (
          <LoadingState label={tr('Initializing zero-storage OVSE terminal...', 'ಶೂನ್ಯ-ಸಂಗ್ರಹ OVSE ಟರ್ಮಿನಲ್ ಪ್ರಾರಂಭಿಸಲಾಗುತ್ತಿದೆ...')} />
        ) : (
          <>
            {tab === 'dashboard' && (
              <ShopkeeperDashboardView
                summary={ovseState?.summary}
                quota={ovseState?.quota}
                onNavigateVerify={() => setTab('verify')}
                onResetQuota={handleResetQuota}
              />
            )}

            {tab === 'verify' && (
              <div className="space-y-4">
                <DemoDateControl compact />
                <VerifyCustomerView
                  terminalId={ovseState?.terminal_id || 'TRM-IND-01'}
                  quota={ovseState?.quota}
                  eventBoost={latestApprovedBoost}
                  terminalDateMode={terminalDateMode}
                  onTerminalDateModeChange={setTerminalDateMode}
                  onLogVerification={handleLogVerification}
                  onAuthorizeSale={handleAuthorizeSale}
                  authorizing={authorizing}
                  offlineMode={offlineMode}
                  onToggleOfflineMode={handleToggleOfflineMode}
                  offlineQueue={offlineQueue}
                  queuedMlTotal={queuedMlTotal}
                  syncStatus={syncStatus}
                  lastSyncBanner={lastSyncBanner}
                  onDismissSyncBanner={() => setLastSyncBanner(null)}
                  onSyncNow={handleSyncOfflineQueue}
                />
              </div>
            )}

            {tab === 'sales' && (
              <ShopkeeperSalesHistoryView
                sales={ovseState?.sales_history || []}
                offlineQueue={offlineQueue}
              />
            )}

            {tab === 'logs' && (
              <ShopkeeperVerificationLogsView logs={ovseState?.verification_logs || []} />
            )}

            {tab === 'privacy' && (
              <ShopkeeperPrivacyStatusView
                counters={
                  ovseState?.zero_storage_counters || {
                    photos_stored: 0,
                    id_numbers_stored: 0,
                    raw_dobs_stored: 0,
                  }
                }
              />
            )}
          </>
        )}
      </div>

      {/* Confirmation Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex max-w-md items-start gap-2.5 rounded-2xl border border-[#0B3423]/20 bg-[#0B3423] px-4 py-3 text-xs font-semibold text-white shadow-elevated"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
          <span className="leading-relaxed">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-1 rounded-full p-0.5 text-sage-200 hover:bg-white/10 hover:text-white"
            aria-label={tr('Dismiss notification', 'ಅಧಿಸೂಚನೆ ಮುಚ್ಚಿ')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </PortalShell>
  );
}
