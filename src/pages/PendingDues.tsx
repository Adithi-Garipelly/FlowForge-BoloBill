import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarPlus, IndianRupee, MessageCircle, Phone, Search } from 'lucide-react';
import { VoiceButton } from '../components/VoiceButton.tsx';
import { VoiceDictateButton } from '../components/VoiceInputButton.tsx';
import { useVoiceAssistant } from '../hooks/useVoiceAssistant.ts';
import { useI18n } from '../i18n/LanguageContext.tsx';
import { api } from '../services/api.ts';
import type { BusinessSettings, Customer, LanguageCode, VoiceInterpretResponse } from '../types/index.ts';
import { downloadReminderIcs } from '../utils/calendar.ts';
import { formatDate, formatINR } from '../utils/formatters.ts';
import { buildReminderWhatsAppText, openWhatsAppChat } from '../utils/whatsapp.ts';

interface PendingDuesProps {
  language: LanguageCode;
  onCollectFromCustomer: (customer: Customer) => void;
}

export function PendingDues({ language, onCollectFromCustomer }: PendingDuesProps) {
  const { t } = useI18n();
  const [dues, setDues] = useState<Customer[]>([]);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'above10k' | 'today'>('all');
  const [activeLabel, setActiveLabel] = useState('All Customers With Pending Balance');
  const [loading, setLoading] = useState(true);

  const loadDues = useCallback(async (mode: 'all' | 'above10k' | 'today') => {
    setLoading(true);
    try {
      const [setRes, duesRes] = await Promise.all([
        api.getSettings(),
        mode === 'above10k'
          ? api.getDues({ minAmount: 10000 })
          : mode === 'today'
          ? api.getDues({ dueToday: true })
          : api.getDues(),
      ]);
      setSettings(setRes.settings);
      setDues(duesRes.dues);
      if (mode === 'above10k') {
        setActiveLabel('Customers Owing More Than ₹10,000');
      } else if (mode === 'today') {
        setActiveLabel("Today's Collection List");
      } else {
        setActiveLabel('All Customers With Pending Balance');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDues(filterMode);
  }, [filterMode, loadDues]);

  const handleVoiceResult = useCallback((res: VoiceInterpretResponse) => {
    if (res.parsed.intent === 'QUERY_DUES' && res.duesResults) {
      setDues(res.duesResults);
      const qType = res.parsed.duesQuery?.type;
      if (qType === 'above_threshold') {
        setActiveLabel(
          `Customers Owing More Than ${formatINR(res.parsed.duesQuery?.thresholdPaise ?? 1000000)}`
        );
      } else if (qType === 'today_collection') {
        setActiveLabel("Today's Collection List");
      } else if (qType === 'customer_balance') {
        setActiveLabel(`Balance Check: ${res.parsed.duesQuery?.customerName || 'Customer'}`);
      } else {
        setActiveLabel('All Customers Owing Money');
      }
    }
  }, []);

  const voice = useVoiceAssistant(language, handleVoiceResult);

  const filteredDues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return dues;
    return dues.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
    );
  }, [dues, searchQuery]);

  const totalPendingPaise = filteredDues.reduce((sum, c) => sum + c.outstanding_balance_paise, 0);

  return (
    <div className="space-y-5">
      <VoiceButton
        title={t('dues_voice_title')}
        subtitle={t('dues_voice_subtitle')}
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
          'Who owes us money?',
          'How much does Ramesh owe?',
          'Ramesh pending entha?',
          'Show customers owing more than 10,000',
          "Show today's collection list",
        ]}
      />

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              filterMode === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {t('dues_all_pending')}
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('today')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              filterMode === 'today'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {t('dues_today_collection')}
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('above10k')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              filterMode === 'above10k'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {t('dues_above_10k')}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('dues_search_placeholder')}
                className="h-9 w-48 rounded-lg border border-slate-300 bg-slate-50 pl-8 pr-2 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <VoiceDictateButton
              language={language}
              title={t('cust_voice_search')}
              onTranscript={(text) => setSearchQuery(text)}
            />
          </div>

          <div className="text-sm font-medium text-slate-600">
            {activeLabel} · {t('est_col_total')}:{' '}
            <span className="font-mono-num font-bold text-amber-700">
              {formatINR(totalPendingPaise)}
            </span>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="h-56 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : filteredDues.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          {t('cust_no_customers')}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3.5">{t('dues_col_customer')}</th>
                  <th className="px-4 py-3.5">{t('dues_col_phone')}</th>
                  <th className="px-4 py-3.5">{t('dues_col_next_due')}</th>
                  <th className="px-4 py-3.5 text-right">{t('dues_col_total_purchases')}</th>
                  <th className="px-4 py-3.5 text-right">{t('dues_col_total_paid')}</th>
                  <th className="px-4 py-3.5 text-right">{t('dues_col_pending_balance')}</th>
                  <th className="px-4 py-3.5 text-right">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDues.map((cust) => (
                  <tr key={cust.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-900">{cust.name}</div>
                      {cust.address && <div className="text-xs text-slate-500">{cust.address}</div>}
                    </td>
                    <td className="px-4 py-3.5 font-mono-num text-slate-700">
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        {cust.phone || '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {formatDate(cust.next_due_date)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-num text-slate-700">
                      {formatINR(cust.total_purchases_paise)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-num text-emerald-700">
                      {formatINR(cust.total_paid_paise)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-num font-bold text-amber-700">
                      {formatINR(cust.outstanding_balance_paise)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {cust.phone && (
                          <button
                            type="button"
                            onClick={() => {
                              const msg = buildReminderWhatsAppText({
                                customerName: cust.name,
                                amountPaise: cust.outstanding_balance_paise,
                                dueDate: cust.next_due_date,
                                settings,
                              });
                              openWhatsAppChat(cust.phone, msg);
                            }}
                            className="inline-flex h-9 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                            title="Send WhatsApp Payment Reminder"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>WhatsApp</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            downloadReminderIcs({
                              id: `due-${cust.id}`,
                              title: `Collect due from ${cust.name}`,
                              customerName: cust.name,
                              customerPhone: cust.phone,
                              amountPaise: cust.outstanding_balance_paise,
                              remindAt: cust.next_due_date || new Date(Date.now() + 86400000).toISOString().slice(0, 10),
                              shopName: settings?.shop_name,
                            })
                          }
                          className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          title="Add Due Reminder to Calendar (.ics)"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                          <span>Calendar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onCollectFromCustomer(cust)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                        >
                          <IndianRupee className="h-3.5 w-3.5" />
                          <span>{t('record_pay')}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
