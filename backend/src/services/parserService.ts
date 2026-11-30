import { calculateLineTotalPaise, rupeesToPaise } from '../utils/currency.ts';

export interface ProductRecord {
  id: number;
  sku: string | null;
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

export interface ParsedLineMatch {
  status: 'matched' | 'ambiguous' | 'unknown';
  rawSegment: string;
  quantity: number;
  product?: ProductRecord;
  unitPricePaise?: number;
  lineTotalPaise?: number;
  candidates?: ProductRecord[];
  reason?: string;
}

export interface ParsedProductDraft {
  name: string;
  brand: string;
  category: string;
  specification: string;
  unit: string;
  sellingPriceRupees: number;
  stockQty: number;
  aliases: string;
}

export interface ParsedCommandResult {
  intent:
    | 'ESTIMATE_ADD_ITEMS'
    | 'ESTIMATE_MODIFY'
    | 'ESTIMATE_ACTION'
    | 'RECORD_CREDIT'
    | 'RECORD_PAYMENT'
    | 'QUERY_DUES'
    | 'PRODUCT_ADD'
    | 'SEARCH_CUSTOMER'
    | 'UNKNOWN';
  items?: ParsedLineMatch[];
  modification?: {
    action: 'add_more' | 'set_quantity' | 'remove';
    targetQuery: string;
    quantity?: number;
  };
  estimateAction?: 'generate' | 'cancel';
  customerName?: string;
  customerQuery?: string;
  productDraft?: ParsedProductDraft;
  amountPaise?: number;
  dueDate?: string;
  description?: string;
  duesQuery?: {
    type: 'all_owing' | 'customer_balance' | 'above_threshold' | 'today_collection';
    customerName?: string;
    thresholdPaise?: number;
  };
  confidence: 'high' | 'medium' | 'low';
  rawTranscript: string;
}

const NUMBER_WORDS: Record<string, number> = {
  // English
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  hundred: 100,
  dozen: 12,
  // Telugu (transliterated + script)
  oka: 1,
  okati: 1,
  ఒక: 1,
  ఒకటి: 1,
  rendu: 2,
  రెండు: 2,
  mudu: 3,
  moodu: 3,
  మూడు: 3,
  nalugu: 4,
  నాలుగు: 4,
  aidu: 5,
  ఐదు: 5,
  aaru: 6,
  ఆరు: 6,
  edu: 7,
  yedu: 7,
  ఏడు: 7,
  enimidi: 8,
  ఎనిమిది: 8,
  tommidi: 9,
  తొమ్మిది: 9,
  padi: 10,
  పది: 10,
  iravai: 20,
  ఇరవై: 20,
  muppai: 30,
  యాభై: 50,
  // Hindi (transliterated + Devanagari)
  ek: 1,
  एक: 1,
  do: 2,
  दो: 2,
  teen: 3,
  तीन: 3,
  chaar: 4,
  char: 4,
  चार: 4,
  paanch: 5,
  panch: 5,
  पांच: 5,
  पाँच: 5,
  chhe: 6,
  che: 6,
  छह: 6,
  saat: 7,
  sat: 7,
  सात: 7,
  aath: 8,
  ath: 8,
  आठ: 8,
  nau: 9,
  नौ: 9,
  das: 10,
  दस: 10,
  bees: 20,
  बीस: 20,
  tees: 30,
  pachas: 50,
};

const STOP_WORDS = new Set([
  'of',
  'the',
  'and',
  'with',
  'for',
  'in',
  'to',
  'more',
  'add',
  'please',
  'give',
  'me',
  'bundle',
  'bundles',
  'piece',
  'pieces',
  'pcs',
  'nos',
  'no',
  'number',
  'numbers',
  'item',
  'items',
  'cheyyi',
  'chey',
  'veyyi',
  'kavali',
  'karo',
  'jodo',
  'lagao',
  'chahiye',
  'aur',
  'mariyu',
  'rupees',
  'rs',
  'inr',
  'change',
  'set',
  'update',
  'quantity',
  'qty',
  'remove',
  'delete',
  'teeseyyi',
  'hatao',
  'nikalo',
]);

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/(\d),(\d)/g, '$1$2') // 14,500 -> 14500
    .replace(/₹/g, ' rupees ')
    .replace(/(\d+(?:\.\d+)?)\s*(watts?|w)\b/gi, '$1w')
    .replace(/(\d+(?:\.\d+)?)\s*(mm)\b/gi, '$1mm')
    .replace(/(\d+(?:\.\d+)?)\s*(amps?|a)\b/gi, '$1a')
    .replace(/(\d+(?:\.\d+)?)\s*(litres?|liters?|l)\b/gi, '$1l')
    .replace(/[^\p{L}\p{N}\s.]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractSpecificationTokens(text: string): string[] {
  const norm = normalizeText(text);
  const specs: string[] = [];
  const matches = norm.match(/\b\d+(?:\.\d+)?(?:mm|w|a|l|m)\b/gi);
  if (matches) {
    for (const m of matches) {
      specs.push(m.toLowerCase());
    }
  }
  const bareWire = norm.match(/\b(1\.5|2\.5|4\.0|4)\b/g);
  if (bareWire && /wire|cable|havells|polycab|finolex/.test(norm)) {
    for (const bw of bareWire) {
      const normalizedSpec = bw === '4' ? '4.0mm' : `${bw}mm`;
      if (!specs.includes(normalizedSpec)) {
        specs.push(normalizedSpec);
      }
    }
  }
  return specs;
}

export function extractQuantity(segment: string): { quantity: number; foundExplicit: boolean } {
  // Remove specification tokens before searching for quantity digits so "1.5 mm" or "9W" isn't treated as qty
  const withoutSpecs = normalizeText(segment)
    .replace(/\b\d+(?:\.\d+)?(?:mm|w|a|l|m)\b/gi, ' ')
    .replace(/\b(?:wire|cable)\s+\d+(?:\.\d+)?\b/gi, ' ')
    .replace(/\b\d+(?:\.\d+)?\s+(?:wire|cable)\b/gi, ' ')
    .replace(/\b\d+\s*(?:way|module|pin|inch|ft)\b/gi, ' ');

  const tokens = withoutSpecs.split(/\s+/).filter(Boolean);

  // Check compound English numbers like "twenty five"
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (/^\d+(?:\.\d+)?$/.test(t)) {
      const val = Number(t);
      if (val > 0 && val < 100000) {
        return { quantity: val, foundExplicit: true };
      }
    }
    if (t in NUMBER_WORDS) {
      const val = NUMBER_WORDS[t];
      const next = tokens[i + 1];
      if (val >= 20 && next && next in NUMBER_WORDS && NUMBER_WORDS[next] < 10) {
        return { quantity: val + NUMBER_WORDS[next], foundExplicit: true };
      }
      return { quantity: val, foundExplicit: true };
    }
  }

  return { quantity: 1, foundExplicit: false };
}

function tokenizeProductQuery(segment: string): string[] {
  const norm = normalizeText(segment);
  return norm
    .split(/\s+/)
    .filter((t) => t.length > 0 && !STOP_WORDS.has(t) && !(t in NUMBER_WORDS) && !/^\d+$/.test(t));
}

function singularize(word: string): string {
  if (word.endsWith('ies') && word.length > 4) return word.slice(0, -3) + 'y';
  if (word.endsWith('s') && word.length > 3 && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

export function matchProductSegment(
  segment: string,
  catalogue: ProductRecord[]
): ParsedLineMatch {
  const { quantity } = extractQuantity(segment);
  const normSegment = normalizeText(segment);
  const queryTokens = tokenizeProductQuery(segment).map(singularize);
  const specTokens = extractSpecificationTokens(segment);

  if (queryTokens.length === 0 && specTokens.length === 0) {
    return {
      status: 'unknown',
      rawSegment: segment,
      quantity,
      reason: 'Could not identify a product name in this phrase.',
    };
  }

  const scored = catalogue.map((product) => {
    const prodNameNorm = normalizeText(product.name);
    const prodBrandNorm = normalizeText(product.brand);
    const prodSpecNorm = normalizeText(product.specification);
    const prodCatNorm = normalizeText(product.category);
    const aliases = product.aliases
      .split(',')
      .map((a) => normalizeText(a))
      .filter(Boolean);

    let score = 0;
    let brandMatched = false;
    let specMatched = false;
    let nameOrAliasMatched = false;

    // 1. Brand check
    if (prodBrandNorm && prodBrandNorm !== 'generic') {
      if (normSegment.includes(prodBrandNorm) || queryTokens.includes(singularize(prodBrandNorm))) {
        score += 45;
        brandMatched = true;
      }
    }

    // 2. Spec check
    const prodSpecs = extractSpecificationTokens(`${product.name} ${product.specification}`);
    for (const s of specTokens) {
      if (prodSpecs.includes(s) || prodSpecNorm.includes(s) || prodNameNorm.includes(s)) {
        score += 40;
        specMatched = true;
      } else if (prodSpecs.length > 0) {
        // Explicit spec requested that conflicts with this product's spec
        score -= 25;
      }
    }

    // 3. Name & Category & Alias token matches
    const prodWords = new Set(
      `${prodNameNorm} ${prodCatNorm}`.split(/\s+/).map(singularize).filter(Boolean)
    );

    for (const qt of queryTokens) {
      if (qt === prodBrandNorm) continue;
      if (prodWords.has(qt)) {
        score += 25;
        nameOrAliasMatched = true;
      } else if (aliases.some((al) => al === qt || al.split(' ').map(singularize).includes(qt))) {
        score += 18;
        nameOrAliasMatched = true;
      }
    }

    // Bonus for full phrase alias match
    for (const al of aliases) {
      if (al.includes(' ') && normSegment.includes(al)) {
        score += 20;
        nameOrAliasMatched = true;
      }
    }

    // Bonus if generic LED bulb 9W is requested with "led bulb 9w" and no brand specified
    if (prodBrandNorm === 'generic' && !brandMatched && specMatched && nameOrAliasMatched) {
      score += 10;
    }

    return {
      product,
      score,
      brandMatched,
      specMatched,
      nameOrAliasMatched,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];

  if (!top || top.score < 18 || !top.nameOrAliasMatched) {
    return {
      status: 'unknown',
      rawSegment: segment,
      quantity,
      reason: `No matching product found in Manisha Electricals catalogue for "${segment.trim()}".`,
    };
  }

  // Check ambiguity: multiple close candidates where user did not specify brand or spec
  const closeCompetitors = scored.filter(
    (item) => item.score >= top.score - 12 && item.score >= 18
  );

  if (closeCompetitors.length > 1) {
    // If top explicitly matched both brand & spec while others didn't, it's unambiguous
    const exactBrandAndSpec = closeCompetitors.filter((c) => c.brandMatched && c.specMatched);
    if (exactBrandAndSpec.length === 1) {
      const winner = exactBrandAndSpec[0].product;
      return {
        status: 'matched',
        rawSegment: segment,
        quantity,
        product: winner,
        unitPricePaise: winner.selling_price_paise,
        lineTotalPaise: calculateLineTotalPaise(quantity, winner.selling_price_paise),
      };
    }

    return {
      status: 'ambiguous',
      rawSegment: segment,
      quantity,
      candidates: closeCompetitors.slice(0, 4).map((c) => c.product),
      reason: `Multiple matching products found for "${segment.trim()}". Please select the exact brand/specification.`,
    };
  }

  return {
    status: 'matched',
    rawSegment: segment,
    quantity,
    product: top.product,
    unitPricePaise: top.product.selling_price_paise,
    lineTotalPaise: calculateLineTotalPaise(quantity, top.product.selling_price_paise),
  };
}

function extractRupeeAmount(text: string): number | null {
  const cleaned = text.replace(/(\d),(\d)/g, '$1$2');
  // Look for patterns like "14500 rupees", "₹5000", "worth 14500", "paid 5000"
  const m =
    cleaned.match(/(?:₹|rs\.?|inr|worth|paid|icchadu|kattadu|diya|jama|than|above|over)\s*(\d+(?:\.\d{1,2})?)/i) ||
    cleaned.match(/(\d+(?:\.\d{1,2})?)\s*(?:rupees|rs\.?|inr|rupai|rupaye|\/-)/i) ||
    cleaned.match(/\b(\d{3,7}(?:\.\d{1,2})?)\b/);

  if (!m) return null;
  const val = Number(m[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  return rupeesToPaise(val);
}

function computeDueDate(text: string): string {
  const lower = text.toLowerCase();
  const base = new Date();
  let offset = 7;
  if (/today|aaj|ee\s*roju|eroju/.test(lower)) {
    offset = 0;
  } else if (/tomorrow|kal|repu/.test(lower)) {
    offset = 1;
  } else if (/next week|varam|hafta/.test(lower)) {
    offset = 7;
  } else if (/next month|nelalu|mahina/.test(lower)) {
    offset = 30;
  } else {
    const daysMatch = lower.match(/in\s+(\d+)\s+days?/);
    if (daysMatch) {
      offset = Math.min(365, Math.max(1, Number(daysMatch[1])));
    }
  }
  base.setDate(base.getDate() + offset);
  return base.toISOString().slice(0, 10);
}

function extractCustomerNameFromText(text: string, knownCustomerNames: string[]): string | undefined {
  const lower = text.toLowerCase();
  // Prefer longest known customer name match first
  const sortedNames = [...knownCustomerNames].sort((a, b) => b.length - a.length);
  for (const name of sortedNames) {
    if (lower.includes(name.toLowerCase())) {
      return name;
    }
  }

  // Try regex patterns for new customer names
  const creditMatch = text.match(/^([A-Za-z][A-Za-z\s]{1,30}?)\s+(?:purchased|bought|took|paid|icchadu|kattadu|diya|ne|pending|baki|owes)/i);
  if (creditMatch?.[1]) {
    return creditMatch[1].trim();
  }
  const oweMatch = text.match(/how much does\s+([A-Za-z][A-Za-z\s]{1,30}?)\s+owe/i);
  if (oweMatch?.[1]) {
    return oweMatch[1].trim();
  }
  return undefined;
}

const KNOWN_BRANDS = [
  'Havells',
  'Polycab',
  'Finolex',
  'Crompton',
  'Orient',
  'Philips',
  'Syska',
  'Anchor',
  'Legrand',
  'Schneider',
  'Racold',
  'Bajaj',
  'Sudhakar',
  'Steelgrip',
  'V-Guard',
  'Luminous',
  'Usha',
  'Wipro',
  'Goldmedal',
  'KEI',
  'RR Kabel',
  'Eveready',
];

function inferProductCategory(text: string): string {
  const lower = text.toLowerCase();
  if (/\b(wire|wires|cable|cables|coil)\b/.test(lower)) return 'Wires and cables';
  if (/\b(fan|fans|exhaust|ventilator)\b/.test(lower)) return 'Fans';
  if (/\b(bulb|bulbs|led|tube|tubelight|light|lights|batten|panel)\b/.test(lower)) return 'Lights and bulbs';
  if (/\b(switch|switches|socket|sockets|plug|plate|regulator)\b/.test(lower)) return 'Switches and sockets';
  if (/\b(mcb|mcbs|breaker|distribution|db|rccb|isolator)\b/.test(lower)) return 'MCBs';
  if (/\b(geyser|geysers|water heater|heater)\b/.test(lower)) return 'Geysers';
  return 'Other electrical products';
}

function parseProductDraft(transcript: string): ParsedProductDraft {
  const cleaned = transcript.replace(/(\d),(\d)/g, '$1$2').trim();

  // Extract stock quantity ("stock 15", "qty 20", "15 in stock")
  let stockQty = 10;
  const stockMatch =
    cleaned.match(/(?:stock|qty|quantity)\s*(?:is|of|:)?\s*(\d+)/i) ||
    cleaned.match(/(\d+)\s*(?:in\s+stock)/i);
  if (stockMatch?.[1]) {
    stockQty = Math.max(0, Number(stockMatch[1]));
  }

  // Strip stock phrase before extracting price so stock number isn't mistaken for price
  const withoutStock = cleaned
    .replace(/(?:stock|qty|quantity)\s*(?:is|of|:)?\s*\d+/gi, ' ')
    .replace(/\d+\s*(?:in\s+stock)/gi, ' ');

  const priceMatch =
    withoutStock.match(/(?:₹|rs\.?|inr|price|rate|cost|at)\s*(?:is|of|:)?\s*(\d+(?:\.\d{1,2})?)/i) ||
    withoutStock.match(/(\d+(?:\.\d{1,2})?)\s*(?:rupees|rs\.?|inr|rupai|rupaye|\/-)/i);
  const sellingPriceRupees = priceMatch?.[1] ? Number(priceMatch[1]) : 0;

  // Detect unit
  let unit = '';
  const unitMatch = withoutStock.match(
    /\b(?:per\s+)?(bundle|bundles|coil|coils|pcs|pieces|piece|box|boxes|meter|meters|metre|metres|set|sets|pack|packs)\b/i
  );
  if (unitMatch?.[1]) {
    const rawUnit = unitMatch[1].toLowerCase();
    if (rawUnit === 'bundles' || rawUnit === 'coil' || rawUnit === 'coils') unit = 'bundle';
    else if (rawUnit === 'pieces' || rawUnit === 'piece') unit = 'pcs';
    else if (rawUnit === 'boxes') unit = 'box';
    else if (rawUnit === 'meters' || rawUnit === 'metre' || rawUnit === 'metres') unit = 'meter';
    else if (rawUnit === 'sets') unit = 'set';
    else if (rawUnit === 'packs') unit = 'pack';
    else unit = rawUnit;
  }

  // Detect brand
  let brand = 'Generic';
  for (const b of KNOWN_BRANDS) {
    if (new RegExp(`\\b${b.replace('-', '[-\\s]?')}\\b`, 'i').test(cleaned)) {
      brand = b;
      break;
    }
  }

  const category = inferProductCategory(cleaned);
  if (!unit) {
    unit = category === 'Wires and cables' ? 'bundle' : 'pcs';
  }

  const specs = extractSpecificationTokens(cleaned);
  const specification = specs.join(' ').toUpperCase().replace('MM', ' mm');

  // Build clean product name by removing command prefix, price, stock, unit, and brand
  let namePart = withoutStock
    .replace(/^(?:please\s+)?(?:add|create)\s+(?:a\s+)?(?:new\s+)?(?:item|product)\s*/i, '')
    .replace(/^(?:new\s+(?:item|product))\s*/i, '')
    .replace(/(?:₹|rs\.?|inr|price|rate|cost|at)\s*(?:is|of|:)?\s*\d+(?:\.\d{1,2})?/gi, ' ')
    .replace(/\d+(?:\.\d{1,2})?\s*(?:rupees|rs\.?|inr|rupai|rupaye|\/-)/gi, ' ')
    .replace(/\b(?:per\s+)?(bundle|bundles|coil|coils|pcs|pieces|piece|box|boxes|meter|meters|metre|metres|set|sets|pack|packs)\b/gi, ' ')
    .replace(/\b(?:in\s+(?:wires and cables|fans|lights and bulbs|switches and sockets|mcbs|geysers|other electrical products))\b/gi, ' ');

  if (brand !== 'Generic') {
    namePart = namePart.replace(new RegExp(`\\b${brand.replace('-', '[-\\s]?')}\\b`, 'i'), ' ');
  }

  const cleanName = namePart
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase());

  const finalName = cleanName || (specification ? `${category.split(' ')[0]} ${specification}` : 'New Electrical Item');
  const aliasTokens = Array.from(
    new Set(
      [
        finalName.toLowerCase(),
        brand !== 'Generic' ? `${brand.toLowerCase()} ${finalName.toLowerCase()}` : '',
        ...specs,
      ].filter(Boolean)
    )
  ).join(', ');

  return {
    name: finalName,
    brand,
    category,
    specification,
    unit,
    sellingPriceRupees: Number.isFinite(sellingPriceRupees) ? sellingPriceRupees : 0,
    stockQty,
    aliases: aliasTokens,
  };
}

export function parseVoiceCommand(
  transcript: string,
  catalogue: ProductRecord[],
  knownCustomerNames: string[] = []
): ParsedCommandResult {
  const trimmed = transcript.trim();
  const lower = trimmed.toLowerCase();

  if (!trimmed) {
    return { intent: 'UNKNOWN', confidence: 'low', rawTranscript: transcript };
  }

  // 0. Add new product by voice ("Add new item Havells 4 mm wire 2200 rupees per bundle stock 15")
  if (/^(?:please\s+)?(?:(?:add|create)\s+(?:a\s+)?(?:new\s+)?(?:item|product)|new\s+(?:item|product))\b/i.test(lower)) {
    const productDraft = parseProductDraft(trimmed);
    return {
      intent: 'PRODUCT_ADD',
      productDraft,
      confidence: productDraft.sellingPriceRupees > 0 ? 'high' : 'medium',
      rawTranscript: transcript,
    };
  }

  // 0b. Explicit customer search ("Search customer Ramesh", "Find Ramesh", "Show customer Laxmi")
  const searchCustMatch = trimmed.match(
    /^(?:please\s+)?(?:search|find|look\s*up|lookup|show)\s+(customer|client|account)?\s*(.+)$/i
  );
  if (
    searchCustMatch?.[2] &&
    !/owing|owe|dues|pending|collection|more than|above/i.test(lower)
  ) {
    const hasExplicitCustomerKeyword = Boolean(searchCustMatch[1]);
    const customerQuery = searchCustMatch[2].replace(/^(?:customer|for)\s+/i, '').trim();
    const matchesKnownCustomer = knownCustomerNames.some((n) =>
      n.toLowerCase().includes(customerQuery.toLowerCase())
    );
    const looksLikePhone = /^\d{4,}$/.test(customerQuery.replace(/\s+/g, ''));
    if (customerQuery && (hasExplicitCustomerKeyword || matchesKnownCustomer || looksLikePhone)) {
      return {
        intent: 'SEARCH_CUSTOMER',
        customerQuery,
        confidence: 'high',
        rawTranscript: transcript,
      };
    }
  }

  // 1. Estimate lifecycle actions
  if (/(generate|create|save|confirm|print|download)\s+(?:the\s+)?(?:quotation|estimate|bill)|bill\s+cheyyi|estimate\s+save/i.test(lower)) {
    return {
      intent: 'ESTIMATE_ACTION',
      estimateAction: 'generate',
      confidence: 'high',
      rawTranscript: transcript,
    };
  }
  if (/(cancel|clear|discard|reset)\s+(?:the\s+)?(?:quotation|estimate|bill)|estimate\s+cancel/i.test(lower)) {
    return {
      intent: 'ESTIMATE_ACTION',
      estimateAction: 'cancel',
      confidence: 'high',
      rawTranscript: transcript,
    };
  }

  // 2. Dues & collection queries
  if (/who owes|everyone who owes|all pending|pending list|baaki list|dues list|evaru ivvali|show\s+(?:pending\s+)?dues/i.test(lower)) {
    return {
      intent: 'QUERY_DUES',
      duesQuery: { type: 'all_owing' },
      confidence: 'high',
      rawTranscript: transcript,
    };
  }
  if (/today'?s?\s+collection|collection list|aaj ka collection|ee roju collection/i.test(lower)) {
    return {
      intent: 'QUERY_DUES',
      duesQuery: { type: 'today_collection' },
      confidence: 'high',
      rawTranscript: transcript,
    };
  }
  if (/owing more than|owes more than|pending more than|above\s+(?:₹|rs\.?)?\s*\d+/i.test(lower)) {
    const thresholdPaise = extractRupeeAmount(trimmed) ?? 1000000;
    return {
      intent: 'QUERY_DUES',
      duesQuery: { type: 'above_threshold', thresholdPaise },
      confidence: 'high',
      rawTranscript: transcript,
    };
  }
  if (/how much does .+ owe|pending entha|baki kitna|kitna baki|balance entha|entha ivvali|\bbalance\b|\bdues\b/i.test(lower)) {
    const customerName = extractCustomerNameFromText(trimmed, knownCustomerNames);
    if (customerName) {
      return {
        intent: 'QUERY_DUES',
        customerName,
        duesQuery: { type: 'customer_balance', customerName },
        confidence: 'high',
        rawTranscript: transcript,
      };
    }
    return {
      intent: 'QUERY_DUES',
      duesQuery: { type: 'all_owing' },
      confidence: 'medium',
      rawTranscript: transcript,
    };
  }

  // 3. Payment recording ("Ramesh paid 5,000 rupees", "Ramesh 5000 icchadu")
  if (/\b(paid|payment|icchadu|ichadu|kattadu|diya|jama)\b/i.test(lower)) {
    const amountPaise = extractRupeeAmount(trimmed);
    const customerName = extractCustomerNameFromText(trimmed, knownCustomerNames);
    if (amountPaise && customerName) {
      return {
        intent: 'RECORD_PAYMENT',
        customerName,
        amountPaise,
        confidence: 'high',
        rawTranscript: transcript,
      };
    }
  }

  // 4. Credit purchase recording ("Ramesh purchased items worth 14,500 rupees. He will pay next week.")
  if (/\b(purchased|bought|worth|credit|udhaar|udhar|baki)\b/i.test(lower) && /\d/.test(lower)) {
    const amountPaise = extractRupeeAmount(trimmed);
    const customerName = extractCustomerNameFromText(trimmed, knownCustomerNames);
    if (amountPaise && customerName) {
      return {
        intent: 'RECORD_CREDIT',
        customerName,
        amountPaise,
        dueDate: computeDueDate(trimmed),
        description: trimmed,
        confidence: 'high',
        rawTranscript: transcript,
      };
    }
  }

  // 5. Estimate modifications ("Add one more fan", "Change wire quantity to three", "Remove LED bulbs")
  if (/^(?:add\s+one\s+more|add\s+\w+\s+more|one\s+more)/i.test(lower)) {
    const { quantity } = extractQuantity(trimmed);
    const cleanedTarget = trimmed.replace(/^(?:add\s+)?(?:one|\d+)\s+more\s+/i, '').trim();
    return {
      intent: 'ESTIMATE_MODIFY',
      modification: {
        action: 'add_more',
        targetQuery: cleanedTarget || trimmed,
        quantity,
      },
      confidence: 'high',
      rawTranscript: transcript,
    };
  }

  const changeQtyMatch = lower.match(/(?:change|set|update)\s+(.+?)\s+(?:quantity|qty)?\s*(?:to|=)\s*([a-z0-9.]+)/i);
  if (changeQtyMatch) {
    const targetQuery = changeQtyMatch[1].trim();
    const { quantity } = extractQuantity(changeQtyMatch[2]);
    return {
      intent: 'ESTIMATE_MODIFY',
      modification: {
        action: 'set_quantity',
        targetQuery,
        quantity,
      },
      confidence: 'high',
      rawTranscript: transcript,
    };
  }

  if (/\b(remove|delete|teeseyyi|hatao|nikalo)\b/i.test(lower)) {
    const targetQuery = trimmed
      .replace(/\b(remove|delete|teeseyyi|hatao|nikalo|the|items?)\b/gi, '')
      .trim();
    return {
      intent: 'ESTIMATE_MODIFY',
      modification: {
        action: 'remove',
        targetQuery: targetQuery || trimmed,
      },
      confidence: 'high',
      rawTranscript: transcript,
    };
  }

  // 6. Estimate item parsing (comma, "and", "mariyu", "aur" separated)
  const segments = trimmed
    .split(/,|\band\b|\bmariyu\b|\baur\b/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const items = segments.map((seg) => matchProductSegment(seg, catalogue));
  const anyMatchedOrAmbiguous = items.some((i) => i.status === 'matched' || i.status === 'ambiguous');

  if (anyMatchedOrAmbiguous) {
    return {
      intent: 'ESTIMATE_ADD_ITEMS',
      items,
      confidence: items.every((i) => i.status === 'matched') ? 'high' : 'medium',
      rawTranscript: transcript,
    };
  }

  // 7. Fallback: if transcript matches a known customer name directly, treat as customer search
  const matchedCustomerName = knownCustomerNames.find(
    (name) => name.toLowerCase() === lower || name.toLowerCase().includes(lower)
  );
  if (matchedCustomerName) {
    return {
      intent: 'SEARCH_CUSTOMER',
      customerQuery: trimmed,
      customerName: matchedCustomerName,
      confidence: 'medium',
      rawTranscript: transcript,
    };
  }

  return {
    intent: 'UNKNOWN',
    items,
    confidence: 'low',
    rawTranscript: transcript,
  };
}
