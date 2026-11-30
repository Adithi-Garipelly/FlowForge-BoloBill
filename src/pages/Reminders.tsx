import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  IndianRupee,
  MessageCircle,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext.tsx';
import { api } from '../services/api.ts';
import type { BusinessSettings, Customer, Reminder } from '../types/index.ts';
import { downloadReminderIcs, openGoogleCalendarEvent } from '../utils/calendar.ts';
import { formatDate, formatINR } from '../utils/formatters.ts';
import { buildReminderWhatsAppText, openWhatsAppChat } from '../utils/whatsapp.ts';

interface RemindersProps {
  onCollectFromCustomer: (customer: Customer) => void;
  onRemindersChanged?: () => void;
}

export function Reminders({ onCollectFromCustomer, onRemindersChanged }: RemindersProps) {
  const { t } = useI18n();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'due' | 'upcoming' | 'all' | 'completed'>('due');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [banner, setBanner] = useState<string | null>(null);

  // New Reminder Modal
  const [addOpen, setAddOpen] = useState(false);
  const [rCustomerId, setRCustomerId] = useState('');
  const [rTitle, setRTitle] = useState('');
  const [rAmountRupees, setRAmountRupees] = useState('');
  const [rNotes, setRNotes] = useState('');
  const [rAfterDays, setRAfterDays] = useState(7);
  const [rDateTime, setRDateTime] = useState(() => {
    const d = new Date(Date.now() + 7 * 86400000);
    return `${d.toISOString().slice(0, 10)}T10:00`;
  });
  const [busy, setBusy] = useState(false);

  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [remRes, custRes, setRes] = await Promise.all([
        api.getReminders('all'),
        api.getCustomers(),
        api.getSettings(),
      ]);
      setReminders(remRes.reminders);
      setCustomers(custRes.customers);
      setSettings(setRes.settings);
      if (custRes.customers.length > 0 && !rCustomerId) {
        const firstOwing =
          custRes.customers.find((c) => c.outstanding_balance_paise > 0) || custRes.customers[0];
        setRCustomerId(String(firstOwing.id));
        setRAmountRupees(String(Math.round(firstOwing.outstanding_balance_paise / 100)));
      }
    } finally {
      setLoading(false);
    }
  }, [rCustomerId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const nowIso = new Date().toISOString().slice(0, 16);
  const todayStr = new Date().toISOString().slice(0, 10);

  const dueCount = useMemo(
    () =>
      reminders.filter(
        (r) => r.status === 'pending' && r.remind_at.slice(0, 10) <= todayStr
      ).length,
    [reminders, todayStr]
  );

  const upcomingCalendarDays = useMemo(() => {
    const map = new Map<string, Reminder[]>();
    for (const r of reminders) {
      if (r.status !== 'pending') continue;
      const d = r.remind_at.slice(0, 10);
      const list = map.get(d) ?? [];
      list.push(r);
      map.set(d, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [reminders]);

  const filteredReminders = useMemo(() => {
    return reminders.filter((r) => {
      if (selectedDate && r.remind_at.slice(0, 10) !== selectedDate) return false;
      if (filter === 'completed') return r.status === 'completed';
      if (filter === 'due') return r.status === 'pending' && r.remind_at.slice(0, 10) <= todayStr;
      if (filter === 'upcoming') return r.status === 'pending' && r.remind_at.slice(0, 10) > todayStr;
      return true;
    });
  }, [reminders, filter, selectedDate, todayStr]);

  const handleEnableNotifications = async () => {
    if (typeof Notification === 'undefined') {
      setBanner('Browser notifications are not supported in this browser.');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      new Notification('Bolo Bill Payment Reminders Enabled', {
        body: `You have ${dueCount} payment reminder(s) due today or overdue.`,
      });
      setBanner('Desktop notifications enabled for payment reminders.');
    }
  };

  const applyDaysPreset = (days: number) => {
    setRAfterDays(days);
    const d = new Date();
    d.setDate(d.getDate() + days);
    setRDateTime(`${d.toISOString().slice(0, 10)}T10:00`);
  };

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rCustomerId) return;
    setBusy(true);
    try {
      await api.createReminder({
        customerId: Number(rCustomerId),
        title: rTitle.trim() || undefined,
        notes: rNotes.trim(),
        amountRupees: Number(rAmountRupees) || 0,
        remindAt: rDateTime,
        afterDays: rAfterDays,
      });
      setAddOpen(false);
      setRTitle('');
      setRNotes('');
      setBanner('Reminder scheduled and added to calendar.');
      await loadAll();
      onRemindersChanged?.();
    } finally {
      setBusy(false);
    }
  };

  const handleSnooze = async (rem: Reminder, days: number) => {
    await api.updateReminder(rem.id, { snoozeDays: days });
    setBanner(`Snoozed reminder for ${rem.customer_name} by ${days} days.`);
    await loadAll();
    onRemindersChanged?.();
  };

  const handleMarkDone = async (rem: Reminder) => {
    await api.updateReminder(rem.id, { status: 'completed' });
    setBanner(`Marked reminder for ${rem.customer_name} as completed.`);
    await loadAll();
    onRemindersChanged?.();
  };

  const handleDelete = async (rem: Reminder) => {
    await api.deleteReminder(rem.id);
    await loadAll();
    onRemindersChanged?.();
  };

  return (
    <div className="space-y-5">
      {banner && (
        <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900">
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Top Controls */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            {t('rem_title')}
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            {t('rem_subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {notifPermission !== 'unsupported' && notifPermission !== 'granted' && (
            <button
              type="button"
              onClick={() => void handleEnableNotifications()}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <BellRing className="h-4 w-4 text-amber-600" />
              <span>{t('rem_enable_alerts')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
          >
            <Plus className="h-4 w-4" />
            <span>{t('rem_schedule_btn')}</span>
          </button>
        </div>
      </div>

      {/* Calendar Dates Strip */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Calendar className="h-4 w-4 text-blue-700" />
            <span>{t('rem_calendar_title')}</span>
          </div>
          {selectedDate && (
            <button
              type="button"
              onClick={() => setSelectedDate('')}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Clear date filter ({formatDate(selectedDate)})
            </button>
          )}
        </div>

        {upcomingCalendarDays.length === 0 ? (
          <p className="text-xs text-slate-500">No pending scheduled dates.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {upcomingCalendarDays.map(([dateKey, items]) => {
              const isOverdueOrToday = dateKey <= todayStr;
              const isSelected = selectedDate === dateKey;
              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => {
                    setSelectedDate(isSelected ? '' : dateKey);
                    setFilter('all');
                  }}
                  className={`rounded-xl border px-3.5 py-2 text-left transition-colors ${
                    isSelected
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : isOverdueOrToday
                      ? 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <div className="text-xs font-bold">
                    {dateKey === todayStr ? 'Today' : formatDate(dateKey)}
                  </div>
                  <div className={`text-[11px] ${isSelected ? 'text-blue-100' : 'text-slate-600'}`}>
                    {items.length} reminder{items.length > 1 ? 's' : ''} ·{' '}
                    {formatINR(items.reduce((s, r) => s + r.amount_paise, 0))}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'due', label: `${t('rem_due_tab')} (${dueCount})` },
            { id: 'upcoming', label: t('rem_upcoming_tab') },
            { id: 'all', label: `${t('rem_all_tab')} (${reminders.length})` },
            { id: 'completed', label: t('rem_completed_tab') },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSelectedDate('');
                setFilter(tab.id as typeof filter);
              }}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
                filter === tab.id && !selectedDate
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Reminders List */}
      {loading ? (
        <div className="h-48 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : filteredReminders.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          No reminders in this view.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredReminders.map((rem) => {
            const isOverdue = rem.status === 'pending' && rem.remind_at <= nowIso;
            const dateOnly = rem.remind_at.slice(0, 10);
            const timePart = rem.remind_at.includes('T') ? rem.remind_at.split('T')[1].slice(0, 5) : '10:00';
            const customerObj = customers.find((c) => c.id === rem.customer_id);

            return (
              <div
                key={rem.id}
                className={`rounded-xl border bg-white p-4 sm:p-5 ${
                  isOverdue ? 'border-amber-300 bg-amber-50/30' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Bell
                        className={`h-4 w-4 ${
                          rem.status === 'completed'
                            ? 'text-emerald-600'
                            : isOverdue
                            ? 'text-amber-600'
                            : 'text-blue-700'
                        }`}
                      />
                      <span className="font-display text-base font-bold text-slate-900">
                        {rem.title}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          rem.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : isOverdue
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {rem.status === 'completed'
                          ? 'Completed'
                          : dateOnly === todayStr
                          ? 'Due Today'
                          : isOverdue
                          ? 'Overdue'
                          : 'Scheduled'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {formatDate(dateOnly)} at {timePart}
                      </span>
                      <span>
                        Customer: <strong className="text-slate-900">{rem.customer_name}</strong>
                        {rem.customer_phone ? ` (${rem.customer_phone})` : ''}
                      </span>
                      <span className="font-mono-num font-bold text-amber-700">
                        Amount: {formatINR(rem.amount_paise)}
                      </span>
                    </div>

                    {rem.notes && <p className="text-xs text-slate-500">{rem.notes}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadReminderIcs({
                          id: rem.id,
                          title: rem.title,
                          customerName: rem.customer_name || 'Customer',
                          customerPhone: rem.customer_phone,
                          amountPaise: rem.amount_paise,
                          remindAt: rem.remind_at,
                          notes: rem.notes,
                          shopName: settings?.shop_name,
                        })
                      }
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      title="Download .ics calendar file"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      <span>.ICS Calendar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openGoogleCalendarEvent({
                          title: rem.title,
                          customerName: rem.customer_name || 'Customer',
                          customerPhone: rem.customer_phone,
                          amountPaise: rem.amount_paise,
                          remindAt: rem.remind_at,
                          notes: rem.notes,
                        })
                      }
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      <span>Google Cal</span>
                    </button>

                    {rem.customer_phone && (
                      <button
                        type="button"
                        onClick={() => {
                          const txt = buildReminderWhatsAppText({
                            customerName: rem.customer_name || 'Customer',
                            amountPaise: rem.amount_paise,
                            dueDate: dateOnly,
                            settings,
                          });
                          openWhatsAppChat(rem.customer_phone!, txt);
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>WhatsApp</span>
                      </button>
                    )}

                    {rem.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleSnooze(rem, 7)}
                          className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          +7d
                        </button>
                        {customerObj && customerObj.outstanding_balance_paise > 0 && (
                          <button
                            type="button"
                            onClick={() => onCollectFromCustomer(customerObj)}
                            className="inline-flex h-9 items-center gap-1 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800"
                          >
                            <IndianRupee className="h-3.5 w-3.5" />
                            <span>{t('record_pay')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleMarkDone(rem)}
                          className="inline-flex h-9 items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{t('rem_done')}</span>
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleDelete(rem)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:bg-red-50 hover:text-red-700"
                      aria-label="Delete reminder"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Schedule Reminder Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Schedule Payment Reminder
              </h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateReminder} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">Customer *</label>
                <select
                  required
                  value={rCustomerId}
                  onChange={(e) => {
                    setRCustomerId(e.target.value);
                    const c = customers.find((item) => String(item.id) === e.target.value);
                    if (c) {
                      setRAmountRupees(String(Math.round(c.outstanding_balance_paise / 100)));
                    }
                  }}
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
                <label className="text-xs font-semibold text-slate-700">Reminder Title</label>
                <input
                  value={rTitle}
                  onChange={(e) => setRTitle(e.target.value)}
                  placeholder="e.g. Follow up for balance payment"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Amount (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={rAmountRupees}
                  onChange={(e) => setRAmountRupees(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono-num text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Notify After Period</label>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {[1, 3, 7, 15, 30].map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => applyDaysPreset(days)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                        rAfterDays === days
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      +{days} {days === 1 ? 'Day' : 'Days'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Date & Time *</label>
                <input
                  required
                  type="datetime-local"
                  value={rDateTime}
                  onChange={(e) => setRDateTime(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">Notes</label>
                <input
                  value={rNotes}
                  onChange={(e) => setRNotes(e.target.value)}
                  placeholder="Optional details"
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
                  {busy ? 'Saving...' : 'Save Reminder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

