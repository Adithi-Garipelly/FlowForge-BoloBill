import type { Request, Response } from 'express';
import { getDatabase } from '../config/database.ts';
import { HttpError } from '../middleware/errorHandler.ts';
import { formatINRFromPaise, rupeesToPaise } from '../utils/currency.ts';

export function listDues(req: Request, res: Response): void {
  const db = getDatabase();
  const minRupees = Number(req.query.minAmount ?? 0);
  const minPaise = Number.isFinite(minRupees) && minRupees > 0 ? rupeesToPaise(minRupees) : 0;
  const dueTodayOnly = req.query.dueToday === 'true';

  if (dueTodayOnly) {
    const today = new Date().toISOString().slice(0, 10);
    const rows = db
      .prepare(
        `SELECT c.*, MIN(ct.due_date) as next_due_date
         FROM customers c
         JOIN credit_transactions ct ON ct.customer_id = c.id
         WHERE c.outstanding_balance_paise > ? AND ct.status != 'paid' AND (ct.due_date IS NULL OR ct.due_date <= ?)
         GROUP BY c.id
         ORDER BY c.outstanding_balance_paise DESC`
      )
      .all(minPaise, today);
    res.json({ dues: rows });
    return;
  }

  const rows = db
    .prepare(
      `SELECT c.*,
              (SELECT MIN(due_date) FROM credit_transactions ct WHERE ct.customer_id = c.id AND ct.status != 'paid') as next_due_date
       FROM customers c
       WHERE c.outstanding_balance_paise > ?
       ORDER BY c.outstanding_balance_paise DESC`
    )
    .all(minPaise);

  res.json({ dues: rows });
}

export function createCreditTransaction(req: Request, res: Response): void {
  const db = getDatabase();
  const {
    customerId,
    customerName,
    customerPhone = '',
    description,
    amountRupees,
    amountPaise: bodyPaise,
    dueDate,
    reminderDays = 7,
    remindAt,
    voiceTranscript = '',
  } = req.body ?? {};

  const amountPaise =
    typeof bodyPaise === 'number' ? Math.round(bodyPaise) : rupeesToPaise(Number(amountRupees));

  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new HttpError(400, 'Credit amount must be greater than zero');
  }

  const cleanDesc =
    typeof description === 'string' && description.trim()
      ? description.trim()
      : 'Credit purchase';

  let resolvedCustomerId: number;
  let customerRecord: Record<string, unknown> | undefined;

  const runTx = db.transaction(() => {
    if (customerId) {
      const existing = db.prepare('SELECT * FROM customers WHERE id = ?').get(Number(customerId)) as
        | { id: number }
        | undefined;
      if (!existing) {
        throw new HttpError(404, 'Customer not found');
      }
      resolvedCustomerId = existing.id;
    } else if (typeof customerName === 'string' && customerName.trim()) {
      const existingByName = db
        .prepare('SELECT * FROM customers WHERE LOWER(name) = LOWER(?)')
        .get(customerName.trim()) as { id: number } | undefined;

      if (existingByName) {
        resolvedCustomerId = existingByName.id;
      } else {
        const created = db
          .prepare('INSERT INTO customers (name, phone) VALUES (?, ?)')
          .run(customerName.trim(), String(customerPhone || '').trim());
        resolvedCustomerId = Number(created.lastInsertRowid);
      }
    } else {
      throw new HttpError(400, 'Customer ID or customer name is required');
    }

    const days =
      Number.isFinite(Number(reminderDays)) && Number(reminderDays) > 0 ? Math.round(Number(reminderDays)) : 7;
    const cleanDue = dueDate || new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

    const creditInfo = db.prepare(
      `INSERT INTO credit_transactions (
        customer_id, description, amount_paise, transaction_date, due_date, status, voice_transcript
      ) VALUES (?, ?, ?, date('now'), ?, 'unpaid', ?)`
    ).run(resolvedCustomerId, cleanDesc, amountPaise, cleanDue, String(voiceTranscript || '').trim());

    db.prepare(
      `UPDATE customers
       SET total_purchases_paise = total_purchases_paise + ?,
           outstanding_balance_paise = outstanding_balance_paise + ?,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(amountPaise, amountPaise, resolvedCustomerId);

    customerRecord = db.prepare('SELECT * FROM customers WHERE id = ?').get(resolvedCustomerId) as Record<
      string,
      unknown
    >;

    const finalRemindAt =
      typeof remindAt === 'string' && remindAt.trim()
        ? (remindAt.includes('T') ? remindAt.trim().slice(0, 16) : `${remindAt.trim()}T10:00`)
        : `${cleanDue}T10:00`;

    db.prepare(
      `INSERT INTO reminders (
        customer_id, credit_transaction_id, title, notes, amount_paise, remind_at, interval_days, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
    ).run(
      resolvedCustomerId,
      Number(creditInfo.lastInsertRowid),
      `Collect payment from ${String(customerRecord.name || 'Customer')}`,
      cleanDesc,
      amountPaise,
      finalRemindAt,
      days
    );
  });

  runTx();
  res.status(201).json({ customer: customerRecord });
}

export function listPayments(_req: Request, res: Response): void {
  const db = getDatabase();
  const payments = db
    .prepare(
      `SELECT p.*, c.name as customer_name, c.phone as customer_phone, c.outstanding_balance_paise as current_balance_paise
       FROM payments p
       JOIN customers c ON c.id = p.customer_id
       ORDER BY p.payment_date DESC, p.id DESC
       LIMIT 100`
    )
    .all();
  res.json({ payments });
}

export function recordPayment(req: Request, res: Response): void {
  const db = getDatabase();
  const {
    customerId,
    amountRupees,
    amountPaise: bodyPaise,
    paymentMode = 'cash',
    referenceNote = '',
    idempotencyKey,
    voiceTranscript = '',
    allowOverpayment = false,
  } = req.body ?? {};

  const cId = Number(customerId);
  if (!Number.isInteger(cId) || cId <= 0) {
    throw new HttpError(400, 'Valid customer ID is required');
  }

  const amountPaise =
    typeof bodyPaise === 'number' ? Math.round(bodyPaise) : rupeesToPaise(Number(amountRupees));

  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new HttpError(400, 'Payment amount must be strictly greater than zero');
  }

  const allowedModes = new Set(['cash', 'upi', 'bank_transfer', 'cheque']);
  if (!allowedModes.has(paymentMode)) {
    throw new HttpError(400, 'Invalid payment mode');
  }

  // Prevent accidental duplicate payments via idempotency key
  if (typeof idempotencyKey === 'string' && idempotencyKey.trim()) {
    const dup = db
      .prepare('SELECT * FROM payments WHERE idempotency_key = ?')
      .get(idempotencyKey.trim());
    if (dup) {
      throw new HttpError(409, 'Duplicate payment submission blocked');
    }
  }

  let createdPayment: Record<string, unknown> | undefined;
  let updatedCustomer: Record<string, unknown> | undefined;

  const runPayment = db.transaction(() => {
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(cId) as
      | { id: number; name: string; outstanding_balance_paise: number }
      | undefined;

    if (!customer) {
      throw new HttpError(404, 'Customer not found');
    }

    if (customer.outstanding_balance_paise <= 0) {
      throw new HttpError(400, `${customer.name} has no pending dues (balance is ₹0)`);
    }

    if (amountPaise > customer.outstanding_balance_paise && !allowOverpayment) {
      throw new HttpError(
        400,
        `Payment ${formatINRFromPaise(amountPaise)} exceeds ${customer.name}'s outstanding balance of ${formatINRFromPaise(customer.outstanding_balance_paise)}`
      );
    }

    // Check recent identical payment within 15 seconds to guard against accidental double click even without key
    const recentSame = db
      .prepare(
        `SELECT id FROM payments
         WHERE customer_id = ? AND amount_paise = ? AND created_at >= datetime('now', '-15 seconds')`
      )
      .get(cId, amountPaise);
    if (recentSame) {
      throw new HttpError(
        409,
        'An identical payment for this customer was just recorded. Duplicate payment prevented.'
      );
    }

    const newBalance = Math.max(0, customer.outstanding_balance_paise - amountPaise);

    // Find oldest open credit transaction to link and update status
    const openCredit = db
      .prepare(
        `SELECT id, amount_paise FROM credit_transactions
         WHERE customer_id = ? AND status != 'paid'
         ORDER BY transaction_date ASC, id ASC LIMIT 1`
      )
      .get(cId) as { id: number; amount_paise: number } | undefined;

    const info = db
      .prepare(
        `INSERT INTO payments (
          customer_id, credit_transaction_id, amount_paise, payment_mode,
          reference_note, idempotency_key, voice_transcript, payment_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, date('now'))`
      )
      .run(
        cId,
        openCredit?.id ?? null,
        amountPaise,
        paymentMode,
        String(referenceNote || '').trim(),
        typeof idempotencyKey === 'string' && idempotencyKey.trim() ? idempotencyKey.trim() : null,
        String(voiceTranscript || '').trim()
      );

    db.prepare(
      `UPDATE customers
       SET total_paid_paise = total_paid_paise + ?,
           outstanding_balance_paise = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(amountPaise, newBalance, cId);

    // Update credit_transaction status and reminders cleanly
    if (newBalance === 0) {
      db.prepare("UPDATE credit_transactions SET status = 'paid' WHERE customer_id = ?").run(cId);
      db.prepare(
        "UPDATE reminders SET status = 'completed', amount_paise = 0, updated_at = datetime('now') WHERE customer_id = ? AND status = 'pending'"
      ).run(cId);
    } else {
      if (openCredit) {
        db.prepare("UPDATE credit_transactions SET status = 'partial' WHERE id = ?").run(openCredit.id);
      }
      db.prepare(
        "UPDATE reminders SET amount_paise = ?, updated_at = datetime('now') WHERE customer_id = ? AND status = 'pending'"
      ).run(newBalance, cId);
    }

    createdPayment = db.prepare('SELECT * FROM payments WHERE id = ?').get(info.lastInsertRowid) as Record<
      string,
      unknown
    >;
    updatedCustomer = db.prepare('SELECT * FROM customers WHERE id = ?').get(cId) as Record<string, unknown>;
  });

  runPayment();
  res.status(201).json({
    payment: createdPayment,
    customer: updatedCustomer,
  });
}
