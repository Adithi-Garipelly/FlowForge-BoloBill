import { getDatabase } from '../config/database.ts';
import { formatINRFromPaise, rupeesToPaise } from '../utils/currency.ts';
import { interpretWithGemini, isGeminiConfigured } from './geminiService.ts';
import {
  matchProductSegment,
  parseVoiceCommand,
  type ParsedCommandResult,
  type ProductRecord,
} from './parserService.ts';

export interface CustomerSummary {
  id: number;
  name: string;
  phone: string;
  address: string;
  total_purchases_paise: number;
  total_paid_paise: number;
  outstanding_balance_paise: number;
}

export interface VoiceInterpretResponse {
  parsed: ParsedCommandResult;
  usedGemini: boolean;
  spokenReply: string;
  duesResults?: CustomerSummary[];
  matchedCustomer?: CustomerSummary;
}

export async function interpretVoiceTranscript(transcript: string): Promise<VoiceInterpretResponse> {
  const db = getDatabase();
  const catalogue = db.prepare('SELECT * FROM products ORDER BY id ASC').all() as ProductRecord[];
  const customers = db
    .prepare(
      'SELECT id, name, phone, address, total_purchases_paise, total_paid_paise, outstanding_balance_paise FROM customers ORDER BY name ASC'
    )
    .all() as CustomerSummary[];

  const customerNames = customers.map((c) => c.name);
  let parsed = parseVoiceCommand(transcript, catalogue, customerNames);
  let usedGemini = false;

  // Optional Gemini enhancement only if deterministic parser couldn't resolve and GEMINI_API_KEY is configured
  if (parsed.intent === 'UNKNOWN' && isGeminiConfigured()) {
    const aiResult = await interpretWithGemini(
      transcript,
      catalogue.map((p) => ({
        name: p.name,
        brand: p.brand,
        specification: p.specification,
        category: p.category,
      })),
      customerNames
    );

    if (aiResult && aiResult.intent !== 'UNKNOWN') {
      usedGemini = true;
      if (aiResult.intent === 'ESTIMATE_ADD_ITEMS' && aiResult.items?.length) {
        const items = aiResult.items.map((item) => {
          const phrase = `${item.quantity} ${item.brand ?? ''} ${item.productQuery} ${item.spec ?? ''}`.trim();
          return matchProductSegment(phrase, catalogue);
        });
        parsed = {
          intent: 'ESTIMATE_ADD_ITEMS',
          items,
          confidence: items.every((i) => i.status === 'matched') ? 'high' : 'medium',
          rawTranscript: transcript,
        };
      } else if (aiResult.intent === 'RECORD_PAYMENT' && aiResult.customerName && aiResult.amountRupees) {
        parsed = {
          intent: 'RECORD_PAYMENT',
          customerName: aiResult.customerName,
          amountPaise: rupeesToPaise(aiResult.amountRupees),
          confidence: 'medium',
          rawTranscript: transcript,
        };
      } else if (aiResult.intent === 'RECORD_CREDIT' && aiResult.customerName && aiResult.amountRupees) {
        const due = new Date();
        due.setDate(due.getDate() + (aiResult.dueDateOffsetDays ?? 7));
        parsed = {
          intent: 'RECORD_CREDIT',
          customerName: aiResult.customerName,
          amountPaise: rupeesToPaise(aiResult.amountRupees),
          dueDate: due.toISOString().slice(0, 10),
          description: aiResult.description || transcript,
          confidence: 'medium',
          rawTranscript: transcript,
        };
      } else if (aiResult.intent === 'QUERY_DUES' && aiResult.duesQueryType) {
        parsed = {
          intent: 'QUERY_DUES',
          customerName: aiResult.customerName,
          duesQuery: {
            type: aiResult.duesQueryType,
            customerName: aiResult.customerName,
            thresholdPaise: aiResult.thresholdRupees
              ? rupeesToPaise(aiResult.thresholdRupees)
              : undefined,
          },
          confidence: 'medium',
          rawTranscript: transcript,
        };
      }
    }
  }

  // Enrich response with live SQLite query results & spoken summary
  let duesResults: CustomerSummary[] | undefined;
  let matchedCustomer: CustomerSummary | undefined;
  let spokenReply = '';

  if (parsed.intent === 'PRODUCT_ADD' && parsed.productDraft) {
    const d = parsed.productDraft;
    spokenReply =
      d.sellingPriceRupees > 0
        ? `Prepared new product ${d.brand} ${d.name} at ₹${d.sellingPriceRupees} per ${d.unit}. Please review and save.`
        : `Prepared new product ${d.brand} ${d.name}. Please enter the selling price and save.`;
  } else if (parsed.intent === 'SEARCH_CUSTOMER' && parsed.customerQuery) {
    const q = parsed.customerQuery.toLowerCase();
    duesResults = customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
    );
    if (duesResults.length === 1) {
      matchedCustomer = duesResults[0];
      spokenReply = `Found ${matchedCustomer.name}. Pending balance is ${formatINRFromPaise(matchedCustomer.outstanding_balance_paise)}.`;
    } else if (duesResults.length > 1) {
      spokenReply = `Found ${duesResults.length} customers matching "${parsed.customerQuery}".`;
    } else {
      spokenReply = `No customer found matching "${parsed.customerQuery}".`;
    }
  } else if (parsed.intent === 'ESTIMATE_ADD_ITEMS' && parsed.items) {
    const matched = parsed.items.filter((i) => i.status === 'matched');
    const ambiguous = parsed.items.filter((i) => i.status === 'ambiguous');
    const unknown = parsed.items.filter((i) => i.status === 'unknown');
    const addedTotal = matched.reduce((acc, item) => acc + (item.lineTotalPaise ?? 0), 0);

    if (matched.length > 0 && ambiguous.length === 0 && unknown.length === 0) {
      spokenReply = `Added ${matched.length} item${matched.length > 1 ? 's' : ''}. Estimate subtotal is ${formatINRFromPaise(addedTotal)}.`;
    } else if (ambiguous.length > 0) {
      spokenReply = `Matched ${matched.length} item(s). Please select the exact brand or specification for ${ambiguous.map((a) => a.rawSegment).join(', ')}.`;
    } else {
      spokenReply = `Could not match "${unknown.map((u) => u.rawSegment).join(', ')}" in the catalogue. Please repeat or pick manually.`;
    }
  } else if (parsed.intent === 'ESTIMATE_MODIFY' && parsed.modification) {
    spokenReply = `Updating estimate: ${parsed.modification.action.replace('_', ' ')} for ${parsed.modification.targetQuery}.`;
  } else if (parsed.intent === 'ESTIMATE_ACTION') {
    spokenReply =
      parsed.estimateAction === 'generate'
        ? 'Preparing quotation for confirmation.'
        : 'Estimate draft cleared.';
  } else if (parsed.intent === 'RECORD_PAYMENT' && parsed.customerName && parsed.amountPaise) {
    matchedCustomer = customers.find(
      (c) => c.name.toLowerCase() === parsed.customerName!.toLowerCase()
    ) || customers.find((c) => c.name.toLowerCase().includes(parsed.customerName!.toLowerCase()));

    if (matchedCustomer) {
      spokenReply = `Confirm recording payment of ${formatINRFromPaise(parsed.amountPaise)} from ${matchedCustomer.name}. Current balance is ${formatINRFromPaise(matchedCustomer.outstanding_balance_paise)}.`;
    } else {
      spokenReply = `Customer "${parsed.customerName}" was not found. Please select an existing customer.`;
    }
  } else if (parsed.intent === 'RECORD_CREDIT' && parsed.customerName && parsed.amountPaise) {
    matchedCustomer = customers.find(
      (c) => c.name.toLowerCase() === parsed.customerName!.toLowerCase()
    ) || customers.find((c) => c.name.toLowerCase().includes(parsed.customerName!.toLowerCase()));

    spokenReply = `Ready to save credit sale of ${formatINRFromPaise(parsed.amountPaise)} for ${matchedCustomer ? matchedCustomer.name : parsed.customerName}, due ${parsed.dueDate}.`;
  } else if (parsed.intent === 'QUERY_DUES' && parsed.duesQuery) {
    if (parsed.duesQuery.type === 'all_owing') {
      duesResults = customers.filter((c) => c.outstanding_balance_paise > 0);
      const total = duesResults.reduce((s, c) => s + c.outstanding_balance_paise, 0);
      spokenReply = `${duesResults.length} customers owe a total of ${formatINRFromPaise(total)}.`;
    } else if (parsed.duesQuery.type === 'above_threshold') {
      const thresh = parsed.duesQuery.thresholdPaise ?? 1000000;
      duesResults = customers.filter((c) => c.outstanding_balance_paise > thresh);
      spokenReply = `Found ${duesResults.length} customer${duesResults.length === 1 ? '' : 's'} owing more than ${formatINRFromPaise(thresh)}.`;
    } else if (parsed.duesQuery.type === 'today_collection') {
      const today = new Date().toISOString().slice(0, 10);
      const dueTodayRows = db
        .prepare(
          `SELECT DISTINCT c.id, c.name, c.phone, c.address, c.total_purchases_paise, c.total_paid_paise, c.outstanding_balance_paise
           FROM customers c
           JOIN credit_transactions ct ON ct.customer_id = c.id
           WHERE c.outstanding_balance_paise > 0 AND ct.status != 'paid' AND (ct.due_date IS NULL OR ct.due_date <= ?)`
        )
        .all(today) as CustomerSummary[];
      duesResults = dueTodayRows.length > 0 ? dueTodayRows : customers.filter((c) => c.outstanding_balance_paise > 0);
      spokenReply = `Today's collection list has ${duesResults.length} customer${duesResults.length === 1 ? '' : 's'}.`;
    } else if (parsed.duesQuery.type === 'customer_balance') {
      const target = parsed.duesQuery.customerName?.toLowerCase() ?? '';
      duesResults = target
        ? customers.filter((c) => c.name.toLowerCase().includes(target))
        : customers.filter((c) => c.outstanding_balance_paise > 0);
      if (duesResults.length === 1) {
        matchedCustomer = duesResults[0];
        spokenReply = `${matchedCustomer.name} owes ${formatINRFromPaise(matchedCustomer.outstanding_balance_paise)}.`;
      } else if (duesResults.length > 1) {
        spokenReply = `Found ${duesResults.length} matching customers.`;
      } else {
        spokenReply = `No pending balance found for ${parsed.duesQuery.customerName || 'that customer'}.`;
      }
    }
  } else {
    spokenReply = 'Sorry, I could not understand that command clearly. Please try again or use the manual buttons.';
  }

  return {
    parsed,
    usedGemini,
    spokenReply,
    duesResults,
    matchedCustomer,
  };
}
