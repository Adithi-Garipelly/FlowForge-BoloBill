import type { BusinessSettings, EstimateItem } from '../types/index.ts';
import { formatDate, formatINRPlain } from './formatters.ts';

export function normalizeIndianPhone(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

export function buildEstimateWhatsAppText(params: {
  estimateNumber: string;
  dateStr: string;
  customerName: string;
  items: EstimateItem[];
  subtotalPaise: number;
  discountPaise: number;
  grandTotalPaise: number;
  isCredit?: boolean;
  dueDate?: string | null;
  settings?: BusinessSettings | null;
}): string {
  const shopName = params.settings?.shop_name || 'Manisha Electricals';
  const shopPhone = params.settings?.phone || '+91 98480 12345';
  const shopAddress = `${params.settings?.address || 'Main Road, Near Bus Stand'}, ${params.settings?.city || 'Nirmal'}`;

  const itemLines = params.items.map(
    (item, idx) =>
      `${idx + 1}. ${item.brand} ${item.product_name}${item.specification ? ` (${item.specification})` : ''} — ${item.quantity} ${item.unit} × ${formatINRPlain(item.unit_price_paise)} = *${formatINRPlain(item.line_total_paise)}*`
  );

  const lines = [
    `*${shopName}*`,
    `${shopAddress} | Ph: ${shopPhone}`,
    `--------------------------------`,
    `*Estimate / Bill:* ${params.estimateNumber}`,
    `*Date:* ${formatDate(params.dateStr)}`,
    `*Customer:* ${params.customerName || 'Walk-in Customer'}`,
    ``,
    `*Items:*`,
    ...itemLines,
    `--------------------------------`,
    `Subtotal: ${formatINRPlain(params.subtotalPaise)}`,
  ];

  if (params.discountPaise > 0) {
    lines.push(`Owner Discount: - ${formatINRPlain(params.discountPaise)}`);
  }

  lines.push(`*Final Total: ${formatINRPlain(params.grandTotalPaise)}*`);

  if (params.isCredit) {
    lines.push(
      `Status: Credit (To Pay)${params.dueDate ? ` · Due by ${formatDate(params.dueDate)}` : ''}`
    );
  }

  lines.push(``, `Thank you for shopping with ${shopName}!`);
  return lines.join('\n');
}

export function buildReminderWhatsAppText(params: {
  customerName: string;
  amountPaise: number;
  dueDate?: string | null;
  settings?: BusinessSettings | null;
}): string {
  const shopName = params.settings?.shop_name || 'Manisha Electricals';
  const shopPhone = params.settings?.phone || '+91 98480 12345';
  const duePart = params.dueDate ? ` (due on ${formatDate(params.dueDate)})` : '';
  return [
    `Namaste ${params.customerName},`,
    ``,
    `Friendly reminder from *${shopName}* regarding your pending balance of *${formatINRPlain(params.amountPaise)}*${duePart}.`,
    ``,
    `Please let us know when you plan to settle via Cash or UPI. For any queries, call ${shopPhone}.`,
    `Thank you!`,
  ].join('\n');
}

export function openWhatsAppChat(rawPhone: string, messageText: string): boolean {
  const normalized = normalizeIndianPhone(rawPhone);
  if (normalized.length < 10) {
    return false;
  }
  const url = `https://wa.me/${normalized}?text=${encodeURIComponent(messageText)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}

