import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BellPlus,
  CalendarPlus,
  MessageCircle,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { CustomerCard } from '../components/CustomerCard.tsx';
import { VoiceButton } from '../components/VoiceButton.tsx';
import { VoiceDictateButton } from '../components/VoiceInputButton.tsx';
import { useVoiceAssistant } from '../hooks/useVoiceAssistant.ts';
import { useI18n } from '../i18n/LanguageContext.tsx';
import { api } from '../services/api.ts';
import type {
  BusinessSettings,
  CreditTransaction,
  Customer,
  Estimate,
  LanguageCode,
  Payment,
  VoiceInterpretResponse,
} from '../types/index.ts';
import { downloadReminderIcs } from '../utils/calendar.ts';
import { formatDate, formatINR, paiseToRupees, rupeesToPaise } from '../utils/formatters.ts';
import { buildReminderWhatsAppText, openWhatsAppChat } from '../utils/whatsapp.ts';

interface CustomersProps {
  language: LanguageCode;
  onGoToCollections: (customer: Customer) => void;
  onRemindersChanged?: () => void;
}

export function Customers({ language, onGoToCollections, onRemindersChanged }: CustomersProps) {
  const { t } = useI18n();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [addOpen, setAddOpen] = useState(false);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cNotes, setCNotes] = useState('');

  // Unified Credit (Has to Pay) / Debit (Paid to Us) Modal
  const [entryOpen, setEntryOpen] = useState(false);
  const [entryType, setEntryType] = useState<'credit' | 'debit'>('credit');
  const [entryCustomerId, setEntryCustomerId] = useState('');
  const [entryAmountRupees, setEntryAmountRupees] = useState('');
  const [entryDescription, setEntryDescription] = useState('');
  const [entryPaymentMode, setEntryPaymentMode] = useState<'cash' | 'upi' | 'bank_transfer' | 'cheque'>('cash');
  const [entryReminderDays, setEntryReminderDays] = useState(7);
  const [entryRemindAt, setEntryRemindAt] = useState(() => {
    const d = new Date(Date.now() + 7 * 86400000);
    return `${d.toISOString().slice(0, 10)}T10:00`;
  });

  const [detailCustomer, setDetailCustomer] = useState<{
    customer: Customer;
    creditTransactions: CreditTransaction[];
    payments: Payment[];
    estimates: Estimate[];
  } | null>(null);

  const [pendingVoiceCredit, setPendingVoiceCredit] = useState<{
    customerName: string;
    customerId?: number;
    amountPaise: number;
    dueDate: string;
    description: string;
    transcript: string;
  } | null>(null);

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadCustomers = useCallback(async (q?: string) => {
    setLoading(true);
    try {
      const [res, setRes] = await Promise.all([api.getCustomers(q), api.getSettings()]);
      setCustomers(res.customers);
      setSettings(setRes.settings);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCustomers(search);
    }, 150);
    return () => clearTimeout(timer);
  }, [search, loadCustomers]);

  const handleVoiceResult = useCallback(
    (res: VoiceInterpretResponse, transcript: string) => {
      if (res.parsed.intent === 'SEARCH_CUSTOMER' && res.parsed.customerQuery) {
        setSearch(res.parsed.customerQuery);
        return;
      }
      if (res.parsed.intent === 'QUERY_DUES' && res.parsed.duesQuery?.customerName) {
        setSearch(res.parsed.duesQuery.customerName);
        return;
      }
      if (res.parsed.intent === 'RECORD_CREDIT' && res.parsed.customerName && res.parsed.amountPaise) {
        setPendingVoiceCredit({
          customerName: res.matchedCustomer?.name || res.parsed.customerName,
          customerId: res.matchedCustomer?.id,
          amountPaise: res.parsed.amountPaise,
          dueDate: res.parsed.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
          description: res.parsed.description || transcript,
          transcript,
        });
        return;
      }
      if (res.parsed.intent === 'RECORD_PAYMENT' && res.matchedCustomer && res.parsed.amountPaise) {
        setEntryType('debit');
        setEntryCustomerId(String(res.matchedCustomer.id));
        setEntryAmountRupees(String(paiseToRupees(res.parsed.amountPaise)));
        setEntryDescription(transcript);
        setEntryOpen(true);
      }
    },
    []
  );

  const voice = useVoiceAssistant(language, handleVoiceResult);

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    setBusy(true);
    try {
      await api.createCustomer({
        name: cName.trim(),
        phone: cPhone.trim(),
        address: cAddress.trim(),
        notes: cNotes.trim(),
      });
      setStatusMsg(`Added customer "${cName.trim()}".`);
      setAddOpen(false);
      setCName('');
      setCPhone('');
      setCAddress('');
      setCNotes('');
      await loadCustomers(search);
    } finally {
      setBusy(false);
    }
  };

  const openLedger = async (cust: Customer) => {
    const detail = await api.getCustomerDetail(cust.id);
    setDetailCustomer(detail);
  };

  const confirmVoiceCredit = async () => {
    if (!pendingVoiceCredit) return;
    setBusy(true);
    try {
      const res = await api.createCreditTransaction({
        customerId: pendingVoiceCredit.customerId,
        customerName: pendingVoiceCredit.customerName,
        amountPaise: pendingVoiceCredit.amountPaise,
        dueDate: pendingVoiceCredit.dueDate,
        description: pendingVoiceCredit.description,
        voiceTranscript: pendingVoiceCredit.transcript,
      });
      const msg = `Recorded credit of ${formatINR(pendingVoiceCredit.amountPaise)} for ${res.customer.name}. Reminder scheduled.`;
      setStatusMsg(msg);
      voice.speak(msg);
      setPendingVoiceCredit(null);
      await loadCustomers(search);
      onRemindersChanged?.();
    } finally {
      setBusy(false);
    }
  };

  const openCreditDebitModal = (type: 'credit' | 'debit', prefillCustomer?: Customer) => {
    setEntryType(type);
    const target = prefillCustomer || customers[0];
    setEntryCustomerId(target ? String(target.id) : '');
    setEntryAmountRupees(
      type === 'debit' && target && target.outstanding_balance_paise > 0
        ? String(paiseToRupees(target.outstanding_balance_paise))
        : ''
    );
    setEntryDescription('');
    setEntryOpen(true);
  };

  const handleSubmitCreditDebit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cust = customers.find((c) => String(c.id) === entryCustomerId);
    const amountPaise = rupeesToPaise(Number(entryAmountRupees) || 0);
    if (!cust || amountPaise <= 0) return;

    setBusy(true);
    try {
      if (entryType === 'credit') {
        await api.createCreditTransaction({
          customerId: cust.id,
          description: entryDescription.trim() || 'Credit (Has to pay)',
          amountPaise,
          dueDate: entryRemindAt.slice(0, 10),
          reminderDays: entryReminderDays,
          remindAt: entryRemindAt,
        });
        setStatusMsg(
          `Recorded Credit (Has to Pay) of ${formatINR(amountPaise)} for ${cust.name}. Reminder set for ${formatDate(entryRemindAt.slice(0, 10))}.`
        );
      } else {
        await api.recordPayment({
          customerId: cust.id,
          amountPaise,
          paymentMode: entryPaymentMode,
          referenceNote: entryDescription.trim() || 'Debit (Paid to us)',
          idempotencyKey: `cust-pay-${cust.id}-${amountPaise}-${Date.now()}`,
        });
        setStatusMsg(`Recorded Debit (Paid to Us) of ${formatINR(amountPaise)} from ${cust.name}.`);
      }
      setEntryOpen(false);
      await loadCustomers(search);
      onRemindersChanged?.();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save entry');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <VoiceButton
        title={t('cust_voice_title')}
        subtitle={t('cust_voice_subtitle')}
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
          'Search customer Ramesh',
          'Ramesh purchased items worth 14,500 rupees. He will pay next week.',
          'Ramesh paid 5,000 rupees',
          'Find Laxmi Builders',
        ]}
      />

      {statusMsg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 max-w-md items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('cust_search_placeholder')}
              className="h-11 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-4 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
          <VoiceDictateButton
            language={language}
            compact={false}
            label={t('cust_voice_search')}
            title={t('cust_voice_search')}
            onTranscript={(text) => setSearch(text)}
            onError={(msg) => setStatusMsg(msg)}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="h-11 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              {t('clear')}
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openCreditDebitModal('credit')}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 text-sm font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap"
          >
            <ArrowUpRight className="h-4 w-4" />
            <span>{t('cust_credit_btn')}</span>
          </button>
          <button
            type="button"
            onClick={() => openCreditDebitModal('debit')}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap"
          >
            <ArrowDownLeft className="h-4 w-4" />
            <span>{t('cust_debit_btn')}</span>
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <UserPlus className="h-4 w-4" />
            <span>{t('cust_add_customer')}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-48 rounded-xl border border-slate-200 bg-white animate-pulse" />
          ))}
        </div>
      ) : customers.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-base font-medium text-slate-800">{t('cust_no_customers')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {customers.map((customer) => (
            <CustomerCard
              key={customer.id}
              customer={customer}
              onViewLedger={(c) => void openLedger(c)}
              onRecordPayment={onGoToCollections}
            />
          ))}
        </div>
      )}

      {/* Add Customer Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">Add New Customer</h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCustomer} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">Customer Name *</label>
                <input
                  required
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Phone Number</label>
                <input
                  type="tel"
                  value={cPhone}
                  onChange={(e) => setCPhone(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Address / Area</label>
                <input
                  value={cAddress}
                  onChange={(e) => setCAddress(e.target.value)}
                  placeholder="e.g. Nirmal"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700">Notes</label>
                <input
                  value={cNotes}
                  onChange={(e) => setCNotes(e.target.value)}
                  placeholder="Contractor / Electrician / Shop"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-10 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800"
                >
                  {busy ? 'Saving...' : 'Add Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Transaction History Modal */}
      {detailCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-display text-xl font-bold text-slate-900">
                  {detailCustomer.customer.name}
                </h3>
                <div className="mt-1 text-sm text-slate-600">
                  {detailCustomer.customer.phone || 'No phone'} ·{' '}
                  {detailCustomer.customer.address || 'Nirmal'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailCustomer(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 rounded-lg bg-slate-50 p-4 text-sm">
              <div>
                <div className="text-xs text-slate-500">Total Purchases</div>
                <div className="font-mono-num font-bold text-slate-900">
                  {formatINR(detailCustomer.customer.total_purchases_paise)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Total Paid (Debit)</div>
                <div className="font-mono-num font-bold text-emerald-700">
                  {formatINR(detailCustomer.customer.total_paid_paise)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Has to Pay (Credit)</div>
                <div className="font-mono-num font-bold text-amber-700">
                  {formatINR(detailCustomer.customer.outstanding_balance_paise)}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const cust = detailCustomer.customer;
                  setDetailCustomer(null);
                  openCreditDebitModal('credit', cust);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                <span>Add Credit (Has to Pay)</span>
              </button>
              {detailCustomer.customer.outstanding_balance_paise > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const cust = detailCustomer.customer;
                      setDetailCustomer(null);
                      openCreditDebitModal('debit', cust);
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                  >
                    <ArrowDownLeft className="h-3.5 w-3.5" />
                    <span>Record Debit (Paid)</span>
                  </button>
                  {detailCustomer.customer.phone && (
                    <button
                      type="button"
                      onClick={() => {
                        const msg = buildReminderWhatsAppText({
                          customerName: detailCustomer.customer.name,
                          amountPaise: detailCustomer.customer.outstanding_balance_paise,
                          settings,
                        });
                        openWhatsAppChat(detailCustomer.customer.phone, msg);
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WhatsApp Reminder</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      downloadReminderIcs({
                        id: `cust-${detailCustomer.customer.id}`,
                        title: `Collect due from ${detailCustomer.customer.name}`,
                        customerName: detailCustomer.customer.name,
                        customerPhone: detailCustomer.customer.phone,
                        amountPaise: detailCustomer.customer.outstanding_balance_paise,
                        remindAt: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
                        shopName: settings?.shop_name,
                      })
                    }
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    <span>Add to Calendar</span>
                  </button>
                </>
              )}
            </div>

            <div className="mt-5 space-y-5">
              <div>
                <h4 className="font-display text-sm font-bold text-slate-900">
                  Credit Purchases ({detailCustomer.creditTransactions.length})
                </h4>
                <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {detailCustomer.creditTransactions.length === 0 ? (
                    <p className="p-3 text-xs text-slate-500">No credit purchases recorded.</p>
                  ) : (
                    detailCustomer.creditTransactions.map((tx) => (
                      <div key={tx.id} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                        <div>
                          <div className="font-medium text-slate-900">{tx.description}</div>
                          <div className="text-xs text-slate-500">
                            Date: {formatDate(tx.transaction_date)} · Due: {formatDate(tx.due_date)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono-num font-bold text-slate-900">
                            {formatINR(tx.amount_paise)}
                          </div>
                          <div className="text-xs capitalize text-slate-500">{tx.status}</div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div>
                <h4 className="font-display text-sm font-bold text-slate-900">
                  Payments Received ({detailCustomer.payments.length})
                </h4>
                <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {detailCustomer.payments.length === 0 ? (
                    <p className="p-3 text-xs text-slate-500">No payments recorded yet.</p>
                  ) : (
                    detailCustomer.payments.map((p) => (
                      <div key={p.id} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                        <div>
                          <div className="font-medium text-slate-900">
                            {p.payment_mode.toUpperCase()}
                            {p.reference_note ? ` — ${p.reference_note}` : ''}
                          </div>
                          <div className="text-xs text-slate-500">{formatDate(p.payment_date)}</div>
                        </div>
                        <div className="font-mono-num font-bold text-emerald-700">
                          + {formatINR(p.amount_paise)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Unified Credit (Has to Pay) / Debit (Paid to Us) Modal */}
      {entryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {t('cust_modal_credit_debit')}
              </h3>
              <button
                type="button"
                onClick={() => setEntryOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setEntryType('credit')}
                className={`rounded-md py-2 ${
                  entryType === 'credit'
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                {t('cust_credit_btn')}
              </button>
              <button
                type="button"
                onClick={() => setEntryType('debit')}
                className={`rounded-md py-2 ${
                  entryType === 'debit'
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                {t('cust_debit_btn')}
              </button>
            </div>

            <form onSubmit={handleSubmitCreditDebit} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">Customer *</label>
                <select
                  required
                  value={entryCustomerId}
                  onChange={(e) => setEntryCustomerId(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Due: {formatINR(c.outstanding_balance_paise)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">
                  {entryType === 'credit' ? 'Credit Amount (₹) *' : 'Amount Paid to Us (₹) *'}
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  step="0.01"
                  value={entryAmountRupees}
                  onChange={(e) => setEntryAmountRupees(e.target.value)}
                  placeholder="e.g. 5000"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono-num text-sm font-semibold"
                />
              </div>

              {entryType === 'debit' && (
                <div>
                  <label className="text-xs font-semibold text-slate-700">Payment Mode</label>
                  <select
                    value={entryPaymentMode}
                    onChange={(e) =>
                      setEntryPaymentMode(
                        e.target.value as 'cash' | 'upi' | 'bank_transfer' | 'cheque'
                      )
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI (PhonePe / GPay)</option>
                    <option value="bank_transfer">Bank Transfer / NEFT</option>
                    <option value="cheque">Cheque</option>
                  </select>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-slate-700">Note / Description</label>
                <input
                  value={entryDescription}
                  onChange={(e) => setEntryDescription(e.target.value)}
                  placeholder={
                    entryType === 'credit' ? 'Items taken on credit' : 'Receipt / UPI reference'
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              {entryType === 'credit' && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <BellPlus className="h-3.5 w-3.5 text-blue-700" />
                    <span>Schedule Payment Reminder</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[3, 7, 15, 30].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setEntryReminderDays(d);
                          const dt = new Date();
                          dt.setDate(dt.getDate() + d);
                          setEntryRemindAt(`${dt.toISOString().slice(0, 10)}T10:00`);
                        }}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                          entryReminderDays === d
                            ? 'bg-slate-900 text-white'
                            : 'border border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        +{d} Days
                      </button>
                    ))}
                  </div>
                  <input
                    type="datetime-local"
                    value={entryRemindAt}
                    onChange={(e) => setEntryRemindAt(e.target.value)}
                    className="h-9 w-full rounded border border-slate-300 bg-white px-2.5 text-xs"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEntryOpen(false)}
                  className="h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className={`h-10 rounded-lg px-5 text-sm font-semibold text-white ${
                    entryType === 'credit'
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {busy
                    ? t('saving')
                    : entryType === 'credit'
                    ? t('cust_save_credit')
                    : t('cust_save_payment')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingVoiceCredit)}
        title="Confirm Credit Sale Entry"
        confirmLabel="Save Credit Entry"
        tone="primary"
        loading={busy}
        onConfirm={() => void confirmVoiceCredit()}
        onCancel={() => setPendingVoiceCredit(null)}
      >
        {pendingVoiceCredit && (
          <div className="space-y-2 rounded-lg bg-slate-50 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">Customer</span>
              <span className="font-semibold text-slate-900">{pendingVoiceCredit.customerName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Amount</span>
              <span className="font-mono-num font-bold text-amber-700">
                ₹{paiseToRupees(pendingVoiceCredit.amountPaise).toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Due Date</span>
              <span className="font-medium text-slate-900">{formatDate(pendingVoiceCredit.dueDate)}</span>
            </div>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
