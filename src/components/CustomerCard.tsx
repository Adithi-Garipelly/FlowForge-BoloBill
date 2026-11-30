import { IndianRupee, Phone, ReceiptText } from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext.tsx';
import type { Customer } from '../types/index.ts';
import { formatDate, formatINR } from '../utils/formatters.ts';

interface CustomerCardProps {
  customer: Customer;
  onViewLedger: (customer: Customer) => void;
  onRecordPayment: (customer: Customer) => void;
}

export function CustomerCard({
  customer,
  onViewLedger,
  onRecordPayment,
}: CustomerCardProps) {
  const { t } = useI18n();
  const hasDue = customer.outstanding_balance_paise > 0;

  return (
    <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-slate-900 truncate">
              {customer.name}
            </h3>
            <div className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
              <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="font-mono-num">{customer.phone || 'No phone saved'}</span>
            </div>
          </div>
          <span
            className={`text-xs font-semibold whitespace-nowrap ${
              hasDue ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {hasDue ? t('cust_pending_due') : t('cust_settled')}
          </span>
        </div>

        {customer.address && (
          <p className="mt-2 text-xs text-slate-500">{customer.address}</p>
        )}

        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-xs">
          <div>
            <div className="text-slate-500">{t('cust_purchased')}</div>
            <div className="mt-0.5 font-mono-num font-semibold text-slate-900">
              {formatINR(customer.total_purchases_paise)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">{t('cust_paid')}</div>
            <div className="mt-0.5 font-mono-num font-semibold text-emerald-700">
              {formatINR(customer.total_paid_paise)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">{t('cust_balance')}</div>
            <div
              className={`mt-0.5 font-mono-num font-bold ${
                hasDue ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {formatINR(customer.outstanding_balance_paise)}
            </div>
          </div>
        </div>

        {customer.next_due_date && hasDue && (
          <div className="mt-2 text-xs text-slate-500">
            {t('cust_next_due')} <span className="font-medium text-slate-700">{formatDate(customer.next_due_date)}</span>
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center gap-2 pt-2">
        <button
          type="button"
          onClick={() => onViewLedger(customer)}
          className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
        >
          <ReceiptText className="h-4 w-4" />
          <span>{t('cust_history')}</span>
        </button>
        {hasDue && (
          <button
            type="button"
            onClick={() => onRecordPayment(customer)}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
          >
            <IndianRupee className="h-4 w-4" />
            <span>{t('collect')}</span>
          </button>
        )}
      </div>
    </div>
  );
}
