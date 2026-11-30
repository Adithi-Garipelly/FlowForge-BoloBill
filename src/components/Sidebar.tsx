import {
  BarChart3,
  BellRing,
  ClockAlert,
  FileText,
  IndianRupee,
  LayoutDashboard,
  Package,
  Users,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext.tsx';
import type { TranslationKey } from '../i18n/translations.ts';
import type { PageId } from '../types/index.ts';

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  shopName: string;
  cityState: string;
  dueReminderCount?: number;
}

const NAV_ITEMS: Array<{ id: PageId; labelKey: TranslationKey; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', labelKey: 'nav_dashboard', icon: LayoutDashboard },
  { id: 'estimates', labelKey: 'nav_estimates', icon: FileText },
  { id: 'inventory', labelKey: 'nav_inventory', icon: Package },
  { id: 'customers', labelKey: 'nav_customers', icon: Users },
  { id: 'dues', labelKey: 'nav_dues', icon: ClockAlert },
  { id: 'collections', labelKey: 'nav_collections', icon: IndianRupee },
  { id: 'reminders', labelKey: 'nav_reminders', icon: BellRing },
  { id: 'reports', labelKey: 'nav_reports', icon: BarChart3 },
];

export function Sidebar({
  activePage,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  shopName,
  cityState,
  dueReminderCount = 0,
}: SidebarProps) {
  const { t } = useI18n();
  const handleSelect = (id: PageId) => {
    onNavigate(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-slate-900 text-slate-100 transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-5">
          <div className="flex items-center gap-3 min-w-0">
            <img src="/logo.svg" alt="Bolo Bill" className="h-9 w-9 shrink-0 rounded-lg" />
            <div className="min-w-0">
              <div className="font-display text-lg font-bold tracking-tight text-white truncate">
                Bolo Bill
              </div>
              <div className="text-xs text-slate-400 truncate">{shopName}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-3 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="truncate flex-1">{t(item.labelKey)}</span>
                {item.id === 'reminders' && dueReminderCount > 0 && (
                  <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-slate-950">
                    {dueReminderCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 px-5 py-4 text-xs text-slate-400">
          <div className="font-medium text-slate-200">{shopName}</div>
          <div className="mt-0.5">{cityState}</div>
        </div>
      </aside>
    </>
  );
}
