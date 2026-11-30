import type { Request, Response } from 'express';
import { getDatabase } from '../config/database.ts';
import { HttpError } from '../middleware/errorHandler.ts';
import { rupeesToPaise } from '../utils/currency.ts';

export function listProducts(req: Request, res: Response): void {
  const db = getDatabase();
  const { search, category, brand } = req.query;

  const clauses: string[] = [];
  const params: unknown[] = [];

  if (typeof search === 'string' && search.trim()) {
    const q = `%${search.trim()}%`;
    clauses.push('(name LIKE ? OR brand LIKE ? OR specification LIKE ? OR aliases LIKE ?)');
    params.push(q, q, q, q);
  }
  if (typeof category === 'string' && category.trim() && category !== 'All') {
    clauses.push('category = ?');
    params.push(category.trim());
  }
  if (typeof brand === 'string' && brand.trim() && brand !== 'All') {
    clauses.push('brand = ?');
    params.push(brand.trim());
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT * FROM products ${where} ORDER BY category ASC, name ASC, brand ASC`).all(...params);
  res.json({ products: rows });
}

export function createProduct(req: Request, res: Response): void {
  const db = getDatabase();
  const {
    sku,
    name,
    brand,
    category,
    specification = '',
    unit = 'pcs',
    sellingPriceRupees,
    selling_price_paise,
    stock_qty = 0,
    is_sample_price = 0,
    business_type = 'electrical',
    aliases = '',
  } = req.body ?? {};

  if (typeof name !== 'string' || !name.trim()) {
    throw new HttpError(400, 'Product name is required');
  }
  if (typeof brand !== 'string' || !brand.trim()) {
    throw new HttpError(400, 'Brand is required');
  }
  if (typeof category !== 'string' || !category.trim()) {
    throw new HttpError(400, 'Category is required');
  }

  const pricePaise =
    typeof selling_price_paise === 'number'
      ? Math.round(selling_price_paise)
      : rupeesToPaise(Number(sellingPriceRupees));

  if (!Number.isInteger(pricePaise) || pricePaise < 0) {
    throw new HttpError(400, 'Selling price must be zero or positive');
  }

  const qty = Number(stock_qty);
  if (!Number.isInteger(qty) || qty < 0) {
    throw new HttpError(400, 'Stock quantity must be a non-negative integer');
  }

  const cleanSku =
    typeof sku === 'string' && sku.trim()
      ? sku.trim()
      : `EL-${Date.now().toString(36).toUpperCase()}`;

  const info = db
    .prepare(
      `INSERT INTO products (
        sku, name, brand, category, specification, unit,
        selling_price_paise, stock_qty, is_sample_price, business_type, aliases
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      cleanSku,
      name.trim(),
      brand.trim(),
      category.trim(),
      String(specification).trim(),
      String(unit).trim() || 'pcs',
      pricePaise,
      qty,
      is_sample_price ? 1 : 0,
      String(business_type).trim() || 'electrical',
      String(aliases).trim()
    );

  const created = db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ product: created });
}

export function updateProduct(req: Request, res: Response): void {
  const db = getDatabase();
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Invalid product ID');
  }

  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    throw new HttpError(404, 'Product not found');
  }

  const body = req.body ?? {};
  const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name;
  const brand = typeof body.brand === 'string' && body.brand.trim() ? body.brand.trim() : existing.brand;
  const category =
    typeof body.category === 'string' && body.category.trim() ? body.category.trim() : existing.category;
  const specification =
    body.specification !== undefined ? String(body.specification).trim() : existing.specification;
  const unit = body.unit !== undefined ? String(body.unit).trim() || 'pcs' : existing.unit;

  let pricePaise = Number(existing.selling_price_paise);
  if (typeof body.selling_price_paise === 'number') {
    pricePaise = Math.round(body.selling_price_paise);
  } else if (body.sellingPriceRupees !== undefined) {
    pricePaise = rupeesToPaise(Number(body.sellingPriceRupees));
  }
  if (!Number.isInteger(pricePaise) || pricePaise < 0) {
    throw new HttpError(400, 'Selling price must be zero or positive');
  }

  const stockQty = body.stock_qty !== undefined ? Number(body.stock_qty) : Number(existing.stock_qty);
  if (!Number.isInteger(stockQty) || stockQty < 0) {
    throw new HttpError(400, 'Stock quantity must be a non-negative integer');
  }

  const isSamplePrice =
    body.is_sample_price !== undefined ? (body.is_sample_price ? 1 : 0) : Number(existing.is_sample_price);
  const aliases = body.aliases !== undefined ? String(body.aliases).trim() : existing.aliases;

  db.prepare(
    `UPDATE products
     SET name = ?, brand = ?, category = ?, specification = ?, unit = ?,
         selling_price_paise = ?, stock_qty = ?, is_sample_price = ?, aliases = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(name, brand, category, specification, unit, pricePaise, stockQty, isSamplePrice, aliases, id);

  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  res.json({ product: updated });
}

export function deleteProduct(req: Request, res: Response): void {
  const db = getDatabase();
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Invalid product ID');
  }
  const info = db.prepare('DELETE FROM products WHERE id = ?').run(id);
  if (info.changes === 0) {
    throw new HttpError(404, 'Product not found');
  }
  res.json({ deleted: true, id });
}

export function importProductsCsv(req: Request, res: Response): void {
  const db = getDatabase();
  const { items } = req.body ?? {};
  if (!Array.isArray(items) || items.length === 0) {
    throw new HttpError(400, 'Provide a non-empty array of products to import');
  }

  const insert = db.prepare(`
    INSERT INTO products (
      sku, name, brand, category, specification, unit,
      selling_price_paise, stock_qty, is_sample_price, business_type, aliases
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let importedCount = 0;
  const runImport = db.transaction(() => {
    for (const row of items) {
      const name = typeof row.name === 'string' ? row.name.trim() : '';
      const brand = typeof row.brand === 'string' ? row.brand.trim() : 'Generic';
      const category = typeof row.category === 'string' ? row.category.trim() : 'Other electrical products';
      const priceRupees = Number(row.sellingPriceRupees ?? row.price ?? 0);
      const stockQty = Math.max(0, Math.round(Number(row.stock_qty ?? row.stock ?? 0)));

      if (!name || !Number.isFinite(priceRupees) || priceRupees < 0) {
        continue;
      }

      const sku =
        typeof row.sku === 'string' && row.sku.trim()
          ? row.sku.trim()
          : `CSV-${Date.now().toString(36)}-${importedCount}`;

      insert.run(
        sku,
        name,
        brand,
        category,
        String(row.specification ?? '').trim(),
        String(row.unit ?? 'pcs').trim() || 'pcs',
        rupeesToPaise(priceRupees),
        stockQty,
        0,
        String(row.business_type ?? 'electrical').trim(),
        String(row.aliases ?? '').trim()
      );
      importedCount++;
    }
  });

  runImport();
  res.status(201).json({ importedCount });
}
