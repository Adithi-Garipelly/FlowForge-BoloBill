import { useCallback, useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, Package, Store, Wallet } from 'lucide-react';
import { StatCard } from '../components/StatCard.tsx';
import { useI18n } from '../i18n/LanguageContext.tsx';
import { api } from '../services/api.ts';
import type { BusinessSettings, Customer } from '../types/index.ts';
import { formatINR } from '../utils/formatters.ts';

export function Reports() {
  const { t } = useI18n();
  const [reports, setReports] = useState<{
    totals: {
      total_estimates_value_paise: number;
      total_estimates_count: number;
      total_collected_paise: number;
      total_outstanding_paise: number;
      low_stock_count: number;
    };
    categoryBreakdown: Array<{
      category: string;
      product_count: number;
      total_stock: number;
      inventory_value_paise: number;
    }>;
    paymentModeBreakdown: Array<{
      payment_mode: string;
      tx_count: number;
      total_paise: number;
    }>;
    topCustomers: Customer[];
  } | null>(null);

  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [repRes, setRes] = await Promise.all([api.getReports(), api.getSettings()]);
    setReports(repRes);
    setSettings(setRes.settings);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await api.updateSettings(settings);
      setSettings(res.settings);
      setSavedBanner('Business profile saved.');
    } finally {
      setSaving(false);
    }
  };

  if (!reports || !settings) {
    return <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t('rep_cumulative_estimates')}
          value={formatINR(reports.totals.total_estimates_value_paise)}
          subtext={`${reports.totals.total_estimates_count}`}
          icon={BarChart3}
          tone="blue"
        />
        <StatCard
          label={t('rep_total_collected')}
          value={formatINR(reports.totals.total_collected_paise)}
          subtext={t('kpi_cash_upi')}
          icon={Wallet}
          tone="green"
        />
        <StatCard
          label={t('rep_total_outstanding')}
          value={formatINR(reports.totals.total_outstanding_paise)}
          subtext={t('cust_pending_due')}
          icon={CheckCircle2}
          tone="orange"
        />
        <StatCard
          label={t('rep_low_stock')}
          value={String(reports.totals.low_stock_count)}
          subtext="Qty <= 10"
          icon={Package}
          tone="neutral"
        />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Category Inventory Breakdown */}
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4">
            <h3 className="font-display text-base font-bold text-slate-900">
              {t('rep_inventory_value')}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">SKUs</th>
                  <th className="px-4 py-3 text-right">Stock Units</th>
                  <th className="px-4 py-3 text-right">Catalogue Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reports.categoryBreakdown.map((row) => (
                  <tr key={row.category}>
                    <td className="px-4 py-3 font-medium text-slate-900">{row.category}</td>
                    <td className="px-4 py-3 text-right font-mono-num text-slate-600">
                      {row.product_count}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num text-slate-600">
                      {row.total_stock}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-bold text-slate-900">
                      {formatINR(row.inventory_value_paise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Payment Modes & Top Customers */}
        <section className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="font-display text-base font-bold text-slate-900">
              {t('rep_collections_mode')}
            </h3>
            <div className="mt-4 space-y-3">
              {reports.paymentModeBreakdown.map((m) => (
                <div key={m.payment_mode} className="flex items-center justify-between text-sm">
                  <span className="font-medium uppercase text-slate-700">
                    {m.payment_mode.replace('_', ' ')} ({m.tx_count})
                  </span>
                  <span className="font-mono-num font-bold text-emerald-700">
                    {formatINR(m.total_paise)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="font-display text-base font-bold text-slate-900">
              {t('rep_top_customers')}
            </h3>
            <div className="mt-3 divide-y divide-slate-100">
              {reports.topCustomers.slice(0, 5).map((c) => (
                <div key={c.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="font-medium text-slate-900">{c.name}</span>
                  <span className="font-mono-num font-semibold text-slate-700">
                    {formatINR(c.total_purchases_paise)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Business & Shop Vertical Extensibility Settings */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2.5">
          <Store className="h-5 w-5 text-blue-700" />
          <h3 className="font-display text-lg font-bold text-slate-900">
            {t('rep_shop_settings_title')}
          </h3>
        </div>
        <p className="mt-1 text-sm text-slate-600">{t('rep_shop_settings_sub')}</p>

        {savedBanner && (
          <div className="mt-3 rounded-lg bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
            {savedBanner}
          </div>
        )}

        <form onSubmit={handleSaveSettings} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="text-xs font-semibold text-slate-700">{t('rep_shop_name')}</label>
            <input
              value={settings.shop_name}
              onChange={(e) => setSettings({ ...settings, shop_name: e.target.value })}
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">{t('rep_shop_vertical')}</label>
            <select
              value={settings.business_type}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  business_type: e.target.value as BusinessSettings['business_type'],
                })
              }
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="electrical">Electrical Shop</option>
              <option value="hardware">Hardware Shop</option>
              <option value="plumbing">Plumbing Supplies</option>
              <option value="paint">Paint & Coatings</option>
              <option value="tiles">Tiles & Sanitary</option>
              <option value="general">General Retail</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">{t('rep_phone')}</label>
            <input
              value={settings.phone}
              onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">{t('rep_address')}</label>
            <input
              value={settings.address}
              onChange={(e) => setSettings({ ...settings, address: e.target.value })}
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">{t('rep_city')}</label>
            <input
              value={settings.city}
              onChange={(e) => setSettings({ ...settings, city: e.target.value })}
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">{t('rep_state')}</label>
            <input
              value={settings.state}
              onChange={(e) => setSettings({ ...settings, state: e.target.value })}
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700">{t('rep_owner_pin')}</label>
            <input
              type="password"
              value={settings.owner_pin ?? ''}
              onChange={(e) => setSettings({ ...settings, owner_pin: e.target.value })}
              placeholder="••••"
              className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {saving ? t('saving') : t('rep_save_settings')}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
