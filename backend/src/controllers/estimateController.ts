import type { Request, Response } from 'express';
import { getDatabase } from '../config/database.ts';
import { HttpError } from '../middleware/errorHandler.ts';
import { calculateLineTotalPaise, rupeesToPaise } from '../utils/currency.ts';

interface EstimateItemInput {
  productId?: number | null;
  productName: string;
  brand: string;
  specification?: string;
  unit?: string;
  quantity: number;
  unitPricePaise?: number;
  unitPriceRupees?: number;
  isSamplePrice?: boolean;
}

export function listEstimates(_req: Request, res: Response): void {
  const db = getDatabase();
  const estimates = db.prepare('SELECT * FROM estimates ORDER BY created_at DESC, id DESC LIMIT 100').all() as Array<
    Record<string, unknown>
  >;

  const itemsStmt = db.prepare('SELECT * FROM estimate_items WHERE estimate_id = ? ORDER BY id ASC');
  const enriched = estimates.map((est) => ({
    ...est,
    items: itemsStmt.all(est.id),
  }));

  res.json({ estimates: enriched });
}

export function getEstimateById(req: Request, res: Response): void {
  const db = getDatabase();
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Invalid estimate ID');
  }
  const estimate = db.prepare('SELECT * FROM estimates WHERE id = ?').get(id);
  if (!estimate) {
    throw new HttpError(404, 'Estimate not found');
  }
  const items = db.prepare('SELECT * FROM estimate_items WHERE estimate_id = ? ORDER BY id ASC').all(id);
  res.json({ estimate: { ...estimate, items } });
}

export function createEstimate(req: Request, res: Response): void {
  const db = getDatabase();
  const {
    customerId = null,
    customerName = 'Walk-in Customer',
    customerPhone = '',
    items,
    discountRupees = 0,
    status = 'confirmed',
    markAsCredit = false,
    dueDate = null,
    reminderDays = 7,
    remindAt = null,
    voiceTranscript = '',
    languageUsed = 'en-IN',
    notes = '',
  } = req.body ?? {};

  if (!Array.isArray(items) || items.length === 0) {
    throw new HttpError(400, 'Estimate must contain at least one item');
  }

  const discountPaise = rupeesToPaise(Number(discountRupees) || 0);
  if (discountPaise < 0) {
    throw new HttpError(400, 'Discount cannot be negative');
  }

  let resolvedCustomerName = String(customerName || 'Walk-in Customer').trim();
  let resolvedCustomerPhone = String(customerPhone || '').trim();
  let validCustomerId: number | null = null;

  if (customerId !== null && customerId !== undefined) {
    const cId = Number(customerId);
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(cId) as
      | { id: number; name: string; phone: string }
      | undefined;
    if (!customer) {
      throw new HttpError(404, 'Selected customer not found');
    }
    validCustomerId = customer.id;
    resolvedCustomerName = customer.name;
    resolvedCustomerPhone = customer.phone;
  }

  if (markAsCredit && !validCustomerId) {
    throw new HttpError(400, 'Please select or create a customer to save as a credit transaction');
  }

  const normalizedItems = (items as EstimateItemInput[]).map((item) => {
    const qty = Number(item.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new HttpError(400, `Invalid quantity for "${item.productName}"`);
    }

    let unitPricePaise: number;
    if (typeof item.unitPricePaise === 'number') {
      unitPricePaise = Math.round(item.unitPricePaise);
    } else if (item.unitPriceRupees !== undefined) {
      unitPricePaise = rupeesToPaise(Number(item.unitPriceRupees));
    } else if (item.productId) {
      const prod = db.prepare('SELECT selling_price_paise FROM products WHERE id = ?').get(item.productId) as
        | { selling_price_paise: number }
        | undefined;
      if (!prod) {
        throw new HttpError(404, `Product ID ${item.productId} not found`);
      }
      unitPricePaise = prod.selling_price_paise;
    } else {
      throw new HttpError(400, `Missing unit price for "${item.productName}"`);
    }

    if (unitPricePaise < 0) {
      throw new HttpError(400, 'Unit price cannot be negative');
    }

    const lineTotalPaise = calculateLineTotalPaise(qty, unitPricePaise);
    return {
      productId: item.productId ?? null,
      productName: String(item.productName).trim(),
      brand: String(item.brand || 'Generic').trim(),
      specification: String(item.specification || '').trim(),
      unit: String(item.unit || 'pcs').trim(),
      quantity: qty,
      unitPricePaise,
      lineTotalPaise,
      isSamplePrice: item.isSamplePrice === false ? 0 : 1,
    };
  });

  const subtotalPaise = normalizedItems.reduce((sum, i) => sum + i.lineTotalPaise, 0);
  const grandTotalPaise = Math.max(0, subtotalPaise - discountPaise);

  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM estimates').get() as { cnt: number };
  const estimateNumber = `ME-EST-${1001 + countRow.cnt}`;
  const effectiveStatus = markAsCredit ? 'converted_to_credit' : status;

  let createdId = 0;
  const saveTransaction = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO estimates (
          estimate_number, customer_id, customer_name_snapshot, customer_phone_snapshot,
          subtotal_paise, discount_paise, grand_total_paise, status,
          voice_transcript, language_used, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        estimateNumber,
        validCustomerId,
        resolvedCustomerName,
        resolvedCustomerPhone,
        subtotalPaise,
        discountPaise,
        grandTotalPaise,
        effectiveStatus,
        String(voiceTranscript || '').trim(),
        String(languageUsed || 'en-IN').trim(),
        String(notes || '').trim()
      );

    createdId = Number(info.lastInsertRowid);

    const insertItem = db.prepare(
      `INSERT INTO estimate_items (
        estimate_id, product_id, product_name, brand, specification, unit,
        quantity, unit_price_paise, line_total_paise, is_sample_price
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const line of normalizedItems) {
      insertItem.run(
        createdId,
        line.productId,
        line.productName,
        line.brand,
        line.specification,
        line.unit,
        line.quantity,
        line.unitPricePaise,
        line.lineTotalPaise,
        line.isSamplePrice
      );
    }

    if (markAsCredit && validCustomerId && grandTotalPaise > 0) {
      const days = Number.isFinite(Number(reminderDays)) && Number(reminderDays) > 0 ? Math.round(Number(reminderDays)) : 7;
      const due = dueDate || new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
      const creditInfo = db.prepare(
        `INSERT INTO credit_transactions (
          customer_id, estimate_id, description, amount_paise, transaction_date, due_date, status, voice_transcript
        ) VALUES (?, ?, ?, ?, date('now'), ?, 'unpaid', ?)`
      ).run(
        validCustomerId,
        createdId,
        `Estimate ${estimateNumber} (${normalizedItems.length} items)`,
        grandTotalPaise,
        due,
        String(voiceTranscript || '').trim()
      );

      db.prepare(
        `UPDATE customers
         SET total_purchases_paise = total_purchases_paise + ?,
             outstanding_balance_paise = outstanding_balance_paise + ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(grandTotalPaise, grandTotalPaise, validCustomerId);

      const finalRemindAt =
        typeof remindAt === 'string' && remindAt.trim()
          ? (remindAt.includes('T') ? remindAt.trim().slice(0, 16) : `${remindAt.trim()}T10:00`)
          : `${due}T10:00`;

      db.prepare(
        `INSERT INTO reminders (
          customer_id, credit_transaction_id, title, notes, amount_paise, remind_at, interval_days, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
      ).run(
        validCustomerId,
        Number(creditInfo.lastInsertRowid),
        `Collect payment from ${resolvedCustomerName} (${estimateNumber})`,
        `Estimate ${estimateNumber} — ${normalizedItems.length} items`,
        grandTotalPaise,
        finalRemindAt,
        days
      );
    }
  });

  saveTransaction();

  const created = db.prepare('SELECT * FROM estimates WHERE id = ?').get(createdId) as Record<
    string,
    unknown
  >;
  const createdItems = db.prepare('SELECT * FROM estimate_items WHERE estimate_id = ? ORDER BY id ASC').all(createdId);
  res.status(201).json({ estimate: { ...created, items: createdItems } });
}

export function updateEstimate(req: Request, res: Response): void {
  const db = getDatabase();
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Invalid estimate ID');
  }

  const existing = db.prepare('SELECT * FROM estimates WHERE id = ?').get(id) as
    | {
        id: number;
        estimate_number: string;
        customer_id: number | null;
        grand_total_paise: number;
        status: string;
      }
    | undefined;

  if (!existing) {
    throw new HttpError(404, 'Estimate not found');
  }

  const {
    customerId,
    customerName,
    customerPhone,
    items,
    discountRupees = 0,
    notes,
  } = req.body ?? {};

  if (!Array.isArray(items) || items.length === 0) {
    throw new HttpError(400, 'Estimate must contain at least one item');
  }

  const discountPaise = rupeesToPaise(Number(discountRupees) || 0);
  if (discountPaise < 0) {
    throw new HttpError(400, 'Discount cannot be negative');
  }

  const normalizedItems = (items as EstimateItemInput[]).map((item) => {
    const qty = Number(item.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new HttpError(400, `Invalid quantity for "${item.productName}"`);
    }
    const unitPricePaise =
      typeof item.unitPricePaise === 'number'
        ? Math.round(item.unitPricePaise)
        : rupeesToPaise(Number(item.unitPriceRupees ?? 0));
    if (unitPricePaise < 0) {
      throw new HttpError(400, 'Unit price cannot be negative');
    }
    return {
      productId: item.productId ?? null,
      productName: String(item.productName).trim(),
      brand: String(item.brand || 'Generic').trim(),
      specification: String(item.specification || '').trim(),
      unit: String(item.unit || 'pcs').trim(),
      quantity: qty,
      unitPricePaise,
      lineTotalPaise: calculateLineTotalPaise(qty, unitPricePaise),
      isSamplePrice: item.isSamplePrice === false ? 0 : 1,
    };
  });

  const subtotalPaise = normalizedItems.reduce((sum, i) => sum + i.lineTotalPaise, 0);
  const grandTotalPaise = Math.max(0, subtotalPaise - discountPaise);

  let resolvedName = typeof customerName === 'string' && customerName.trim() ? customerName.trim() : undefined;
  let resolvedPhone = typeof customerPhone === 'string' ? customerPhone.trim() : undefined;
  let resolvedCustId = existing.customer_id;

  if (customerId !== undefined) {
    if (customerId === null || customerId === '') {
      resolvedCustId = null;
    } else {
      const cust = db.prepare('SELECT id, name, phone FROM customers WHERE id = ?').get(Number(customerId)) as
        | { id: number; name: string; phone: string }
        | undefined;
      if (!cust) {
        throw new HttpError(404, 'Selected customer not found');
      }
      resolvedCustId = cust.id;
      resolvedName = cust.name;
      resolvedPhone = cust.phone;
    }
  }

  const runUpdate = db.transaction(() => {
    db.prepare(
      `UPDATE estimates
       SET customer_id = ?,
           customer_name_snapshot = COALESCE(?, customer_name_snapshot),
           customer_phone_snapshot = COALESCE(?, customer_phone_snapshot),
           subtotal_paise = ?,
           discount_paise = ?,
           grand_total_paise = ?,
           notes = COALESCE(?, notes)
       WHERE id = ?`
    ).run(
      resolvedCustId,
      resolvedName ?? null,
      resolvedPhone ?? null,
      subtotalPaise,
      discountPaise,
      grandTotalPaise,
      notes !== undefined ? String(notes).trim() : null,
      id
    );

    db.prepare('DELETE FROM estimate_items WHERE estimate_id = ?').run(id);
    const insertItem = db.prepare(
      `INSERT INTO estimate_items (
        estimate_id, product_id, product_name, brand, specification, unit,
        quantity, unit_price_paise, line_total_paise, is_sample_price
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const line of normalizedItems) {
      insertItem.run(
        id,
        line.productId,
        line.productName,
        line.brand,
        line.specification,
        line.unit,
        line.quantity,
        line.unitPricePaise,
        line.lineTotalPaise,
        line.isSamplePrice
      );
    }

    // If this estimate is linked to a credit transaction on the same customer, adjust totals cleanly
    if (existing.status === 'converted_to_credit' && existing.customer_id) {
      const delta = grandTotalPaise - existing.grand_total_paise;
      if (delta !== 0) {
        db.prepare(
          `UPDATE credit_transactions SET amount_paise = MAX(1, amount_paise + ?) WHERE estimate_id = ?`
        ).run(delta, id);
        db.prepare(
          `UPDATE customers
           SET total_purchases_paise = MAX(0, total_purchases_paise + ?),
               outstanding_balance_paise = MAX(0, outstanding_balance_paise + ?),
               updated_at = datetime('now')
           WHERE id = ?`
        ).run(delta, delta, existing.customer_id);
      }
    }
  });

  runUpdate();

  const updated = db.prepare('SELECT * FROM estimates WHERE id = ?').get(id) as Record<string, unknown>;
  const updatedItems = db.prepare('SELECT * FROM estimate_items WHERE estimate_id = ? ORDER BY id ASC').all(id);
  res.json({ estimate: { ...updated, items: updatedItems } });
}

export function updateEstimateStatus(req: Request, res: Response): void {
  const db = getDatabase();
  const id = Number(req.params.id);
  const { status } = req.body ?? {};
  const allowed = new Set(['draft', 'confirmed', 'converted_to_credit', 'cancelled']);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Invalid estimate ID');
  }
  if (!allowed.has(status)) {
    throw new HttpError(400, 'Invalid estimate status');
  }

  const info = db.prepare('UPDATE estimates SET status = ? WHERE id = ?').run(status, id);
  if (info.changes === 0) {
    throw new HttpError(404, 'Estimate not found');
  }
  const updated = db.prepare('SELECT * FROM estimates WHERE id = ?').get(id);
  res.json({ estimate: updated });
}
