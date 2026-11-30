import { formatINRPlain } from './formatters.ts';

function toIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

export function downloadReminderIcs(params: {
  id?: number | string;
  title: string;
  customerName: string;
  customerPhone?: string;
  amountPaise: number;
  remindAt: string;
  notes?: string;
  shopName?: string;
}): void {
  const start = new Date(params.remindAt.includes('T') ? params.remindAt : `${params.remindAt}T10:00:00`);
  const validStart = Number.isNaN(start.getTime()) ? new Date(Date.now() + 86400000) : start;
  const end = new Date(validStart.getTime() + 30 * 60000);

  const summary = `${params.title} — ${formatINRPlain(params.amountPaise)}`;
  const descLines = [
    `Customer: ${params.customerName}`,
    params.customerPhone ? `Phone: ${params.customerPhone}` : '',
    `Pending Amount: ${formatINRPlain(params.amountPaise)}`,
    params.notes ? `Notes: ${params.notes}` : '',
    `Shop: ${params.shopName || 'Manisha Electricals'}`,
  ].filter(Boolean);

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Bolo Bill//Manisha Electricals//EN',
    'BEGIN:VEVENT',
    `UID:bolobill-rem-${params.id ?? Date.now()}@manishaelectricals`,
    `DTSTAMP:${toIcsUtc(new Date())}`,
    `DTSTART:${toIcsUtc(validStart)}`,
    `DTEND:${toIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(descLines.join('\n'))}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT30M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(summary)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `reminder-${params.customerName.toLowerCase().replace(/\s+/g, '-')}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function openGoogleCalendarEvent(params: {
  title: string;
  customerName: string;
  customerPhone?: string;
  amountPaise: number;
  remindAt: string;
  notes?: string;
}): void {
  const start = new Date(params.remindAt.includes('T') ? params.remindAt : `${params.remindAt}T10:00:00`);
  const validStart = Number.isNaN(start.getTime()) ? new Date(Date.now() + 86400000) : start;
  const end = new Date(validStart.getTime() + 30 * 60000);

  const text = `${params.title} (${formatINRPlain(params.amountPaise)})`;
  const details = [
    `Customer: ${params.customerName}`,
    params.customerPhone ? `Phone: ${params.customerPhone}` : '',
    `Amount: ${formatINRPlain(params.amountPaise)}`,
    params.notes || '',
  ]
    .filter(Boolean)
    .join('\n');

  const qs = new URLSearchParams({
    action: 'TEMPLATE',
    text,
    dates: `${toIcsUtc(validStart)}/${toIcsUtc(end)}`,
    details,
  });

  window.open(`https://calendar.google.com/calendar/render?${qs.toString()}`, '_blank', 'noopener,noreferrer');
}

