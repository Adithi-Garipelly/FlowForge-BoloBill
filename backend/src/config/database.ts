import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { seedDatabaseIfEmpty } from '../../../database/seed.ts';

let dbInstance: Database.Database | null = null;

function resolveDbPath(): string {
  const configured = process.env.SQLITE_DB_PATH?.trim();
  if (configured === ':memory:') {
    return ':memory:';
  }
  const target = configured || path.resolve(process.cwd(), 'data', 'bolobill.sqlite');
  const resolved = path.resolve(target);
  const dir = path.dirname(resolved);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return resolved;
}

function resolveSchemaPath(): string {
  const candidates = [
    path.resolve(process.cwd(), 'database', 'schema.sql'),
    path.resolve(process.cwd(), '..', 'database', 'schema.sql'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error('Unable to locate database/schema.sql');
}

export function initDatabase(customPath?: string): Database.Database {
  const dbPath = customPath || resolveDbPath();
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  const schemaSql = fs.readFileSync(resolveSchemaPath(), 'utf-8');
  db.exec(schemaSql);

  // Idempotent column migrations for existing SQLite databases
  const settingsCols = db.prepare("PRAGMA table_info('business_settings')").all() as Array<{ name: string }>;
  if (!settingsCols.some((c) => c.name === 'owner_pin')) {
    db.exec("ALTER TABLE business_settings ADD COLUMN owner_pin TEXT NOT NULL DEFAULT ''");
  }

  seedDatabaseIfEmpty(db);

  // Populate reminders from any existing unpaid/partial credit transactions if reminders table is empty
  const reminderCount = db.prepare('SELECT COUNT(*) as cnt FROM reminders').get() as { cnt: number };
  if (reminderCount.cnt === 0) {
    const openCredits = db
      .prepare(
        `SELECT ct.id, ct.customer_id, ct.description, ct.amount_paise, ct.due_date, c.name as customer_name, c.outstanding_balance_paise
         FROM credit_transactions ct
         JOIN customers c ON c.id = ct.customer_id
         WHERE ct.status != 'paid' AND c.outstanding_balance_paise > 0`
      )
      .all() as Array<{
      id: number;
      customer_id: number;
      description: string;
      amount_paise: number;
      due_date: string | null;
      customer_name: string;
      outstanding_balance_paise: number;
    }>;

    if (openCredits.length > 0) {
      const insertRem = db.prepare(
        `INSERT INTO reminders (customer_id, credit_transaction_id, title, notes, amount_paise, remind_at, interval_days, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
      );
      for (const ct of openCredits) {
        const dueDateStr = ct.due_date || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
        insertRem.run(
          ct.customer_id,
          ct.id,
          `Collect payment from ${ct.customer_name}`,
          ct.description,
          ct.outstanding_balance_paise,
          `${dueDateStr}T10:00`,
          7
        );
      }
    }
  }

  dbInstance = db;
  return db;
}

export function getDatabase(): Database.Database {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
}

export function closeDatabase(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
