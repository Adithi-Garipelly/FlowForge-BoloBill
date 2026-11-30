import { jsPDF } from 'jspdf';
import type { BusinessSettings, EstimateItem } from '../types/index.ts';

export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

export function formatINR(paise: number): string {
  const rupees = paiseToRupees(paise);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: rupees % 1 === 0 ? 0 : 2,
  }).format(rupees);
}

export function formatINRPlain(paise: number): string {
  const rupees = paiseToRupees(paise);
  return (
    'Rs. ' +
    new Intl.NumberFormat('en-IN', {
      maximumFractionDigits: rupees % 1 === 0 ? 0 : 2,
    }).format(rupees)
  );
}

export function formatDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const parsed = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function generatePdfQuotation(params: {
  estimateNumber: string;
  dateStr: string;
  customerName: string;
  customerPhone?: string;
  items: EstimateItem[];
  subtotalPaise: number;
  discountPaise: number;
  grandTotalPaise: number;
  settings?: BusinessSettings | null;
}): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const shopName = params.settings?.shop_name || 'Manisha Electricals';
  const address = `${params.settings?.address || 'Main Road, Near Bus Stand'}, ${params.settings?.city || 'Nirmal'}, ${params.settings?.state || 'Telangana'}`;
  const phone = params.settings?.phone || '+91 98480 12345';

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 92, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(shopName.toUpperCase(), 40, 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(address, 40, 56);
  doc.text(`Phone: ${phone}`, 40, 72);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('QUOTATION / ESTIMATE', pageWidth - 40, 38, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Estimate #: ${params.estimateNumber}`, pageWidth - 40, 56, { align: 'right' });
  doc.text(`Date: ${formatDate(params.dateStr)}`, pageWidth - 40, 72, { align: 'right' });

  // Customer info block
  doc.setTextColor(15, 23, 42);
  doc.setFillColor(248, 250, 252);
  doc.rect(40, 110, pageWidth - 80, 52, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.rect(40, 110, pageWidth - 80, 52, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('BILLED TO CUSTOMER', 52, 128);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(params.customerName || 'Walk-in Customer', 52, 146);
  if (params.customerPhone) {
    doc.text(`Phone: ${params.customerPhone}`, pageWidth - 52, 146, { align: 'right' });
  }

  // Table header
  let y = 186;
  doc.setFillColor(30, 58, 138);
  doc.rect(40, y, pageWidth - 80, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('#', 50, y + 17);
  doc.text('PRODUCT / ITEM', 72, y + 17);
  doc.text('BRAND', 255, y + 17);
  doc.text('QTY', 345, y + 17, { align: 'right' });
  doc.text('RATE', 430, y + 17, { align: 'right' });
  doc.text('TOTAL', pageWidth - 50, y + 17, { align: 'right' });

  y += 26;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'normal');

  params.items.forEach((item, index) => {
    if (y > 730) {
      doc.addPage();
      y = 48;
    }
    const rowBg = index % 2 === 1;
    if (rowBg) {
      doc.setFillColor(248, 250, 252);
      doc.rect(40, y, pageWidth - 80, 26, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(40, y + 26, pageWidth - 40, y + 26);

    doc.setFontSize(9.5);
    doc.text(String(index + 1), 50, y + 17);
    const label = item.specification
      ? `${item.product_name} (${item.specification})`
      : item.product_name;
    doc.text(label.slice(0, 36), 72, y + 17);
    doc.text(item.brand.slice(0, 16), 255, y + 17);
    doc.text(`${item.quantity} ${item.unit}`, 345, y + 17, { align: 'right' });
    doc.text(formatINRPlain(item.unit_price_paise), 430, y + 17, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(formatINRPlain(item.line_total_paise), pageWidth - 50, y + 17, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    y += 26;
  });

  // Totals block
  y += 20;
  const summaryX = pageWidth - 230;
  doc.setFontSize(10);
  doc.text('Subtotal:', summaryX, y);
  doc.text(formatINRPlain(params.subtotalPaise), pageWidth - 50, y, { align: 'right' });

  if (params.discountPaise > 0) {
    y += 18;
    doc.text('Discount:', summaryX, y);
    doc.text(`- ${formatINRPlain(params.discountPaise)}`, pageWidth - 50, y, { align: 'right' });
  }

  y += 16;
  doc.setFillColor(15, 23, 42);
  doc.rect(summaryX - 12, y, 202, 32, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('GRAND TOTAL', summaryX, y + 20);
  doc.text(formatINRPlain(params.grandTotalPaise), pageWidth - 50, y + 20, { align: 'right' });

  // Footer note
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    'Generated via Bolo Bill — Manisha Electricals, Nirmal, Telangana. Prices shown are quotation rates subject to confirmation.',
    40,
    800
  );

  doc.save(`${params.estimateNumber}.pdf`);
}
