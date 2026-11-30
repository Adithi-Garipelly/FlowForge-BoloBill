import type { EstimateItem, Product, VoiceInterpretResponse } from '../types/index.ts';
import { api } from './api.ts';

export async function interpretCommand(transcript: string): Promise<VoiceInterpretResponse> {
  return api.interpretVoice(transcript);
}

export function productToEstimateItem(product: Product, quantity: number): EstimateItem {
  const qty = Math.max(0.01, quantity);
  return {
    product_id: product.id,
    product_name: product.name,
    brand: product.brand,
    specification: product.specification,
    unit: product.unit,
    quantity: qty,
    unit_price_paise: product.selling_price_paise,
    line_total_paise: Math.round(qty * product.selling_price_paise),
    is_sample_price: product.is_sample_price,
  };
}

export function applyEstimateModification(
  items: EstimateItem[],
  modification: { action: 'add_more' | 'set_quantity' | 'remove'; targetQuery: string; quantity?: number }
): { updatedItems: EstimateItem[]; feedback: string } {
  const queryWords = modification.targetQuery
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .map((w) => (w.endsWith('s') && w.length > 3 ? w.slice(0, -1) : w));

  const idx = items.findIndex((item) => {
    const haystack = `${item.product_name} ${item.brand} ${item.specification}`.toLowerCase();
    return queryWords.some((w) => haystack.includes(w));
  });

  if (idx === -1) {
    return {
      updatedItems: items,
      feedback: `Could not find "${modification.targetQuery}" in the current estimate.`,
    };
  }

  const target = items[idx];

  if (modification.action === 'remove') {
    const next = items.filter((_, i) => i !== idx);
    return {
      updatedItems: next,
      feedback: `Removed ${target.brand} ${target.product_name} from the estimate.`,
    };
  }

  if (modification.action === 'add_more') {
    const delta = modification.quantity ?? 1;
    const newQty = target.quantity + delta;
    const next = items.map((item, i) =>
      i === idx
        ? {
            ...item,
            quantity: newQty,
            line_total_paise: Math.round(newQty * item.unit_price_paise),
          }
        : item
    );
    return {
      updatedItems: next,
      feedback: `Updated ${target.brand} ${target.product_name} quantity to ${newQty}.`,
    };
  }

  // set_quantity
  const newQty = Math.max(1, modification.quantity ?? 1);
  const next = items.map((item, i) =>
    i === idx
      ? {
          ...item,
          quantity: newQty,
          line_total_paise: Math.round(newQty * item.unit_price_paise),
        }
      : item
  );
  return {
    updatedItems: next,
    feedback: `Set ${target.brand} ${target.product_name} quantity to ${newQty}.`,
  };
}
