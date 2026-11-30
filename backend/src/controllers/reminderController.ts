import type { Request, Response } from 'express';
import { getDatabase } from '../config/database.ts';
import { HttpError } from '../middleware/errorHandler.ts';
import { rupeesToPaise } from '../utils/currency.ts';

function computeRemindAt(remindAt?: string, afterDays?: number): { remindAt: string; intervalDays: number } {
  const days = Number.isFinite(Number(afterDays)) && Number(afterDays) > 0 ? Math.round(Number(afterDays)) : 7;
  if (typeof remindAt === 'string' && remindAt.trim()) {
    const clean = remindAt.trim();
    return {
      remindAt: clean.includes('T') ? clean.slice(0, 16) : `${clean}T10:00`,
      intervalDays: days,
    };
  }
  const d = new Date();
  d.setDate(d.getDate() + days);
  return {
    remindAt: `${d.toISOString().slice(0, 10)}T10:00`,
    intervalDays: days,
  };
}

export function listReminders(req: Request, res: Response): void {
  const db = getDatabase();
  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';

  const where = statusFilter && statusFilter !== 'all' ? 'WHERE r.status = ?' : '';
  const params = statusFilter && statusFilter !== 'all' ? [statusFilter] : [];

  const reminders = db
    .prepare(
      `SELECT r.*, c.name as customer_name, c.phone as customer_phone, c.outstanding_balance_paise
       FROM reminders r
       JOIN customers c ON c.id = r.customer_id
       ${where}
       ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.remind_at ASC, r.id DESC`
    )
    .all(...params);

  res.json({ reminders });
}

export function createReminder(req: Request, res: Response): void {
  const db = getDatabase();
  const {
    customerId,
    creditTransactionId = null,
    title,
    notes = '',
    amountRupees,
    amountPaise: bodyPaise,
    remindAt,
    afterDays,
  } = req.body ?? {};

  const cId = Number(customerId);
  if (!Number.isInteger(cId) || cId <= 0) {
    throw new HttpError(400, 'Valid customerId is required');
  }

  const customer = db
    .prepare('SELECT id, name, phone, outstanding_balance_paise FROM customers WHERE id = ?')
    .get(cId) as { id: number; name: string; phone: string; outstanding_balance_paise: number } | undefined;

  if (!customer) {
    throw new HttpError(404, 'Customer not found');
  }

  let amountPaise = customer.outstanding_balance_paise;
  if (typeof bodyPaise === 'number') {
    amountPaise = Math.max(0, Math.round(bodyPaise));
  } else if (amountRupees !== undefined && amountRupees !== '') {
    amountPaise = Math.max(0, rupeesToPaise(Number(amountRupees)));
  }

  const cleanTitle =
    typeof title === 'string' && title.trim()
      ? title.trim()
      : `Collect payment from ${customer.name}`;

  const schedule = computeRemindAt(remindAt, afterDays);

  const info = db
    .prepare(
      `INSERT INTO reminders (
        customer_id, credit_transaction_id, title, notes, amount_paise, remind_at, interval_days, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
    )
    .run(
      cId,
      creditTransactionId ? Number(creditTransactionId) : null,
      cleanTitle,
      String(notes || '').trim(),
      amountPaise,
      schedule.remindAt,
      schedule.intervalDays
    );

  const created = db
    .prepare(
      `SELECT r.*, c.name as customer_name, c.phone as customer_phone, c.outstanding_balance_paise
       FROM reminders r
       JOIN customers c ON c.id = r.customer_id
       WHERE r.id = ?`
    )
    .get(info.lastInsertRowid);

  res.status(201).json({ reminder: created });
}

export function updateReminder(req: Request, res: Response): void {
  const db = getDatabase();
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Invalid reminder ID');
  }

  const existing = db.prepare('SELECT * FROM reminders WHERE id = ?').get(id) as
    | {
        id: number;
        title: string;
        notes: string;
        remind_at: string;
        interval_days: number;
        status: string;
      }
    | undefined;

  if (!existing) {
    throw new HttpError(404, 'Reminder not found');
  }

  const { status, remindAt, snoozeDays, title, notes } = req.body ?? {};
  const allowedStatus = new Set(['pending', 'completed', 'dismissed']);

  let nextStatus = existing.status;
  if (typeof status === 'string') {
    if (!allowedStatus.has(status)) {
      throw new HttpError(400, 'Invalid reminder status');
    }
    nextStatus = status;
  }

  let nextRemindAt = existing.remind_at;
  let nextInterval = existing.interval_days;
  if (typeof snoozeDays === 'number' && Number.isFinite(snoozeDays) && snoozeDays > 0) {
    const baseDate = new Date();
    baseDate.setDate(baseDate.getDate() + Math.round(snoozeDays));
    const timePart = existing.remind_at.includes('T') ? existing.remind_at.split('T')[1] : '10:00';
    nextRemindAt = `${baseDate.toISOString().slice(0, 10)}T${timePart.slice(0, 5)}`;
    nextInterval = Math.round(snoozeDays);
    nextStatus = 'pending';
  } else if (typeof remindAt === 'string' && remindAt.trim()) {
    nextRemindAt = remindAt.includes('T') ? remindAt.trim().slice(0, 16) : `${remindAt.trim()}T10:00`;
  }

  const nextTitle = typeof title === 'string' && title.trim() ? title.trim() : existing.title;
  const nextNotes = notes !== undefined ? String(notes).trim() : existing.notes;

  db.prepare(
    `UPDATE reminders
     SET title = ?, notes = ?, remind_at = ?, interval_days = ?, status = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(nextTitle, nextNotes, nextRemindAt, nextInterval, nextStatus, id);

  const updated = db
    .prepare(
      `SELECT r.*, c.name as customer_name, c.phone as customer_phone, c.outstanding_balance_paise
       FROM reminders r
       JOIN customers c ON c.id = r.customer_id
       WHERE r.id = ?`
    )
    .get(id);

  res.json({ reminder: updated });
}

export function deleteReminder(req: Request, res: Response): void {
  const db = getDatabase();
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Invalid reminder ID');
  }
  const info = db.prepare('DELETE FROM reminders WHERE id = ?').run(id);
  if (info.changes === 0) {
    throw new HttpError(404, 'Reminder not found');
  }
  res.json({ deleted: true, id });
}

