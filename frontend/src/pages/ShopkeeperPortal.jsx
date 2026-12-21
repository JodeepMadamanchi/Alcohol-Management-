import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowLeftRight,
  CheckCircle2,
  ClipboardCheck,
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

import { EventApprovalsView } from '../components/shopkeeper/EventApprovalsView';
import { useEventRequests } from '../context/EventRequestsContext';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'verify', label: 'Verify Customer', icon: ScanFace },
  { id: 'event_approvals', label: 'Event Approvals (Review Demo)', icon: ClipboardCheck },
  { id: 'sales', label: 'Sales & History', icon: ReceiptText },
  { id: 'logs', label: 'Verification Logs', icon: ClipboardList },
  { id: 'privacy', label: 'Privacy & OVSE Status', icon: ShieldCheck },
];

const BANNER_TEXT =
  'Simulated hackathon demo data only · Mock Aadhaar App Offline QR (OVSE) & Secure QR verification · Zero biometric or ID data stored';

export default function ShopkeeperPortal() {
  const location = useLocation();
  const { latestApprovedBoost, terminalDateMode, setTerminalDateMode } = useEventRequests();
  const [tab, setTab] = useState(
    location.state?.initialTab === 'event_approvals' ? 'event_approvals' : 'verify'
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [authorizing, setAuthorizing] = useState(false);
  const [toast, setToast] = useState(null);

  const [ovseState, setOvseState] = useState(null);

  const showToast = useCallback((message, tone = 'success') => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 4800);
    return () => clearTimeout(t);
  }, [toast]);

  const loadState = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/api/shopkeeper/ovse/state');
      setOvseState(data);
    } catch (err) {
      setError(err.message || 'Could not load Shopkeeper OVSE terminal state.');
    } finally {
      setLoading(false);
    }
  }, []);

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

  const handleAuthorizeSale = useCallback(
    async ({ method, units, proxyAlert, altIdType, eventDailyCap, eventRefId }) => {
      setAuthorizing(true);
      setError('');
      try {
        const res = await apiRequest('/api/shopkeeper/ovse/authorize', {
          method: 'POST',
          body: JSON.stringify({
            method,
            units,
            proxy_alert: proxyAlert,
            alt_id_type: altIdType,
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
        const saleRef = res.sale?.ref || 'TXN-SIM';
        if (method === 'Manual-AltID') {
          showToast(
            `Sale ${saleRef} (${Number(units).toFixed(1)} u) logged under Alt ID (Unlinked) · 0 bytes stored.`
          );
        } else if (eventDailyCap) {
          const remaining = Math.max(0, Number(eventDailyCap) - Number(res.quota?.daily_used ?? 0));
          showToast(
            `Sale ${saleRef} (${Number(units).toFixed(1)} u) approved under ${eventRefId} · Event cap remaining: ${remaining.toFixed(1)} u of ${Number(eventDailyCap).toFixed(1)} u.`
          );
        } else {
          showToast(
            `Sale ${saleRef} (${Number(units).toFixed(1)} u) approved via ${method} · Shared quota now ${Number(
              res.quota?.daily_remaining ?? 0
            ).toFixed(1)} u remaining.`
          );
        }
        return true;
      } catch (err) {
        setError(err.message || 'Could not authorize sale.');
        return false;
      } finally {
        setAuthorizing(false);
      }
    },
    [showToast]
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
      showToast('Demo quota for CTK-89F2-BLR reset to 2.5 u daily remaining.');
    } catch (err) {
      setError(err.message || 'Could not reset demo quota.');
    }
  }, [showToast]);

  const citizenSwitcher = (
    <Link
      to="/login"
      className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E5E3DA] bg-[#FAF9F5] px-3 py-1.5 text-[11px] font-semibold text-charcoal-600 transition hover:bg-[#F3F2EC] hover:text-[#0B3423] dark:border-charcoal-700 dark:bg-charcoal-800 dark:text-sage-300 dark:hover:bg-charcoal-700"
    >
      <ArrowLeftRight className="h-3 w-3" />
      Switch to Citizen Portal
    </Link>
  );

  return (
    <PortalShell
      title="Shopkeeper Portal"
      subtitle="Indiranagar Heritage Spirits (Demo) · Indiranagar, Bengaluru, Karnataka · Policy: 21+"
      navItems={NAV_ITEMS}
      activeTab={tab}
      onTabChange={setTab}
      bannerText={BANNER_TEXT}
      sidebarLabel="SHOPKEEPER PORTAL"
      operatorName="Rajesh Kumar (Store Manager)"
      operatorEmail="indiranagar.spirits@civitrack.local"
      footerExtra={citizenSwitcher}
      shopkeeperTheme
    >
      <div className="space-y-5">
        <ErrorBanner message={error} onRetry={loadState} />

        {loading ? (
          <LoadingState label="Initializing zero-storage OVSE terminal..." />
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
              <VerifyCustomerView
                terminalId={ovseState?.terminal_id || 'TRM-IND-01'}
                quota={ovseState?.quota}
                eventBoost={latestApprovedBoost}
                terminalDateMode={terminalDateMode}
                onTerminalDateModeChange={setTerminalDateMode}
                onLogVerification={handleLogVerification}
                onAuthorizeSale={handleAuthorizeSale}
                authorizing={authorizing}
              />
            )}

            {tab === 'event_approvals' && (
              <EventApprovalsView onDecisionToast={(msg) => showToast(msg)} />
            )}

            {tab === 'sales' && (
              <ShopkeeperSalesHistoryView sales={ovseState?.sales_history || []} />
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
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </PortalShell>
  );
}
