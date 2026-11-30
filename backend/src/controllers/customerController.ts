import type { Request, Response } from 'express';
import { getDatabase } from '../config/database.ts';
import { HttpError } from '../middleware/errorHandler.ts';

export function listCustomers(req: Request, res: Response): void {
  const db = getDatabase();
  const { search } = req.query;

  if (typeof search === 'string' && search.trim()) {
    const q = `%${search.trim()}%`;
    const rows = db
      .prepare(
        'SELECT * FROM customers WHERE name LIKE ? OR phone LIKE ? OR address LIKE ? ORDER BY outstanding_balance_paise DESC, name ASC'
      )
      .all(q, q, q);
    res.json({ customers: rows });
    return;
  }

  const rows = db
    .prepare('SELECT * FROM customers ORDER BY outstanding_balance_paise DESC, name ASC')
    .all();
  res.json({ customers: rows });
}

export function createCustomer(req: Request, res: Response): void {
  const db = getDatabase();
  const { name, phone = '', address = '', notes = '' } = req.body ?? {};
  if (typeof name !== 'string' || !name.trim()) {
    throw new HttpError(400, 'Customer name is required');
  }

  const info = db
    .prepare('INSERT INTO customers (name, phone, address, notes) VALUES (?, ?, ?, ?)')
    .run(name.trim(), String(phone).trim(), String(address).trim(), String(notes).trim());

  const created = db.prepare('SELECT * FROM customers WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ customer: created });
}

export function getCustomerById(req: Request, res: Response): void {
  const db = getDatabase();
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Invalid customer ID');
  }

  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  if (!customer) {
    throw new HttpError(404, 'Customer not found');
  }

  const creditTransactions = db
    .prepare('SELECT * FROM credit_transactions WHERE customer_id = ? ORDER BY transaction_date DESC, id DESC')
    .all(id);
  const payments = db
    .prepare('SELECT * FROM payments WHERE customer_id = ? ORDER BY payment_date DESC, id DESC')
    .all(id);
  const estimates = db
    .prepare('SELECT * FROM estimates WHERE customer_id = ? ORDER BY created_at DESC, id DESC')
    .all(id);

  res.json({
    customer,
    creditTransactions,
    payments,
    estimates,
  });
}

export function updateCustomer(req: Request, res: Response): void {
  const db = getDatabase();
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Invalid customer ID');
  }
  const existing = db.prepare('SELECT * FROM customers WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    throw new HttpError(404, 'Customer not found');
  }

  const { name, phone, address, notes } = req.body ?? {};
  const cleanName = typeof name === 'string' && name.trim() ? name.trim() : existing.name;
  const cleanPhone = phone !== undefined ? String(phone).trim() : existing.phone;
  const cleanAddress = address !== undefined ? String(address).trim() : existing.address;
  const cleanNotes = notes !== undefined ? String(notes).trim() : existing.notes;

  db.prepare(
    "UPDATE customers SET name = ?, phone = ?, address = ?, notes = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(cleanName, cleanPhone, cleanAddress, cleanNotes, id);

  const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  res.json({ customer: updated });
}
