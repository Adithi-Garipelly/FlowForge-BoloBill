import assert from 'node:assert/strict';
import test from 'node:test';
import { closeDatabase, initDatabase } from '../backend/src/config/database.ts';
import {
  extractQuantity,
  matchProductSegment,
  parseVoiceCommand,
  type ProductRecord,
} from '../backend/src/services/parserService.ts';
import {
  calculateLineTotalPaise,
  formatINRFromPaise,
  rupeesToPaise,
} from '../backend/src/utils/currency.ts';
import { SAMPLE_PRODUCTS } from '../database/seed.ts';

const TEST_CATALOGUE: ProductRecord[] = SAMPLE_PRODUCTS.map((p, index) => ({
  id: index + 1,
  ...p,
}));

test('Quantity extraction handles English, Telugu, Hindi and protects specs like 1.5 mm and 9W', () => {
  assert.equal(extractQuantity('Two bundles of Havells 1.5 mm wire').quantity, 2);
  assert.equal(extractQuantity('three Crompton ceiling fans').quantity, 3);
  assert.equal(extractQuantity('twenty LED bulbs of 9 watts').quantity, 20);
  assert.equal(extractQuantity('Rendu bundles wire add cheyyi').quantity, 2);
  assert.equal(extractQuantity('Teen fan add karo').quantity, 3);
  assert.equal(extractQuantity('paanch MCB 32A').quantity, 5);
});

test('Product matching and price calculation for hackathon reference voice command', () => {
  const transcript =
    'Two bundles of Havells 1.5 mm wire, three Crompton ceiling fans, twenty LED bulbs of 9 watts';
  const parsed = parseVoiceCommand(transcript, TEST_CATALOGUE, ['Ramesh', 'Srinivas Reddy']);

  assert.equal(parsed.intent, 'ESTIMATE_ADD_ITEMS');
  assert.equal(parsed.items?.length, 3);

  const [wire, fan, bulb] = parsed.items!;
  assert.equal(wire.status, 'matched');
  assert.equal(wire.product?.brand, 'Havells');
  assert.equal(wire.product?.name, 'Wire 1.5 mm');
  assert.equal(wire.quantity, 2);
  assert.equal(wire.unitPricePaise, 150000);
  assert.equal(wire.lineTotalPaise, 300000); // ₹3,000

  assert.equal(fan.status, 'matched');
  assert.equal(fan.product?.brand, 'Crompton');
  assert.equal(fan.quantity, 3);
  assert.equal(fan.unitPricePaise, 200000);
  assert.equal(fan.lineTotalPaise, 600000); // ₹6,000

  assert.equal(bulb.status, 'matched');
  assert.equal(bulb.product?.name, 'LED Bulb 9W');
  assert.equal(bulb.quantity, 20);
  assert.equal(bulb.unitPricePaise, 10000);
  assert.equal(bulb.lineTotalPaise, 200000); // ₹2,000

  const grandTotalPaise = parsed.items!.reduce((s, i) => s + (i.lineTotalPaise ?? 0), 0);
  assert.equal(grandTotalPaise, 1100000); // ₹11,000
  assert.equal(formatINRFromPaise(grandTotalPaise), '₹11,000');
});

test('Ambiguous brand/spec triggers clarification rather than guessing prices', () => {
  const result = matchProductSegment('two bundles wire', TEST_CATALOGUE);
  assert.equal(result.status, 'ambiguous');
  assert.ok((result.candidates?.length ?? 0) > 1);
});

test('Unknown product returns unknown status cleanly', () => {
  const result = matchProductSegment('five hydraulic cement mixers', TEST_CATALOGUE);
  assert.equal(result.status, 'unknown');
});

test('Multilingual voice commands parse modifications, credit sales, payments, and dues queries', () => {
  const modAdd = parseVoiceCommand('Add one more fan', TEST_CATALOGUE);
  assert.equal(modAdd.intent, 'ESTIMATE_MODIFY');
  assert.equal(modAdd.modification?.action, 'add_more');

  const modQty = parseVoiceCommand('Change wire quantity to three', TEST_CATALOGUE);
  assert.equal(modQty.intent, 'ESTIMATE_MODIFY');
  assert.equal(modQty.modification?.action, 'set_quantity');
  assert.equal(modQty.modification?.quantity, 3);

  const modRem = parseVoiceCommand('Remove LED bulbs', TEST_CATALOGUE);
  assert.equal(modRem.intent, 'ESTIMATE_MODIFY');
  assert.equal(modRem.modification?.action, 'remove');

  const credit = parseVoiceCommand(
    'Ramesh purchased items worth 14,500 rupees. He will pay next week.',
    TEST_CATALOGUE,
    ['Ramesh']
  );
  assert.equal(credit.intent, 'RECORD_CREDIT');
  assert.equal(credit.customerName, 'Ramesh');
  assert.equal(credit.amountPaise, rupeesToPaise(14500));

  const payment = parseVoiceCommand('Ramesh paid 5,000 rupees', TEST_CATALOGUE, ['Ramesh']);
  assert.equal(payment.intent, 'RECORD_PAYMENT');
  assert.equal(payment.customerName, 'Ramesh');
  assert.equal(payment.amountPaise, rupeesToPaise(5000));

  const queryTelugu = parseVoiceCommand('Ramesh pending entha?', TEST_CATALOGUE, ['Ramesh']);
  assert.equal(queryTelugu.intent, 'QUERY_DUES');
  assert.equal(queryTelugu.duesQuery?.type, 'customer_balance');
  assert.equal(queryTelugu.duesQuery?.customerName, 'Ramesh');

  const queryThreshold = parseVoiceCommand('Show customers owing more than 10,000', TEST_CATALOGUE);
  assert.equal(queryThreshold.intent, 'QUERY_DUES');
  assert.equal(queryThreshold.duesQuery?.type, 'above_threshold');
  assert.equal(queryThreshold.duesQuery?.thresholdPaise, 1000000);
});

test('Price calculation helper maintains integer paise accuracy', () => {
  assert.equal(calculateLineTotalPaise(3, 200000), 600000);
  assert.equal(calculateLineTotalPaise(1.5, 10000), 15000);
  assert.throws(() => calculateLineTotalPaise(0, 10000));
});

test('SQLite customer dues, partial payment, and outstanding balance calculation', () => {
  const db = initDatabase(':memory:');
  try {
    const ramesh = db
      .prepare('SELECT * FROM customers WHERE name = ?')
      .get('Ramesh') as {
      id: number;
      total_purchases_paise: number;
      total_paid_paise: number;
      outstanding_balance_paise: number;
    };
    assert.equal(ramesh.outstanding_balance_paise, 1450000); // ₹14,500

    // Simulate partial payment of ₹5,000
    const payPaise = 500000;
    const newBal = ramesh.outstanding_balance_paise - payPaise;

    db.prepare(
      'INSERT INTO payments (customer_id, amount_paise, payment_mode, idempotency_key) VALUES (?, ?, ?, ?)'
    ).run(ramesh.id, payPaise, 'cash', 'test-pay-1');

    db.prepare(
      'UPDATE customers SET total_paid_paise = total_paid_paise + ?, outstanding_balance_paise = ? WHERE id = ?'
    ).run(payPaise, newBal, ramesh.id);

    const updated = db
      .prepare('SELECT * FROM customers WHERE id = ?')
      .get(ramesh.id) as {
      total_paid_paise: number;
      outstanding_balance_paise: number;
    };
    assert.equal(updated.total_paid_paise, 500000);
    assert.equal(updated.outstanding_balance_paise, 950000); // ₹9,500 remaining

    // Reminders table should be populated from open credit transactions
    const reminders = db
      .prepare('SELECT * FROM reminders WHERE customer_id = ?')
      .all(ramesh.id) as Array<{ status: string; amount_paise: number }>;
    assert.ok(reminders.length >= 1);
    assert.equal(reminders[0].status, 'pending');
  } finally {
    closeDatabase();
  }
});

test('Voice parser extracts new product creation and customer search commands', () => {
  const prodAdd = parseVoiceCommand(
    'Add new item Havells 4 mm wire 2200 rupees per bundle stock 15',
    TEST_CATALOGUE,
    ['Ramesh']
  );
  assert.equal(prodAdd.intent, 'PRODUCT_ADD');
  assert.equal(prodAdd.productDraft?.brand, 'Havells');
  assert.equal(prodAdd.productDraft?.category, 'Wires and cables');
  assert.equal(prodAdd.productDraft?.unit, 'bundle');
  assert.equal(prodAdd.productDraft?.sellingPriceRupees, 2200);
  assert.equal(prodAdd.productDraft?.stockQty, 15);

  const custSearch = parseVoiceCommand('Search customer Ramesh', TEST_CATALOGUE, ['Ramesh', 'Laxmi Builders']);
  assert.equal(custSearch.intent, 'SEARCH_CUSTOMER');
  assert.equal(custSearch.customerQuery, 'Ramesh');
});
