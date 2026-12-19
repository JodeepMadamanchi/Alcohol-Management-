import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  History,
  Package,
  ScanLine,
  ShoppingCart,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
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

const NAV_ITEMS = [
  { id: 'verify', label: 'Quick Verify & Sale', icon: ScanLine },
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'history', label: 'Transactions', icon: History },
  { id: 'analytics', label: 'Sales Analytics', icon: BarChart3 },
];

export default function ShopkeeperPortal() {
  const [tab, setTab] = useState('verify');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [inventory, setInventory] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [analytics, setAnalytics] = useState(null);

  // Quick verification & checkout state
  const [civitrackId, setCivitrackId] = useState('CVT-BLR-1001');
  const [verifyUnits, setVerifyUnits] = useState('1');
  const [verifyResult, setVerifyResult] = useState(null);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [lastReceipt, setLastReceipt] = useState(null);
  const [stockDrafts, setStockDrafts] = useState({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [invRes, txnRes, anRes] = await Promise.all([
        apiRequest('/api/shopkeeper/inventory'),
        apiRequest('/api/shopkeeper/transactions?limit=50'),
        apiRequest('/api/shopkeeper/analytics'),
      ]);
      const items = invRes.items || [];
      setInventory(items);
      if (items.length && !selectedProductId) {
        setSelectedProductId(String(items[0].product_id));
      }
      const drafts = {};
      items.forEach((i) => {
        drafts[i.inventory_id] = String(i.quantity);
      });
      setStockDrafts(drafts);
      setTransactions(txnRes.transactions || []);
      setAnalytics(anRes);
    } catch (err) {
      setError(err.message || 'Could not load shopkeeper portal.');
    } finally {
      setLoading(false);
    }
  }, [selectedProductId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setVerifyResult(null);
    try {
      const res = await apiRequest('/api/shopkeeper/verify', {
        method: 'POST',
        body: JSON.stringify({
          civitrack_id: civitrackId.trim().toUpperCase(),
          requested_units: Number(verifyUnits) || 1.0,
        }),
      });
      setVerifyResult(res);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRecordSale = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLastReceipt(null);
    try {
      const res = await apiRequest('/api/shopkeeper/transactions', {
        method: 'POST',
        body: JSON.stringify({
          civitrack_id: civitrackId.trim().toUpperCase(),
          items: [
            {
              product_id: Number(selectedProductId),
              quantity: Number(quantity),
            },
          ],
        }),
      });
      setLastReceipt(res);
      setSuccess(
        res.advisory_flag
          ? `Sale ${res.reference_code} recorded with an advisory warning queued for human review.`
          : `Sale ${res.reference_code} completed and inventory updated.`
      );
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUpdateStock = async (invId) => {
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/api/shopkeeper/inventory/${invId}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity: Number(stockDrafts[invId]) }),
      });
      setSuccess(`Inventory #${invId} updated.`);
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <PortalShell
      title="Shopkeeper Portal"
      subtitle={
        analytics?.shop
          ? `${analytics.shop.name} (${analytics.shop.shop_code}) · ${analytics.shop.zone}`
          : 'Quick verification, transaction processing, inventory & daily analytics'
      }
      navItems={NAV_ITEMS}
      activeTab={tab}
      onTabChange={setTab}
    >
      <div className="space-y-5">
        <ErrorBanner message={error} onRetry={loadAll} />
        <SuccessBanner message={success} onDismiss={() => setSuccess('')} />

        {loading ? (
          <LoadingState />
        ) : (
          <>
            {tab === 'verify' && (
              <div className="grid gap-6 lg:grid-cols-12">
                {/* Prominent Quick Verification Card */}
                <div className="civic-card p-6 lg:col-span-6">
                  <div className="civic-pill mb-3">
                    <ScanLine className="h-3.5 w-3.5 text-forest-700 dark:text-marigold-300" />
                    Primary Counter Action
                  </div>
                  <h2 className="text-xl font-extrabold text-forest-900 dark:text-cream-50">
                    Quick Citizen Verification
                  </h2>
                  <p className="mt-1 text-xs text-charcoal-600 dark:text-sage-300">
                    Checks simulated age &amp; allowance without exposing cross-shop personal history.
                  </p>

                  <form onSubmit={handleVerify} className="mt-5 space-y-4">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        Fictional CiviTrack ID
                      </label>
                      <input
                        type="text"
                        required
                        value={civitrackId}
                        onChange={(e) => setCivitrackId(e.target.value)}
                        placeholder="CVT-BLR-1001"
                        className="w-full rounded-xl border border-sage-200 bg-white px-4 py-2.5 font-mono text-sm dark:border-charcoal-600 dark:bg-charcoal-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">
                        Requested Standard Units
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0.5"
                        required
                        value={verifyUnits}
                        onChange={(e) => setVerifyUnits(e.target.value)}
                        className="w-full rounded-xl border border-sage-200 bg-white px-4 py-2.5 text-sm tabular-nums dark:border-charcoal-600 dark:bg-charcoal-900"
                      />
                    </div>
                    <button type="submit" className="btn-primary w-full py-3">
                      <ScanLine className="h-4 w-4" />
                      Verify Eligibility
                    </button>
                  </form>

                  {verifyResult && (
                    <div className="mt-5 space-y-3 rounded-2xl border border-sage-200 bg-sage-50/70 p-4 dark:border-charcoal-700 dark:bg-charcoal-900">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-bold text-forest-900 dark:text-cream-50">
                          <CheckCircle2 className="h-4 w-4 text-forest-600" />
                          {verifyResult.civitrack_id} ({verifyResult.masked_id_ref})
                        </div>
                        <StatusBadge value={verifyResult.eligible ? 'active' : 'suspended'} />
                      </div>
                      <p className="text-xs text-charcoal-600 dark:text-sage-200">
                        {verifyResult.reason}
                      </p>
                      <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
                        <div className="rounded-xl bg-white p-2 dark:bg-charcoal-800">
                          <div className="text-[10px] text-charcoal-600 dark:text-sage-300">Daily</div>
                          <div className="font-bold">
                            {verifyResult.remaining_allowance.daily_remaining_units} u
                          </div>
                        </div>
                        <div className="rounded-xl bg-white p-2 dark:bg-charcoal-800">
                          <div className="text-[10px] text-charcoal-600 dark:text-sage-300">Weekly</div>
                          <div className="font-bold">
                            {verifyResult.remaining_allowance.weekly_remaining_units} u
                          </div>
                        </div>
                        <div className="rounded-xl bg-white p-2 dark:bg-charcoal-800">
                          <div className="text-[10px] text-charcoal-600 dark:text-sage-300">Monthly</div>
                          <div className="font-bold">
                            {verifyResult.remaining_allowance.monthly_remaining_units} u
                          </div>
                        </div>
                      </div>
                      {verifyResult.advisory_warning && (
                        <div className="flex items-start gap-2 rounded-xl bg-marigold-300/20 p-3 text-xs text-forest-900 dark:text-marigold-300">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>
                            <strong>Advisory (Non-Blocking):</strong>{' '}
                            {verifyResult.advisory_warning.summary}
                          </span>
                        </div>
                      )}
                      <p className="text-[10px] text-charcoal-600/80 dark:text-sage-300/70">
                        {verifyResult.privacy_note}
                      </p>
                    </div>
                  )}
                </div>

                {/* Record Transaction Card */}
                <div className="civic-card p-6 lg:col-span-6">
                  <div className="civic-pill mb-3">
                    <ShoppingCart className="h-3.5 w-3.5 text-forest-700 dark:text-marigold-300" />
                    Simulated Checkout
                  </div>
                  <h2 className="text-xl font-extrabold text-forest-900 dark:text-cream-50">
                    Process Purchase
                  </h2>
                  <p className="mt-1 text-xs text-charcoal-600 dark:text-sage-300">
                    Totals calculated server-side. Risk flags are advisory only and never auto-block.
                  </p>

                  <form onSubmit={handleRecordSale} className="mt-5 space-y-4">
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Product</label>
                      <select
                        required
                        value={selectedProductId}
                        onChange={(e) => setSelectedProductId(e.target.value)}
                        className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2.5 text-sm dark:border-charcoal-600 dark:bg-charcoal-900"
                      >
                        {inventory.map((item) => (
                          <option key={item.product_id} value={item.product_id}>
                            {item.name} — {item.standard_units} u · ₹{item.unit_price_inr} (stock:{' '}
                            {item.quantity})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold">Quantity</label>
                      <input
                        type="number"
                        min="1"
                        max="20"
                        required
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        className="w-full rounded-xl border border-sage-200 bg-white px-4 py-2.5 text-sm tabular-nums dark:border-charcoal-600 dark:bg-charcoal-900"
                      />
                    </div>
                    <button type="submit" className="btn-primary w-full py-3">
                      Record Sale for {civitrackId || 'Citizen'}
                    </button>
                  </form>

                  {lastReceipt && (
                    <div className="mt-5 rounded-2xl border border-sage-200 bg-sage-50/70 p-4 text-xs dark:border-charcoal-700 dark:bg-charcoal-900">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold">{lastReceipt.reference_code}</span>
                        <StatusBadge value={lastReceipt.status} />
                      </div>
                      <div className="mt-2 tabular-nums text-charcoal-600 dark:text-sage-200">
                        {lastReceipt.total_units} std units · {lastReceipt.total_volume_ml} ml · ₹
                        {lastReceipt.total_amount_inr}
                      </div>
                      {lastReceipt.advisory_flag && (
                        <p className="mt-2 rounded-lg bg-marigold-300/20 p-2 text-forest-900 dark:text-marigold-300">
                          {lastReceipt.advisory_flag.explanation_summary}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'inventory' && (
              <div className="civic-card overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="border-b border-sage-200 bg-sage-50/70 text-[11px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Std Units</th>
                      <th className="px-4 py-3">Price</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Stock</th>
                      <th className="px-4 py-3">Update</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                    {inventory.map((item) => (
                      <tr key={item.inventory_id}>
                        <td className="px-4 py-3 font-medium">
                          {item.name}
                          <div className="font-mono text-[10px] text-charcoal-600 dark:text-sage-300">
                            {item.sku}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs capitalize">{item.category}</td>
                        <td className="px-4 py-3 text-xs tabular-nums">{item.standard_units}</td>
                        <td className="px-4 py-3 text-xs tabular-nums">₹{item.unit_price_inr}</td>
                        <td className="px-4 py-3">
                          <StatusBadge value={item.low_stock ? 'under_review' : 'active'} />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            min="0"
                            value={stockDrafts[item.inventory_id] ?? ''}
                            onChange={(e) =>
                              setStockDrafts((prev) => ({
                                ...prev,
                                [item.inventory_id]: e.target.value,
                              }))
                            }
                            className="w-20 rounded-lg border border-sage-200 bg-white px-2 py-1 text-xs tabular-nums dark:border-charcoal-600 dark:bg-charcoal-900"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => handleUpdateStock(item.inventory_id)}
                            className="btn-secondary px-3 py-1 text-xs"
                          >
                            Save
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'history' && (
              <>
                {transactions.length === 0 ? (
                  <EmptyState title="No shop transactions recorded yet" />
                ) : (
                  <div className="civic-card overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-sm">
                      <thead className="border-b border-sage-200 bg-sage-50/70 text-[11px] uppercase tracking-wider text-charcoal-600 dark:border-charcoal-700 dark:bg-charcoal-900 dark:text-sage-300">
                        <tr>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Reference</th>
                          <th className="px-4 py-3">Masked ID</th>
                          <th className="px-4 py-3">Units</th>
                          <th className="px-4 py-3">Amount</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sage-200/70 dark:divide-charcoal-700">
                        {transactions.map((t) => (
                          <tr key={t.id}>
                            <td className="px-4 py-3 text-xs tabular-nums">
                              {new Date(t.occurred_at).toLocaleString()}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs">{t.reference_code}</td>
                            <td className="px-4 py-3 font-mono text-xs">{t.masked_id_ref}</td>
                            <td className="px-4 py-3 text-xs font-bold tabular-nums">{t.total_units}</td>
                            <td className="px-4 py-3 text-xs tabular-nums">₹{t.total_amount_inr}</td>
                            <td className="px-4 py-3">
                              <StatusBadge value={t.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}

            {tab === 'analytics' && analytics && (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard
                    accent
                    label="24h Sales"
                    value={analytics.summary_24h.transactions}
                    helper={`${analytics.summary_24h.total_units} std units`}
                    icon={BarChart3}
                  />
                  <StatCard
                    label="24h Revenue"
                    value={`₹${analytics.summary_24h.revenue_inr}`}
                    helper="Simulated demo totals"
                  />
                  <StatCard
                    label="Advisory Warnings"
                    value={analytics.summary_24h.flagged_warnings}
                    helper="Last 24 hours"
                    icon={AlertTriangle}
                  />
                  <StatCard
                    label="Low Stock Items"
                    value={analytics.low_stock_items}
                    helper="At or below reorder threshold"
                    icon={Package}
                  />
                </div>

                <div className="civic-card p-6">
                  <h2 className="mb-4 text-base font-bold text-forest-900 dark:text-cream-50">
                    14-Day Shop Sales Trend (Units)
                  </h2>
                  <div className="h-[280px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={analytics.daily_series || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#C7D6CA" opacity={0.45} />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Area
                          type="monotone"
                          dataKey="units"
                          stroke="#2D6A4F"
                          fill="#40916C"
                          fillOpacity={0.22}
                          strokeWidth={2}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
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
