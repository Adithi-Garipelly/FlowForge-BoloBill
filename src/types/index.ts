export type LanguageCode = 'en-IN' | 'te-IN' | 'hi-IN' | 'auto';

export type PageId =
  | 'dashboard'
  | 'estimates'
  | 'inventory'
  | 'customers'
  | 'dues'
  | 'collections'
  | 'reminders'
  | 'reports';

export type UserRole = 'owner' | 'worker';

export interface BusinessSettings {
  id: number;
  shop_name: string;
  tagline: string;
  business_type: 'electrical' | 'hardware' | 'plumbing' | 'paint' | 'tiles' | 'general';
  address: string;
  city: string;
  state: string;
  phone: string;
  gstin: string;
  currency_code: string;
  default_language: string;
  owner_pin?: string;
  updated_at: string;
}

export interface Product {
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
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  address: string;
  notes: string;
  total_purchases_paise: number;
  total_paid_paise: number;
  outstanding_balance_paise: number;
  next_due_date?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EstimateItem {
  id?: number;
  estimate_id?: number;
  product_id: number | null;
  product_name: string;
  brand: string;
  specification: string;
  unit: string;
  quantity: number;
  unit_price_paise: number;
  line_total_paise: number;
  is_sample_price: number;
}

export interface Estimate {
  id: number;
  estimate_number: string;
  customer_id: number | null;
  customer_name_snapshot: string;
  customer_phone_snapshot: string;
  subtotal_paise: number;
  discount_paise: number;
  grand_total_paise: number;
  status: 'draft' | 'confirmed' | 'converted_to_credit' | 'cancelled';
  voice_transcript: string;
  language_used: string;
  notes: string;
  created_at: string;
  item_count?: number;
  items?: EstimateItem[];
}

export interface CreditTransaction {
  id: number;
  customer_id: number;
  estimate_id: number | null;
  description: string;
  amount_paise: number;
  transaction_date: string;
  due_date: string | null;
  status: 'unpaid' | 'partial' | 'paid';
  voice_transcript: string;
  created_at: string;
}

export interface Payment {
  id: number;
  customer_id: number;
  customer_name?: string;
  customer_phone?: string;
  current_balance_paise?: number;
  credit_transaction_id: number | null;
  amount_paise: number;
  payment_mode: 'cash' | 'upi' | 'bank_transfer' | 'cheque';
  reference_note: string;
  idempotency_key: string | null;
  voice_transcript: string;
  payment_date: string;
  created_at: string;
}

export interface Reminder {
  id: number;
  customer_id: number;
  customer_name?: string;
  customer_phone?: string;
  outstanding_balance_paise?: number;
  credit_transaction_id: number | null;
  title: string;
  notes: string;
  amount_paise: number;
  remind_at: string;
  interval_days: number;
  status: 'pending' | 'completed' | 'dismissed';
  created_at: string;
  updated_at: string;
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

export interface DashboardData {
  metrics: {
    salesTodayPaise: number;
    estimatesTodayCount: number;
    estimatesTotalCount: number;
    totalPendingDuesPaise: number;
    collectedTodayPaise: number;
    totalCustomers: number;
  };
  recentEstimates: Estimate[];
  recentPayments: Payment[];
  customersRequiringCollection: Customer[];
}

export interface VoiceStatus {
  wispr: {
    configured: boolean;
    provider: 'wispr_flow' | 'browser_fallback';
    endpoint: string;
    message: string;
  };
  geminiConfigured: boolean;
  browserFallbackAvailable: boolean;
}

export interface ParsedLineMatch {
  status: 'matched' | 'ambiguous' | 'unknown';
  rawSegment: string;
  quantity: number;
  product?: Product;
  unitPricePaise?: number;
  lineTotalPaise?: number;
  candidates?: Product[];
  reason?: string;
}

export interface VoiceInterpretResponse {
  parsed: {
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
  };
  usedGemini: boolean;
  spokenReply: string;
  duesResults?: Customer[];
  matchedCustomer?: Customer;
}
