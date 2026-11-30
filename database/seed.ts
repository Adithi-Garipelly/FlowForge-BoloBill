import type Database from 'better-sqlite3';

export interface SeedProduct {
  sku: string;
  name: string;
  brand: string;
  category: string;
  specification: string;
  unit: string;
  selling_price_paise: number;
  stock_qty: number;
  is_sample_price: number;
  business_type: string;
  aliases: string;
}

export const SAMPLE_PRODUCTS: SeedProduct[] = [
  {
    sku: 'EL-WIR-HAV-15',
    name: 'Wire 1.5 mm',
    brand: 'Havells',
    category: 'Wires and cables',
    specification: '1.5 mm FR PVC 90m Coil',
    unit: 'bundle',
    selling_price_paise: 150000, // ₹1,500
    stock_qty: 42,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'wire,wires,cable,1.5,1.5mm,1.5 mm,havells wire,bundle,bundles',
  },
  {
    sku: 'EL-WIR-HAV-25',
    name: 'Wire 2.5 mm',
    brand: 'Havells',
    category: 'Wires and cables',
    specification: '2.5 mm FR PVC 90m Coil',
    unit: 'bundle',
    selling_price_paise: 245000, // ₹2,450
    stock_qty: 28,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'wire,wires,cable,2.5,2.5mm,2.5 mm,havells wire,bundle,bundles',
  },
  {
    sku: 'EL-WIR-POL-15',
    name: 'Wire 1.5 mm',
    brand: 'Polycab',
    category: 'Wires and cables',
    specification: '1.5 mm Flame Retardant 90m',
    unit: 'bundle',
    selling_price_paise: 145000, // ₹1,450
    stock_qty: 35,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'wire,cable,1.5,1.5mm,1.5 mm,polycab wire,bundle,bundles',
  },
  {
    sku: 'EL-WIR-FIN-40',
    name: 'Wire 4.0 mm',
    brand: 'Finolex',
    category: 'Wires and cables',
    specification: '4.0 mm Heavy Duty 90m Coil',
    unit: 'bundle',
    selling_price_paise: 380000, // ₹3,800
    stock_qty: 16,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'wire,cable,4mm,4.0mm,4 mm,finolex wire,heavy wire',
  },
  {
    sku: 'EL-FAN-CRO-48',
    name: 'Ceiling Fan',
    brand: 'Crompton',
    category: 'Fans',
    specification: '48 inch High Speed 1200mm',
    unit: 'pcs',
    selling_price_paise: 200000, // ₹2,000
    stock_qty: 24,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'fan,fans,ceiling fan,ceiling fans,crompton fan,pankha',
  },
  {
    sku: 'EL-FAN-ORI-48',
    name: 'Ceiling Fan',
    brand: 'Orient',
    category: 'Fans',
    specification: '48 inch Aeroquiet 1200mm',
    unit: 'pcs',
    selling_price_paise: 235000, // ₹2,350
    stock_qty: 15,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'fan,fans,ceiling fan,orient fan,pankha',
  },
  {
    sku: 'EL-FAN-HAV-EX',
    name: 'Exhaust Fan 225 mm',
    brand: 'Havells',
    category: 'Fans',
    specification: '9 inch Ventilator Exhaust',
    unit: 'pcs',
    selling_price_paise: 140000, // ₹1,400
    stock_qty: 12,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'exhaust fan,exhaust,ventilator fan',
  },
  {
    sku: 'EL-LGT-GEN-09',
    name: 'LED Bulb 9W',
    brand: 'Generic',
    category: 'Lights and bulbs',
    specification: '9W Cool Daylight B22',
    unit: 'pcs',
    selling_price_paise: 10000, // ₹100
    stock_qty: 180,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'bulb,bulbs,led,led bulb,led bulbs,9w,9 watt,9 watts,light',
  },
  {
    sku: 'EL-LGT-PHI-12',
    name: 'LED Bulb 12W',
    brand: 'Philips',
    category: 'Lights and bulbs',
    specification: '12W Cool Daylight B22',
    unit: 'pcs',
    selling_price_paise: 16000, // ₹160
    stock_qty: 95,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'bulb,bulbs,led bulb,12w,12 watt,12 watts,philips bulb',
  },
  {
    sku: 'EL-LGT-PHI-20',
    name: 'LED Tube Light 20W',
    brand: 'Philips',
    category: 'Lights and bulbs',
    specification: '4ft Batten 20W 6500K',
    unit: 'pcs',
    selling_price_paise: 24000, // ₹240
    stock_qty: 60,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'tube,tube light,tubelight,batten,20w,20 watt,philips tube',
  },
  {
    sku: 'EL-LGT-SYS-15',
    name: 'LED Panel Light 15W',
    brand: 'Syska',
    category: 'Lights and bulbs',
    specification: '15W Round Slim Concealed',
    unit: 'pcs',
    selling_price_paise: 32000, // ₹320
    stock_qty: 48,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'panel light,ceiling light,15w,concealed light,syska',
  },
  {
    sku: 'EL-SWT-ANC-06',
    name: 'Modular Switch 6A',
    brand: 'Anchor',
    category: 'Switches and sockets',
    specification: '6A 1-Way Roma White',
    unit: 'pcs',
    selling_price_paise: 3500, // ₹35
    stock_qty: 320,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'switch,switches,6a switch,modular switch,anchor switch',
  },
  {
    sku: 'EL-SWT-ANC-16',
    name: 'Power Socket 16A',
    brand: 'Anchor',
    category: 'Switches and sockets',
    specification: '16A 3-Pin Combined Socket',
    unit: 'pcs',
    selling_price_paise: 14500, // ₹145
    stock_qty: 110,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'socket,sockets,plug,power socket,16a socket,anchor socket',
  },
  {
    sku: 'EL-SWT-LEG-08',
    name: 'Modular Plate 8 Module',
    brand: 'Legrand',
    category: 'Switches and sockets',
    specification: '8M White Cover Frame',
    unit: 'pcs',
    selling_price_paise: 21000, // ₹210
    stock_qty: 55,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'plate,switch board,8 module,8m plate,legrand plate',
  },
  {
    sku: 'EL-MCB-SCH-32',
    name: 'MCB 32A Double Pole',
    brand: 'Schneider',
    category: 'MCBs',
    specification: '32A DP C-Curve 10kA',
    unit: 'pcs',
    selling_price_paise: 52000, // ₹520
    stock_qty: 34,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'mcb,32a mcb,double pole mcb,breaker,schneider mcb',
  },
  {
    sku: 'EL-MCB-HAV-16',
    name: 'MCB 16A Single Pole',
    brand: 'Havells',
    category: 'MCBs',
    specification: '16A SP C-Curve',
    unit: 'pcs',
    selling_price_paise: 18500, // ₹185
    stock_qty: 75,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'mcb,16a mcb,single pole mcb,havells mcb',
  },
  {
    sku: 'EL-MCB-HAV-DB',
    name: 'Distribution Box 8 Way',
    brand: 'Havells',
    category: 'MCBs',
    specification: '8 Way SPN Double Door DB',
    unit: 'pcs',
    selling_price_paise: 165000, // ₹1,650
    stock_qty: 14,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'db,db box,distribution box,mcb box,8 way',
  },
  {
    sku: 'EL-GEY-RAC-15',
    name: 'Water Heater Geyser 15L',
    brand: 'Racold',
    category: 'Geysers',
    specification: '15 Litre 5-Star Vertical Storage',
    unit: 'pcs',
    selling_price_paise: 780000, // ₹7,800
    stock_qty: 8,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'geyser,geysers,water heater,15l geyser,racold',
  },
  {
    sku: 'EL-GEY-BAJ-25',
    name: 'Water Heater Geyser 25L',
    brand: 'Bajaj',
    category: 'Geysers',
    specification: '25 Litre Storage Geyser',
    unit: 'pcs',
    selling_price_paise: 890000, // ₹8,900
    stock_qty: 6,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'geyser,geysers,water heater,25l geyser,bajaj',
  },
  {
    sku: 'EL-OTH-PVC-20',
    name: 'PVC Conduit Pipe 20 mm',
    brand: 'Sudhakar',
    category: 'Other electrical products',
    specification: '20 mm Medium 3m Length',
    unit: 'pcs',
    selling_price_paise: 6500, // ₹65
    stock_qty: 240,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'pipe,pvc pipe,conduit,conduit pipe,20mm pipe',
  },
  {
    sku: 'EL-OTH-STE-TP',
    name: 'Insulation PVC Tape',
    brand: 'Steelgrip',
    category: 'Other electrical products',
    specification: '18mm x 6.5m Black Flame Retardant',
    unit: 'pcs',
    selling_price_paise: 2000, // ₹20
    stock_qty: 400,
    is_sample_price: 1,
    business_type: 'electrical',
    aliases: 'tape,insulation tape,black tape,steelgrip,wire tape',
  },
];

export function seedDatabaseIfEmpty(db: Database.Database): void {
  const settingsCount = db.prepare('SELECT COUNT(*) as cnt FROM business_settings').get() as { cnt: number };
  if (settingsCount.cnt === 0) {
    db.prepare(`
      INSERT INTO business_settings (
        id, shop_name, tagline, business_type, address, city, state, phone, currency_code, default_language
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Manisha Electricals',
      'Voice-First Shop Billing & Credit Ledger',
      'electrical',
      'Main Road, Near Bus Stand',
      'Nirmal',
      'Telangana',
      '+91 98480 12345',
      'INR',
      'en-IN'
    );
  }

  const productCount = db.prepare('SELECT COUNT(*) as cnt FROM products').get() as { cnt: number };
  if (productCount.cnt > 0) {
    return;
  }

  const insertProduct = db.prepare(`
    INSERT INTO products (
      sku, name, brand, category, specification, unit,
      selling_price_paise, stock_qty, is_sample_price, business_type, aliases
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertCustomer = db.prepare(`
    INSERT INTO customers (
      name, phone, address, notes,
      total_purchases_paise, total_paid_paise, outstanding_balance_paise
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertCredit = db.prepare(`
    INSERT INTO credit_transactions (
      customer_id, estimate_id, description, amount_paise, transaction_date, due_date, status, voice_transcript
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertPayment = db.prepare(`
    INSERT INTO payments (
      customer_id, credit_transaction_id, amount_paise, payment_mode, reference_note, idempotency_key, payment_date
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertEstimate = db.prepare(`
    INSERT INTO estimates (
      estimate_number, customer_id, customer_name_snapshot, customer_phone_snapshot,
      subtotal_paise, discount_paise, grand_total_paise, status, voice_transcript, language_used, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertEstimateItem = db.prepare(`
    INSERT INTO estimate_items (
      estimate_id, product_id, product_name, brand, specification, unit,
      quantity, unit_price_paise, line_total_paise, is_sample_price
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const runSeed = db.transaction(() => {
    const productMap = new Map<string, number>();
    for (const p of SAMPLE_PRODUCTS) {
      const info = insertProduct.run(
        p.sku,
        p.name,
        p.brand,
        p.category,
        p.specification,
        p.unit,
        p.selling_price_paise,
        p.stock_qty,
        p.is_sample_price,
        p.business_type,
        p.aliases
      );
      productMap.set(p.sku, Number(info.lastInsertRowid));
    }

    const today = new Date();
    const fmtDate = (offsetDays: number) => {
      const d = new Date(today);
      d.setDate(d.getDate() + offsetDays);
      return d.toISOString().slice(0, 10);
    };

    // Customers with consistent accounting totals
    const rameshId = Number(
      insertCustomer.run(
        'Ramesh',
        '9848123456',
        'Shastri Nagar, Nirmal',
        'Electrical contractor',
        1450000, // ₹14,500
        0,
        1450000
      ).lastInsertRowid
    );

    const srinivasId = Number(
      insertCustomer.run(
        'Srinivas Reddy',
        '9849234567',
        'Adilabad Road, Nirmal',
        'New house wiring',
        1820000, // ₹18,200
        1000000, // ₹10,000 paid
        820000   // ₹8,200 due
      ).lastInsertRowid
    );

    const laxmiId = Number(
      insertCustomer.run(
        'Laxmi Builders',
        '9701345678',
        'Bhainsa Cross Road, Nirmal',
        'Commercial site materials',
        3200000, // ₹32,000
        1000000, // ₹10,000 paid
        2200000  // ₹22,000 due
      ).lastInsertRowid
    );

    const venkatId = Number(
      insertCustomer.run(
        'Venkat Rao',
        '9949456789',
        'Eidgaon, Nirmal',
        'Shop renovation',
        540000, // ₹5,400
        0,
        540000
      ).lastInsertRowid
    );

    const maheshwariId = Number(
      insertCustomer.run(
        'Maheshwari Traders',
        '9440567890',
        'Gandhi Chowk, Nirmal',
        'Regular cash/UPI customer',
        1100000, // ₹11,000
        1100000, // ₹11,000 paid
        0
      ).lastInsertRowid
    );

    // Sample estimates (1 today, 1 earlier)
    const todayIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const est1Id = Number(
      insertEstimate.run(
        'ME-EST-1001',
        maheshwariId,
        'Maheshwari Traders',
        '9440567890',
        1100000,
        0,
        1100000,
        'confirmed',
        'Two bundles of Havells 1.5 mm wire, three Crompton ceiling fans, twenty LED bulbs of 9 watts',
        'en-IN',
        todayIso
      ).lastInsertRowid
    );

    insertEstimateItem.run(
      est1Id,
      productMap.get('EL-WIR-HAV-15') ?? null,
      'Wire 1.5 mm',
      'Havells',
      '1.5 mm FR PVC 90m Coil',
      'bundle',
      2,
      150000,
      300000,
      1
    );
    insertEstimateItem.run(
      est1Id,
      productMap.get('EL-FAN-CRO-48') ?? null,
      'Ceiling Fan',
      'Crompton',
      '48 inch High Speed 1200mm',
      'pcs',
      3,
      200000,
      600000,
      1
    );
    insertEstimateItem.run(
      est1Id,
      productMap.get('EL-LGT-GEN-09') ?? null,
      'LED Bulb 9W',
      'Generic',
      '9W Cool Daylight B22',
      'pcs',
      20,
      10000,
      200000,
      1
    );

    const est2Id = Number(
      insertEstimate.run(
        'ME-EST-1002',
        rameshId,
        'Ramesh',
        '9848123456',
        1450000,
        0,
        1450000,
        'converted_to_credit',
        'House wiring kit - Havells wires and Schneider MCBs',
        'en-IN',
        todayIso
      ).lastInsertRowid
    );
    insertEstimateItem.run(
      est2Id,
      productMap.get('EL-WIR-HAV-25') ?? null,
      'Wire 2.5 mm',
      'Havells',
      '2.5 mm FR PVC 90m Coil',
      'bundle',
      4,
      245000,
      980000,
      1
    );
    insertEstimateItem.run(
      est2Id,
      productMap.get('EL-MCB-SCH-32') ?? null,
      'MCB 32A Double Pole',
      'Schneider',
      '32A DP C-Curve 10kA',
      'pcs',
      5,
      52000,
      260000,
      1
    );
    insertEstimateItem.run(
      est2Id,
      productMap.get('EL-SWT-LEG-08') ?? null,
      'Modular Plate 8 Module',
      'Legrand',
      '8M White Cover Frame',
      'pcs',
      10,
      21000,
      210000,
      1
    );

    // Credit transactions
    const cRamesh = Number(
      insertCredit.run(
        rameshId,
        est2Id,
        'House wiring materials (Wires, MCBs, Plates)',
        1450000,
        fmtDate(-2),
        fmtDate(0), // due today for collection list demo
        'unpaid',
        'Ramesh purchased items worth 14,500 rupees. He will pay next week.'
      ).lastInsertRowid
    );

    const cSrinivas = Number(
      insertCredit.run(
        srinivasId,
        null,
        'Ceiling fans, switches & PVC conduits',
        1820000,
        fmtDate(-5),
        fmtDate(2),
        'partial',
        ''
      ).lastInsertRowid
    );

    const cLaxmi = Number(
      insertCredit.run(
        laxmiId,
        null,
        'Site wiring bulk supply (Havells & Racold)',
        3200000,
        fmtDate(-7),
        fmtDate(0), // due today
        'partial',
        ''
      ).lastInsertRowid
    );

    insertCredit.run(
      venkatId,
      null,
      'LED lights and modular switches',
      540000,
      fmtDate(-1),
      fmtDate(5),
      'unpaid',
      ''
    );

    const cMaheshwari = Number(
      insertCredit.run(
        maheshwariId,
        est1Id,
        'Estimate ME-EST-1001 settlement',
        1100000,
        fmtDate(0),
        fmtDate(0),
        'paid',
        ''
      ).lastInsertRowid
    );

    // Payments
    insertPayment.run(
      srinivasId,
      cSrinivas,
      1000000,
      'upi',
      'PhonePe UPI part payment',
      'seed-pay-1',
      fmtDate(-2)
    );
    insertPayment.run(
      laxmiId,
      cLaxmi,
      1000000,
      'bank_transfer',
      'NEFT advance payment',
      'seed-pay-2',
      fmtDate(-3)
    );
    insertPayment.run(
      maheshwariId,
      cMaheshwari,
      1100000,
      'cash',
      'Full cash payment against ME-EST-1001',
      'seed-pay-3',
      fmtDate(0)
    );

    void cRamesh;
  });

  runSeed();
}

// Allow running `npm run seed` directly via tsx
const isDirectRun = typeof process !== 'undefined' && process.argv[1] && process.argv[1].endsWith('seed.ts');
if (isDirectRun) {
  (async () => {
    const { getDatabase } = await import('../backend/src/config/database.ts');
    const db = getDatabase();
    seedDatabaseIfEmpty(db);
    console.log('Database initialized and seeded successfully.');
    db.close();
  })();
}
