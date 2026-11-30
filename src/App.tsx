import { useCallback, useEffect, useState } from 'react';
import { BellRing, Lock, X } from 'lucide-react';
import { Navbar } from './components/Navbar.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { LanguageProvider, useI18n } from './i18n/LanguageContext.tsx';
import { Collections } from './pages/Collections.tsx';
import { Customers } from './pages/Customers.tsx';
import { Dashboard } from './pages/Dashboard.tsx';
import { Estimates } from './pages/Estimates.tsx';
import { Inventory } from './pages/Inventory.tsx';
import { PendingDues } from './pages/PendingDues.tsx';
import { Reminders } from './pages/Reminders.tsx';
import { Reports } from './pages/Reports.tsx';
import { api } from './services/api.ts';
import type {
  BusinessSettings,
  Customer,
  LanguageCode,
  PageId,
  Product,
  Reminder,
  UserRole,
  VoiceInterpretResponse,
} from './types/index.ts';
import { formatINR } from './utils/formatters.ts';

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [language, setLanguage] = useState<LanguageCode>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('bolobill_lang') : null;
    if (saved === 'en-IN' || saved === 'te-IN' || saved === 'hi-IN' || saved === 'auto') {
      return saved;
    }
    return 'en-IN';
  });

  const handleLanguageChange = (nextLang: LanguageCode) => {
    setLanguage(nextLang);
    try {
      localStorage.setItem('bolobill_lang', nextLang);
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <LanguageProvider language={language}>
      <AppShell
        activePage={activePage}
        setActivePage={setActivePage}
        language={language}
        onLanguageChange={handleLanguageChange}
      />
    </LanguageProvider>
  );
}

function AppShell({
  activePage,
  setActivePage,
  language,
  onLanguageChange,
}: {
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
}) {
  const { t } = useI18n();
  const [userRole, setUserRole] = useState<UserRole>('owner');
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [dueReminders, setDueReminders] = useState<Reminder[]>([]);
  const [dismissedAlertBanner, setDismissedAlertBanner] = useState(false);

  // Cross-page handoff states
  const [initialVoiceEstimate, setInitialVoiceEstimate] = useState<{
    result: VoiceInterpretResponse;
    transcript: string;
  } | null>(null);
  const [preselectedProduct, setPreselectedProduct] = useState<Product | null>(null);
  const [preselectedCustomerForPayment, setPreselectedCustomerForPayment] =
    useState<Customer | null>(null);

  const refreshDueReminders = useCallback(async () => {
    try {
      const res = await api.getReminders('pending');
      const todayStr = new Date().toISOString().slice(0, 10);
      const due = res.reminders.filter((r) => r.remind_at.slice(0, 10) <= todayStr);
      setDueReminders(due);
    } catch {
      // Ignore transient API error
    }
  }, []);

  useEffect(() => {
    api
      .getSettings()
      .then((res) => setSettings(res.settings))
      .catch(() => {
        // Fallback label if API is momentarily unavailable
      });
    void refreshDueReminders();
    const interval = setInterval(() => {
      void refreshDueReminders();
    }, 60000);
    return () => clearInterval(interval);
  }, [refreshDueReminders]);

  const handleRequestOwnerMode = () => {
    if (userRole === 'owner') return;
    const configuredPin = settings?.owner_pin?.trim() || '';
    if (!configuredPin) {
      setUserRole('owner');
      return;
    }
    setPinInput('');
    setPinError(null);
    setPinModalOpen(true);
  };

  const handleToggleRole = () => {
    if (userRole === 'owner') {
      setUserRole('worker');
    } else {
      handleRequestOwnerMode();
    }
  };

  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    const configuredPin = settings?.owner_pin?.trim() || '';
    if (pinInput.trim() === configuredPin) {
      setUserRole('owner');
      setPinModalOpen(false);
      setPinError(null);
    } else {
      setPinError(t('incorrect_pin'));
    }
  };

  const shopName = settings?.shop_name || 'Manisha Electricals';
  const cityState = settings ? `${settings.city}, ${settings.state}` : 'Nirmal, Telangana';

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        shopName={shopName}
        cityState={cityState}
        dueReminderCount={dueReminders.length}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          activePage={activePage}
          language={language}
          onLanguageChange={onLanguageChange}
          userRole={userRole}
          onToggleRole={handleToggleRole}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onQuickEstimate={() => setActivePage('estimates')}
          shopName={`${shopName} · ${cityState}`}
        />

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {dueReminders.length > 0 && !dismissedAlertBanner && activePage !== 'reminders' && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              <div className="flex items-center gap-2.5">
                <BellRing className="h-5 w-5 shrink-0 text-amber-700" />
                <span>
                  <strong>{dueReminders.length}</strong> {t('due_alert_title')} (
                  {dueReminders[0].customer_name} — {formatINR(dueReminders[0].amount_paise)}
                  {dueReminders.length > 1 ? ` + ${dueReminders.length - 1}` : ''}).
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActivePage('reminders')}
                  className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
                >
                  {t('open_reminders')}
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedAlertBanner(true)}
                  className="text-xs font-semibold text-amber-900 underline"
                >
                  {t('dismiss')}
                </button>
              </div>
            </div>
          )}

          {activePage === 'dashboard' && (
            <Dashboard
              language={language}
              onNavigate={setActivePage}
              onLaunchVoiceEstimate={(result, transcript) => {
                setInitialVoiceEstimate({ result, transcript });
                setActivePage('estimates');
              }}
            />
          )}

          {activePage === 'estimates' && (
            <Estimates
              language={language}
              userRole={userRole}
              onRequestOwnerMode={handleRequestOwnerMode}
              initialVoicePayload={initialVoiceEstimate}
              onClearInitialPayload={() => setInitialVoiceEstimate(null)}
              preselectedProduct={preselectedProduct}
              onClearPreselectedProduct={() => setPreselectedProduct(null)}
            />
          )}

          {activePage === 'inventory' && (
            <Inventory
              language={language}
              onAddToEstimate={(product) => {
                setPreselectedProduct(product);
                setActivePage('estimates');
              }}
            />
          )}

          {activePage === 'customers' && (
            <Customers
              language={language}
              onGoToCollections={(customer) => {
                setPreselectedCustomerForPayment(customer);
                setActivePage('collections');
              }}
              onRemindersChanged={() => void refreshDueReminders()}
            />
          )}

          {activePage === 'dues' && (
            <PendingDues
              language={language}
              onCollectFromCustomer={(customer) => {
                setPreselectedCustomerForPayment(customer);
                setActivePage('collections');
              }}
            />
          )}

          {activePage === 'collections' && (
            <Collections
              language={language}
              preselectedCustomer={preselectedCustomerForPayment}
              onClearPreselectedCustomer={() => setPreselectedCustomerForPayment(null)}
            />
          )}

          {activePage === 'reminders' && (
            <Reminders
              onCollectFromCustomer={(customer) => {
                setPreselectedCustomerForPayment(customer);
                setActivePage('collections');
              }}
              onRemindersChanged={() => void refreshDueReminders()}
            />
          )}

          {activePage === 'reports' && <Reports />}
        </main>
      </div>

      {/* Owner PIN Modal (only shown when owner_pin is configured in Settings) */}
      {pinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="h-5 w-5 text-blue-700" />
                <h3 className="font-display text-lg font-bold text-slate-900">{t('owner_pin_title')}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-600">{t('owner_pin_desc')}</p>
            <form onSubmit={handleVerifyPin} className="mt-4 space-y-3">
              <input
                type="password"
                autoFocus
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder={t('owner_pin_placeholder')}
                className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
              {pinError && <p className="text-xs font-semibold text-red-700">{pinError}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPinModalOpen(false)}
                  className="h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  className="h-10 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800"
                >
                  {t('unlock')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
