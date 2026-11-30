import type { Request, Response } from 'express';
import { getDatabase } from '../config/database.ts';
import { HttpError } from '../middleware/errorHandler.ts';

export function getDashboard(_req: Request, res: Response): void {
  const db = getDatabase();

  const salesTodayRow = db
    .prepare(
      `SELECT COALESCE(SUM(grand_total_paise), 0) as total_paise, COUNT(*) as count_today
       FROM estimates
       WHERE date(created_at) = date('now') AND status != 'cancelled'`
    )
    .get() as { total_paise: number; count_today: number };

  const totalEstimatesRow = db
    .prepare("SELECT COUNT(*) as total_count FROM estimates WHERE status != 'cancelled'")
    .get() as { total_count: number };

  const pendingDuesRow = db
    .prepare('SELECT COALESCE(SUM(outstanding_balance_paise), 0) as total_due_paise FROM customers')
    .get() as { total_due_paise: number };

  const collectedTodayRow = db
    .prepare("SELECT COALESCE(SUM(amount_paise), 0) as collected_paise FROM payments WHERE date(payment_date) = date('now')")
    .get() as { collected_paise: number };

  const totalCustomersRow = db
    .prepare('SELECT COUNT(*) as total_customers FROM customers')
    .get() as { total_customers: number };

  const recentEstimates = db
    .prepare(
      `SELECT e.*, (SELECT COUNT(*) FROM estimate_items ei WHERE ei.estimate_id = e.id) as item_count
       FROM estimates e
       ORDER BY e.created_at DESC, e.id DESC
       LIMIT 6`
    )
    .all();

  const recentPayments = db
    .prepare(
      `SELECT p.*, c.name as customer_name, c.phone as customer_phone
       FROM payments p
       JOIN customers c ON c.id = p.customer_id
       ORDER BY p.payment_date DESC, p.id DESC
       LIMIT 6`
    )
    .all();

  const customersRequiringCollection = db
    .prepare(
      `SELECT c.*,
              (SELECT MIN(due_date) FROM credit_transactions ct WHERE ct.customer_id = c.id AND ct.status != 'paid') as next_due_date
       FROM customers c
       WHERE c.outstanding_balance_paise > 0
       ORDER BY c.outstanding_balance_paise DESC
       LIMIT 6`
    )
    .all();

  res.json({
    metrics: {
      salesTodayPaise: salesTodayRow.total_paise,
      estimatesTodayCount: salesTodayRow.count_today,
      estimatesTotalCount: totalEstimatesRow.total_count,
      totalPendingDuesPaise: pendingDuesRow.total_due_paise,
      collectedTodayPaise: collectedTodayRow.collected_paise,
      totalCustomers: totalCustomersRow.total_customers,
    },
    recentEstimates,
    recentPayments,
    customersRequiringCollection,
  });
}

export function getReports(_req: Request, res: Response): void {
  const db = getDatabase();

  const categoryBreakdown = db
    .prepare(
      `SELECT category,
              COUNT(*) as product_count,
              COALESCE(SUM(stock_qty), 0) as total_stock,
              COALESCE(SUM(selling_price_paise * stock_qty), 0) as inventory_value_paise
       FROM products
       GROUP BY category
       ORDER BY inventory_value_paise DESC`
    )
    .all();

  const paymentModeBreakdown = db
    .prepare(
      `SELECT payment_mode,
              COUNT(*) as tx_count,
              COALESCE(SUM(amount_paise), 0) as total_paise
       FROM payments
       GROUP BY payment_mode
       ORDER BY total_paise DESC`
    )
    .all();

  const topCustomers = db
    .prepare(
      `SELECT id, name, phone, total_purchases_paise, total_paid_paise, outstanding_balance_paise
       FROM customers
       ORDER BY total_purchases_paise DESC
       LIMIT 10`
    )
    .all();

  const totals = db
    .prepare(
      `SELECT
        (SELECT COALESCE(SUM(grand_total_paise), 0) FROM estimates WHERE status != 'cancelled') as total_estimates_value_paise,
        (SELECT COUNT(*) FROM estimates WHERE status != 'cancelled') as total_estimates_count,
        (SELECT COALESCE(SUM(amount_paise), 0) FROM payments) as total_collected_paise,
        (SELECT COALESCE(SUM(outstanding_balance_paise), 0) FROM customers) as total_outstanding_paise,
        (SELECT COUNT(*) FROM products WHERE stock_qty <= 10) as low_stock_count`
    )
    .get();

  res.json({
    totals,
    categoryBreakdown,
    paymentModeBreakdown,
    topCustomers,
  });
}

export function getBusinessSettings(_req: Request, res: Response): void {
  const db = getDatabase();
  const settings = db.prepare('SELECT * FROM business_settings WHERE id = 1').get();
  res.json({ settings });
}

export function updateBusinessSettings(req: Request, res: Response): void {
  const db = getDatabase();
  const { shop_name, tagline, business_type, address, city, state, phone, gstin, default_language, owner_pin } =
    req.body ?? {};

  const allowedTypes = new Set(['electrical', 'hardware', 'plumbing', 'paint', 'tiles', 'general']);
  if (business_type && !allowedTypes.has(business_type)) {
    throw new HttpError(400, 'Invalid business_type');
  }

  const existing = db.prepare('SELECT * FROM business_settings WHERE id = 1').get() as Record<string, unknown>;
  db.prepare(
    `UPDATE business_settings
     SET shop_name = ?, tagline = ?, business_type = ?, address = ?, city = ?, state = ?,
         phone = ?, gstin = ?, default_language = ?, owner_pin = ?, updated_at = datetime('now')
     WHERE id = 1`
  ).run(
    typeof shop_name === 'string' && shop_name.trim() ? shop_name.trim() : existing.shop_name,
    tagline !== undefined ? String(tagline).trim() : existing.tagline,
    business_type || existing.business_type,
    address !== undefined ? String(address).trim() : existing.address,
    city !== undefined ? String(city).trim() : existing.city,
    state !== undefined ? String(state).trim() : existing.state,
    phone !== undefined ? String(phone).trim() : existing.phone,
    gstin !== undefined ? String(gstin).trim() : existing.gstin,
    default_language || existing.default_language,
    owner_pin !== undefined ? String(owner_pin).trim() : (existing.owner_pin ?? '')
  );

  const updated = db.prepare('SELECT * FROM business_settings WHERE id = 1').get();
  res.json({ settings: updated });
}
