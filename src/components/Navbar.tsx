import { Lock, Menu, Mic, Unlock } from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext.tsx';
import type { TranslationKey } from '../i18n/translations.ts';
import type { LanguageCode, PageId, UserRole } from '../types/index.ts';

interface NavbarProps {
  activePage: PageId;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  userRole: UserRole;
  onToggleRole: () => void;
  onOpenMobileMenu: () => void;
  onQuickEstimate: () => void;
  shopName: string;
}

const PAGE_TITLE_KEYS: Record<PageId, TranslationKey> = {
  dashboard: 'title_dashboard',
  estimates: 'title_estimates',
  inventory: 'title_inventory',
  customers: 'title_customers',
  dues: 'title_dues',
  collections: 'title_collections',
  reminders: 'title_reminders',
  reports: 'title_reports',
};

export function Navbar({
  activePage,
  language,
  onLanguageChange,
  userRole,
  onToggleRole,
  onOpenMobileMenu,
  onQuickEstimate,
  shopName,
}: NavbarProps) {
  const { t } = useI18n();
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <div className="text-xs font-medium text-slate-500 truncate">{shopName}</div>
          <h1 className="font-display text-lg font-bold text-slate-900 truncate sm:text-xl">
            {t(PAGE_TITLE_KEYS[activePage])}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onToggleRole}
          title={
            userRole === 'owner'
              ? 'Owner Mode active (click to switch to Worker Mode)'
              : 'Worker Mode active (click to unlock Owner Mode)'
          }
          className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
            userRole === 'owner'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
              : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
          }`}
        >
          {userRole === 'owner' ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
          <span>{userRole === 'owner' ? t('owner_mode') : t('worker_mode')}</span>
        </button>

        <label className="sr-only" htmlFor="voice-language-select">
          Voice language
        </label>
        <select
          id="voice-language-select"
          value={language}
          onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
        >
          <option value="en-IN">English</option>
          <option value="te-IN">తెలుగు (Telugu)</option>
          <option value="hi-IN">हिन्दी (Hindi)</option>
          <option value="auto">Mixed (Auto)</option>
        </select>

        <button
          type="button"
          onClick={onQuickEstimate}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <Mic className="h-4 w-4" />
          <span className="hidden sm:inline">{t('new_estimate')}</span>
          <span className="sm:hidden">{t('estimate_short')}</span>
        </button>
      </div>
    </header>
  );
}
