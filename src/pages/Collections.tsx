import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, IndianRupee } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { VoiceButton } from '../components/VoiceButton.tsx';
import { useVoiceAssistant } from '../hooks/useVoiceAssistant.ts';
import { useI18n } from '../i18n/LanguageContext.tsx';
import { api } from '../services/api.ts';
import type {
  Customer,
  LanguageCode,
  Payment,
  VoiceInterpretResponse,
} from '../types/index.ts';
import { formatDate, formatINR, paiseToRupees, rupeesToPaise } from '../utils/formatters.ts';

interface CollectionsProps {
  language: LanguageCode;
  preselectedCustomer?: Customer | null;
  onClearPreselectedCustomer: () => void;
}

export function Collections({
  language,
  preselectedCustomer,
  onClearPreselectedCustomer,
}: CollectionsProps) {
  const { t } = useI18n();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [amountRupees, setAmountRupees] = useState('');
  const [paymentMode, setPaymentMode] = useState<'cash' | 'upi' | 'bank_transfer' | 'cheque'>('cash');
  const [referenceNote, setReferenceNote] = useState('');
  const [voiceTranscript, setVoiceTranscript] = useState('');

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [custRes, payRes] = await Promise.all([api.getCustomers(), api.getPayments()]);
    setCustomers(custRes.customers);
    setPayments(payRes.payments);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (preselectedCustomer) {
      setSelectedCustomerId(String(preselectedCustomer.id));
      setAmountRupees(String(paiseToRupees(preselectedCustomer.outstanding_balance_paise)));
      onClearPreselectedCustomer();
    }
  }, [preselectedCustomer, onClearPreselectedCustomer]);

  const handleVoiceResult = useCallback((res: VoiceInterpretResponse, transcript: string) => {
    if (res.parsed.intent === 'RECORD_PAYMENT' && res.matchedCustomer && res.parsed.amountPaise) {
      setSelectedCustomerId(String(res.matchedCustomer.id));
      setAmountRupees(String(paiseToRupees(res.parsed.amountPaise)));
      setVoiceTranscript(transcript);
      setErrorMsg(null);
      setConfirmOpen(true);
    }
  }, []);

  const voice = useVoiceAssistant(language, handleVoiceResult);

  const selectedCustomer = customers.find((c) => String(c.id) === selectedCustomerId) || null;
  const owingCustomers = customers.filter((c) => c.outstanding_balance_paise > 0);
  const enteredPaise = rupeesToPaise(Number(amountRupees) || 0);

  const handleOpenConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!selectedCustomer) {
      setErrorMsg('Please select a customer.');
      return;
    }
    if (enteredPaise <= 0) {
      setErrorMsg('Payment amount must be greater than zero.');
      return;
    }
    if (enteredPaise > selectedCustomer.outstanding_balance_paise) {
      setErrorMsg(
        `Payment ${formatINR(enteredPaise)} cannot exceed ${selectedCustomer.name}'s pending balance of ${formatINR(selectedCustomer.outstanding_balance_paise)}.`
      );
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmPayment = async () => {
    if (!selectedCustomer || enteredPaise <= 0) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const idempotencyKey = `pay-${selectedCustomer.id}-${enteredPaise}-${Date.now()}`;
      const res = await api.recordPayment({
        customerId: selectedCustomer.id,
        amountPaise: enteredPaise,
        paymentMode,
        referenceNote: referenceNote.trim(),
        idempotencyKey,
        voiceTranscript,
      });

      const msg = `Payment of ${formatINR(enteredPaise)} recorded for ${selectedCustomer.name}. Remaining balance is ${formatINR(res.customer.outstanding_balance_paise)}.`;
      setStatusMsg(msg);
      voice.speak(msg);
      setConfirmOpen(false);
      setAmountRupees('');
      setReferenceNote('');
      setVoiceTranscript('');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to record payment');
      setConfirmOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <VoiceButton
        title={t('col_voice_title')}
        subtitle={t('col_voice_subtitle')}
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
          'Ramesh paid 5,000 rupees',
          'Laxmi Builders paid 10,000 rupees',
          'Srinivas Reddy paid 2,000 rupees',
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

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Manual / Confirmed Payment Entry Form */}
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="font-display text-base font-bold text-slate-900">
            {t('col_record_payment')}
          </h3>
          <form onSubmit={handleOpenConfirm} className="mt-4 space-y-4">
            <div>
              <label className="text-xs font-semibold text-slate-700">{t('dues_col_customer')} *</label>
              <select
                required
                value={selectedCustomerId}
                onChange={(e) => {
                  setSelectedCustomerId(e.target.value);
                  const found = customers.find((c) => String(c.id) === e.target.value);
                  if (found && !amountRupees) {
                    setAmountRupees(String(paiseToRupees(found.outstanding_balance_paise)));
                  }
                }}
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">{t('dues_search_placeholder')}</option>
                {owingCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {formatINR(c.outstanding_balance_paise)}
                  </option>
                ))}
              </select>
            </div>

            {selectedCustomer && (
              <div className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex justify-between">
                <span>{t('dues_col_pending_balance')}:</span>
                <span className="font-mono-num font-bold">
                  {formatINR(selectedCustomer.outstanding_balance_paise)}
                </span>
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-slate-700">{t('col_amount_received')}</label>
              <input
                required
                type="number"
                min={1}
                step="0.01"
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                placeholder="e.g. 5000"
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 font-mono-num text-base font-semibold"
              />
              {selectedCustomer && (
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setAmountRupees(
                        String(Math.round(paiseToRupees(selectedCustomer.outstanding_balance_paise) / 2))
                      )
                    }
                    className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {t('col_partial_50')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAmountRupees(String(paiseToRupees(selectedCustomer.outstanding_balance_paise)))
                    }
                    className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {t('col_full_balance')}
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">{t('col_payment_mode')}</label>
              <select
                value={paymentMode}
                onChange={(e) =>
                  setPaymentMode(e.target.value as 'cash' | 'upi' | 'bank_transfer' | 'cheque')
                }
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="cash">{t('col_mode_cash')}</option>
                <option value="upi">{t('col_mode_upi')}</option>
                <option value="bank_transfer">{t('col_mode_bank')}</option>
                <option value="cheque">{t('col_mode_cheque')}</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700">{t('col_note')}</label>
              <input
                value={referenceNote}
                onChange={(e) => setReferenceNote(e.target.value)}
                placeholder="Receipt # / UPI ref"
                className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>

            <button
              type="submit"
              className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              <IndianRupee className="h-4 w-4" />
              <span>{t('col_review_save')}</span>
            </button>
          </form>
        </section>

        {/* Collection Dashboard & Payment History */}
        <section className="lg:col-span-2 space-y-5">
          {/* Customer Collection Status */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h3 className="font-display text-base font-bold text-slate-900">
                {t('col_status_by_customer')}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">{t('dues_col_customer')}</th>
                    <th className="px-4 py-3">{t('dues_col_phone')}</th>
                    <th className="px-4 py-3 text-right">{t('cust_balance')}</th>
                    <th className="px-4 py-3">{t('cust_pending_due')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customers.map((c) => {
                    const paidFull = c.outstanding_balance_paise === 0;
                    const partial = c.total_paid_paise > 0 && c.outstanding_balance_paise > 0;
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-slate-900">{c.name}</td>
                        <td className="px-4 py-3 font-mono-num text-slate-600">
                          {c.phone || '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-bold text-slate-900">
                          {formatINR(c.outstanding_balance_paise)}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">
                          {paidFull ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {t('cust_settled')}
                            </span>
                          ) : partial ? (
                            <span className="text-amber-700">{t('cust_pending_due')}</span>
                          ) : (
                            <span className="text-amber-700">{t('cust_pending_due')}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payment History */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h3 className="font-display text-base font-bold text-slate-900">
                {t('col_payment_history')}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3">Note</th>
                    <th className="px-4 py-3 text-right">Amount Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 text-slate-600">{formatDate(p.payment_date)}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {p.customer_name}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700 uppercase">
                        {p.payment_mode.replace('_', ' ')}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {p.reference_note || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-bold text-emerald-700">
                        + {formatINR(p.amount_paise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Payment Entry"
        confirmLabel="Confirm & Save Payment"
        tone="success"
        loading={busy}
        onConfirm={() => void handleConfirmPayment()}
        onCancel={() => setConfirmOpen(false)}
      >
        {selectedCustomer && (
          <div className="space-y-2 rounded-lg bg-slate-50 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">Customer</span>
              <span className="font-semibold text-slate-900">{selectedCustomer.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Current Balance</span>
              <span className="font-mono-num font-semibold text-amber-700">
                {formatINR(selectedCustomer.outstanding_balance_paise)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Receiving Now ({paymentMode.toUpperCase()})</span>
              <span className="font-mono-num font-bold text-emerald-700">
                {formatINR(enteredPaise)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2">
              <span className="font-medium text-slate-800">Remaining Balance</span>
              <span className="font-mono-num font-bold text-slate-900">
                {formatINR(Math.max(0, selectedCustomer.outstanding_balance_paise - enteredPaise))}
              </span>
            </div>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
