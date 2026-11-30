import { useCallback, useEffect, useState } from 'react';
import {
  ClockAlert,
  FilePlus2,
  FileText,
  IndianRupee,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { StatCard } from '../components/StatCard.tsx';
import { VoiceButton } from '../components/VoiceButton.tsx';
import { useVoiceAssistant } from '../hooks/useVoiceAssistant.ts';
import { useI18n } from '../i18n/LanguageContext.tsx';
import { api } from '../services/api.ts';
import type {
  Customer,
  DashboardData,
  LanguageCode,
  PageId,
  VoiceInterpretResponse,
} from '../types/index.ts';
import { formatDate, formatINR, paiseToRupees } from '../utils/formatters.ts';

interface DashboardProps {
  language: LanguageCode;
  onNavigate: (page: PageId) => void;
  onLaunchVoiceEstimate: (result: VoiceInterpretResponse, transcript: string) => void;
}

export function Dashboard({ language, onNavigate, onLaunchVoiceEstimate }: DashboardProps) {
  const { t } = useI18n();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Voice query results & voice confirmation dialogs
  const [queryResults, setQueryResults] = useState<Customer[] | null>(null);
  const [pendingPayment, setPendingPayment] = useState<{
    customer: Customer;
    amountPaise: number;
    transcript: string;
  } | null>(null);
  const [pendingCredit, setPendingCredit] = useState<{
    customerName: string;
    customerId?: number;
    amountPaise: number;
    dueDate: string;
    description: string;
    transcript: string;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      setError(null);
      const res = await api.getDashboard();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleVoiceResult = useCallback(
    (res: VoiceInterpretResponse, transcript: string) => {
      if (res.parsed.intent === 'ESTIMATE_ADD_ITEMS') {
        onLaunchVoiceEstimate(res, transcript);
        return;
      }

      if (res.parsed.intent === 'QUERY_DUES') {
        setQueryResults(res.duesResults ?? []);
        return;
      }

      if (res.parsed.intent === 'RECORD_PAYMENT' && res.matchedCustomer && res.parsed.amountPaise) {
        setPendingPayment({
          customer: res.matchedCustomer,
          amountPaise: res.parsed.amountPaise,
          transcript,
        });
        return;
      }

      if (res.parsed.intent === 'RECORD_CREDIT' && res.parsed.customerName && res.parsed.amountPaise) {
        setPendingCredit({
          customerName: res.matchedCustomer?.name || res.parsed.customerName,
          customerId: res.matchedCustomer?.id,
          amountPaise: res.parsed.amountPaise,
          dueDate: res.parsed.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
          description: res.parsed.description || transcript,
          transcript,
        });
      }
    },
    [onLaunchVoiceEstimate]
  );

  const voice = useVoiceAssistant(language, handleVoiceResult);

  const confirmVoicePayment = async () => {
    if (!pendingPayment) return;
    setActionBusy(true);
    try {
      const idempotencyKey = `voice-pay-${pendingPayment.customer.id}-${pendingPayment.amountPaise}-${Date.now()}`;
      const res = await api.recordPayment({
        customerId: pendingPayment.customer.id,
        amountPaise: pendingPayment.amountPaise,
        paymentMode: 'cash',
        referenceNote: 'Recorded via voice command',
        idempotencyKey,
        voiceTranscript: pendingPayment.transcript,
      });
      const msg = `Recorded ${formatINR(pendingPayment.amountPaise)} from ${pendingPayment.customer.name}. Remaining balance is ${formatINR(res.customer.outstanding_balance_paise)}.`;
      setToastMsg(msg);
      voice.speak(msg);
      setPendingPayment(null);
      await loadDashboard();
    } catch (err) {
      voice.setError(err instanceof Error ? err.message : 'Payment recording failed');
      setPendingPayment(null);
    } finally {
      setActionBusy(false);
    }
  };

  const confirmVoiceCredit = async () => {
    if (!pendingCredit) return;
    setActionBusy(true);
    try {
      const res = await api.createCreditTransaction({
        customerId: pendingCredit.customerId,
        customerName: pendingCredit.customerName,
        amountPaise: pendingCredit.amountPaise,
        dueDate: pendingCredit.dueDate,
        description: pendingCredit.description,
        voiceTranscript: pendingCredit.transcript,
      });
      const msg = `Saved ${formatINR(pendingCredit.amountPaise)} credit sale for ${res.customer.name}. Total balance is ${formatINR(res.customer.outstanding_balance_paise)}.`;
      setToastMsg(msg);
      voice.speak(msg);
      setPendingCredit(null);
      await loadDashboard();
    } catch (err) {
      voice.setError(err instanceof Error ? err.message : 'Could not save credit sale');
      setPendingCredit(null);
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-28 rounded-xl border border-slate-200 bg-white animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-900">
        <p className="font-semibold">Unable to load shop dashboard</p>
        <p className="mt-1 text-sm">{error}</p>
        <button
          type="button"
          onClick={() => void loadDashboard()}
          className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {toastMsg && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          <span>{toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-xs font-semibold text-emerald-800 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Prominent Microphone & Voice Command Bar */}
      <VoiceButton
        isListening={voice.isListening}
        isProcessing={voice.isProcessing}
        interimText={voice.interimText}
        lastTranscript={voice.lastTranscript}
        lastReply={voice.lastReply}
        error={voice.error}
        voiceStatus={voice.voiceStatus}
        language={language}
        onToggleListening={() => void voice.toggleListening()}
        onSubmitText={(text) => void voice.processTranscript(text, true)}
        onReplaySpeech={(text) => voice.speak(text)}
        suggestions={[
          'Two bundles of Havells 1.5 mm wire, three Crompton ceiling fans, twenty LED bulbs of 9 watts',
          'Ramesh paid 5,000 rupees',
          'Ramesh purchased items worth 14,500 rupees. He will pay next week.',
          'Who owes us money?',
          'Show customers owing more than 10,000',
        ]}
      />

      {/* Voice Query Results Panel (if user asked about dues) */}
      {queryResults !== null && (
        <section className="rounded-xl border border-blue-200 bg-blue-50/50 p-5">
          <div className="flex items-center justify-between gap-4">
            <h3 className="font-display text-base font-bold text-slate-900">
              {t('voice_query_results')} ({queryResults.length})
            </h3>
            <button
              type="button"
              onClick={() => setQueryResults(null)}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              {t('close')}
            </button>
          </div>
          {queryResults.length === 0 ? (
            <p className="mt-2 text-sm text-slate-600">{t('cust_no_customers')}</p>
          ) : (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {queryResults.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{c.name}</div>
                    <div className="text-xs text-slate-500 font-mono-num">{c.phone || '—'}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-num text-sm font-bold text-amber-700">
                      {formatINR(c.outstanding_balance_paise)}
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('collections')}
                      className="text-xs font-semibold text-blue-700 hover:underline"
                    >
                      {t('collect')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 5 Core KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label={t('kpi_sales_today')}
          value={formatINR(data.metrics.salesTodayPaise)}
          subtext={`${data.metrics.estimatesTodayCount} ${t('kpi_estimates_today')}`}
          icon={TrendingUp}
          tone="blue"
        />
        <StatCard
          label={t('kpi_estimates_generated')}
          value={String(data.metrics.estimatesTotalCount)}
          subtext={t('kpi_saved_quotations')}
          icon={FileText}
          tone="neutral"
        />
        <StatCard
          label={t('kpi_pending_dues')}
          value={formatINR(data.metrics.totalPendingDuesPaise)}
          subtext={`${data.customersRequiringCollection.length} ${t('kpi_active_credit')}`}
          icon={ClockAlert}
          tone="orange"
        />
        <StatCard
          label={t('kpi_collected_today')}
          value={formatINR(data.metrics.collectedTodayPaise)}
          subtext={t('kpi_cash_upi')}
          icon={Wallet}
          tone="green"
        />
        <StatCard
          label={t('kpi_total_customers')}
          value={String(data.metrics.totalCustomers)}
          subtext="Manisha Electricals"
          icon={Users}
          tone="neutral"
        />
      </section>

      {/* Large Quick Actions */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('estimates')}
          className="flex h-16 items-center gap-3 rounded-xl bg-blue-700 px-5 text-left text-white transition-colors hover:bg-blue-800"
        >
          <FilePlus2 className="h-6 w-6 shrink-0" />
          <div>
            <div className="font-display text-sm font-bold">{t('qa_create_estimate')}</div>
            <div className="text-xs text-blue-100">{t('qa_create_estimate_sub')}</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('customers')}
          className="flex h-16 items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 text-left text-slate-900 transition-colors hover:bg-slate-50"
        >
          <UserPlus className="h-6 w-6 shrink-0 text-blue-700" />
          <div>
            <div className="font-display text-sm font-bold">{t('qa_add_customer')}</div>
            <div className="text-xs text-slate-500">{t('qa_add_customer_sub')}</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('collections')}
          className="flex h-16 items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 text-left text-slate-900 transition-colors hover:bg-slate-50"
        >
          <IndianRupee className="h-6 w-6 shrink-0 text-emerald-700" />
          <div>
            <div className="font-display text-sm font-bold">{t('qa_record_payment')}</div>
            <div className="text-xs text-slate-500">{t('qa_record_payment_sub')}</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('dues')}
          className="flex h-16 items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 text-left text-slate-900 transition-colors hover:bg-slate-50"
        >
          <ClockAlert className="h-6 w-6 shrink-0 text-amber-600" />
          <div>
            <div className="font-display text-sm font-bold">{t('qa_view_dues')}</div>
            <div className="text-xs text-slate-500">{t('qa_view_dues_sub')}</div>
          </div>
        </button>
      </section>

      {/* Main 3-Panel Operational Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Recent Estimates */}
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-slate-900">{t('recent_estimates')}</h3>
            <button
              type="button"
              onClick={() => onNavigate('estimates')}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              {t('view_all')}
            </button>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {data.recentEstimates.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">{t('no_estimates_yet')}</p>
            ) : (
              data.recentEstimates.map((est) => (
                <div key={est.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">
                      {est.customer_name_snapshot}
                    </div>
                    <div className="text-xs text-slate-500">
                      <span className="font-mono-num">{est.estimate_number}</span> · {est.item_count ?? 0}{' '}
                      items
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num text-sm font-bold text-slate-900">
                      {formatINR(est.grand_total_paise)}
                    </div>
                    <div className="text-xs text-slate-500 capitalize">
                      {est.status.replace(/_/g, ' ')}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Recent Payments */}
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-slate-900">{t('recent_payments')}</h3>
            <button
              type="button"
              onClick={() => onNavigate('collections')}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              {t('view_all')}
            </button>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {data.recentPayments.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">{t('no_payments_yet')}</p>
            ) : (
              data.recentPayments.map((pay) => (
                <div key={pay.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">
                      {pay.customer_name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {formatDate(pay.payment_date)} · {pay.payment_mode.toUpperCase()}
                    </div>
                  </div>
                  <div className="font-mono-num text-sm font-bold text-emerald-700 shrink-0">
                    + {formatINR(pay.amount_paise)}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Customers Requiring Collection */}
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-slate-900">
              {t('customers_requiring_collection')}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('dues')}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              {t('view_all')}
            </button>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {data.customersRequiringCollection.length === 0 ? (
              <p className="py-6 text-center text-sm text-emerald-700">{t('all_settled')}</p>
            ) : (
              data.customersRequiringCollection.map((cust) => (
                <div key={cust.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{cust.name}</div>
                    <div className="text-xs text-slate-500 font-mono-num">
                      {cust.phone || '—'}
                      {cust.next_due_date ? ` · ${formatDate(cust.next_due_date)}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num text-sm font-bold text-amber-700">
                      {formatINR(cust.outstanding_balance_paise)}
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('collections')}
                      className="text-xs font-semibold text-blue-700 hover:underline"
                    >
                      {t('record_pay')}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Confirmation dialog for Voice Payment */}
      <ConfirmDialog
        open={Boolean(pendingPayment)}
        title="Confirm Customer Payment"
        confirmLabel="Confirm & Save Payment"
        tone="success"
        loading={actionBusy}
        onConfirm={() => void confirmVoicePayment()}
        onCancel={() => setPendingPayment(null)}
      >
        {pendingPayment && (
          <div className="space-y-2 rounded-lg bg-slate-50 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">Customer</span>
              <span className="font-semibold text-slate-900">{pendingPayment.customer.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Current Pending Balance</span>
              <span className="font-mono-num font-semibold text-amber-700">
                {formatINR(pendingPayment.customer.outstanding_balance_paise)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Payment Receiving</span>
              <span className="font-mono-num font-bold text-emerald-700">
                {formatINR(pendingPayment.amountPaise)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2">
              <span className="text-slate-700 font-medium">New Remaining Balance</span>
              <span className="font-mono-num font-bold text-slate-900">
                {formatINR(
                  Math.max(
                    0,
                    pendingPayment.customer.outstanding_balance_paise - pendingPayment.amountPaise
                  )
                )}
              </span>
            </div>
          </div>
        )}
      </ConfirmDialog>

      {/* Confirmation dialog for Voice Credit Sale */}
      <ConfirmDialog
        open={Boolean(pendingCredit)}
        title="Confirm Credit Sale Entry"
        confirmLabel="Save Credit Entry"
        tone="primary"
        loading={actionBusy}
        onConfirm={() => void confirmVoiceCredit()}
        onCancel={() => setPendingCredit(null)}
      >
        {pendingCredit && (
          <div className="space-y-2 rounded-lg bg-slate-50 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">Customer</span>
              <span className="font-semibold text-slate-900">
                {pendingCredit.customerName}
                {!pendingCredit.customerId && ' (New Customer)'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Credit Amount</span>
              <span className="font-mono-num font-bold text-amber-700">
                ₹{paiseToRupees(pendingCredit.amountPaise).toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Due Date</span>
              <span className="font-medium text-slate-900">{formatDate(pendingCredit.dueDate)}</span>
            </div>
            <div className="text-xs text-slate-500 pt-1">“{pendingCredit.transcript}”</div>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
