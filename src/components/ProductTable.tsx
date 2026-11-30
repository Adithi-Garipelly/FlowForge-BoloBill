import { Pencil, Trash2 } from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext.tsx';
import type { Product } from '../types/index.ts';
import { formatINR } from '../utils/formatters.ts';

interface ProductTableProps {
  products: Product[];
  onEdit: (product: Product) => void;
  onDelete: (product: Product) => void;
  onQuickAddToEstimate?: (product: Product) => void;
}

export function ProductTable({
  products,
  onEdit,
  onDelete,
  onQuickAddToEstimate,
}: ProductTableProps) {
  const { t } = useI18n();
  if (products.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <p className="text-base font-medium text-slate-800">{t('inv_no_products')}</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
            <tr>
              <th className="px-4 py-3.5">{t('inv_product_spec')}</th>
              <th className="px-4 py-3.5">{t('inv_brand')}</th>
              <th className="px-4 py-3.5">{t('inv_category')}</th>
              <th className="px-4 py-3.5 text-right">{t('inv_selling_price')}</th>
              <th className="px-4 py-3.5 text-right">{t('inv_stock')}</th>
              <th className="px-4 py-3.5 text-right">{t('actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {products.map((product) => {
              const lowStock = product.stock_qty <= 10;
              return (
                <tr key={product.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-slate-900">{product.name}</div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {product.specification || 'Standard'} · Unit: {product.unit}
                      {product.is_sample_price === 1 && ' · Sample rate'}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 font-medium text-slate-800">{product.brand}</td>
                  <td className="px-4 py-3.5 text-slate-600">{product.category}</td>
                  <td className="px-4 py-3.5 text-right font-mono-num font-semibold text-slate-900">
                    {formatINR(product.selling_price_paise)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono-num">
                    <span className={lowStock ? 'font-semibold text-amber-700' : 'text-slate-700'}>
                      {product.stock_qty} {product.unit}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex items-center justify-end gap-2">
                      {onQuickAddToEstimate && (
                        <button
                          type="button"
                          onClick={() => onQuickAddToEstimate(product)}
                          className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap"
                        >
                          {t('inv_add_to_estimate')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEdit(product)}
                        className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        aria-label={`Edit ${product.name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(product)}
                        className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                        aria-label={`Delete ${product.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
