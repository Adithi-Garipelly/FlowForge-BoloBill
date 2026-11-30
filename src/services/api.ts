import type {
  BusinessSettings,
  CreditTransaction,
  Customer,
  DashboardData,
  Estimate,
  EstimateItem,
  Payment,
  Product,
  Reminder,
  VoiceInterpretResponse,
  VoiceStatus,
} from '../types/index.ts';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getHealth: () =>
    request<{
      status: string;
      database: string;
      wisprConfigured: boolean;
      geminiConfigured: boolean;
    }>('/api/health'),

  getDashboard: () => request<DashboardData>('/api/dashboard'),

  getReports: () =>
    request<{
      totals: {
        total_estimates_value_paise: number;
        total_estimates_count: number;
        total_collected_paise: number;
        total_outstanding_paise: number;
        low_stock_count: number;
      };
      categoryBreakdown: Array<{
        category: string;
        product_count: number;
        total_stock: number;
        inventory_value_paise: number;
      }>;
      paymentModeBreakdown: Array<{
        payment_mode: string;
        tx_count: number;
        total_paise: number;
      }>;
      topCustomers: Customer[];
    }>('/api/reports'),

  getSettings: () => request<{ settings: BusinessSettings }>('/api/settings'),
  updateSettings: (payload: Partial<BusinessSettings>) =>
    request<{ settings: BusinessSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Products
  getProducts: (params?: { search?: string; category?: string; brand?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.category && params.category !== 'All') qs.set('category', params.category);
    if (params?.brand && params.brand !== 'All') qs.set('brand', params.brand);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ products: Product[] }>(`/api/products${suffix}`);
  },

  createProduct: (payload: {
    sku?: string;
    name: string;
    brand: string;
    category: string;
    specification?: string;
    unit?: string;
    sellingPriceRupees: number;
    stock_qty: number;
    is_sample_price?: boolean;
    aliases?: string;
  }) =>
    request<{ product: Product }>('/api/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProduct: (
    id: number,
    payload: Partial<{
      name: string;
      brand: string;
      category: string;
      specification: string;
      unit: string;
      sellingPriceRupees: number;
      selling_price_paise: number;
      stock_qty: number;
      is_sample_price: boolean;
      aliases: string;
    }>
  ) =>
    request<{ product: Product }>(`/api/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteProduct: (id: number) =>
    request<{ deleted: boolean; id: number }>(`/api/products/${id}`, {
      method: 'DELETE',
    }),

  importProductsCsv: (
    items: Array<{
      sku?: string;
      name: string;
      brand: string;
      category: string;
      specification?: string;
      unit?: string;
      sellingPriceRupees: number;
      stock_qty: number;
      aliases?: string;
    }>
  ) =>
    request<{ importedCount: number }>('/api/products/import', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),

  // Customers
  getCustomers: (search?: string) => {
    const suffix = search ? `?search=${encodeURIComponent(search)}` : '';
    return request<{ customers: Customer[] }>(`/api/customers${suffix}`);
  },

  createCustomer: (payload: { name: string; phone?: string; address?: string; notes?: string }) =>
    request<{ customer: Customer }>('/api/customers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getCustomerDetail: (id: number) =>
    request<{
      customer: Customer;
      creditTransactions: CreditTransaction[];
      payments: Payment[];
      estimates: Estimate[];
    }>(`/api/customers/${id}`),

  // Estimates
  getEstimates: () => request<{ estimates: Estimate[] }>('/api/estimates'),

  createEstimate: (payload: {
    customerId?: number | null;
    customerName?: string;
    customerPhone?: string;
    items: Array<{
      productId: number | null;
      productName: string;
      brand: string;
      specification: string;
      unit: string;
      quantity: number;
      unitPricePaise: number;
      isSamplePrice: boolean;
    }>;
    discountRupees?: number;
    markAsCredit?: boolean;
    dueDate?: string;
    reminderDays?: number;
    remindAt?: string;
    voiceTranscript?: string;
    languageUsed?: string;
    notes?: string;
  }) =>
    request<{ estimate: Estimate & { items: EstimateItem[] } }>('/api/estimates', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateEstimate: (
    id: number,
    payload: {
      customerId?: number | null;
      customerName?: string;
      customerPhone?: string;
      items: Array<{
        productId: number | null;
        productName: string;
        brand: string;
        specification: string;
        unit: string;
        quantity: number;
        unitPricePaise: number;
        isSamplePrice: boolean;
      }>;
      discountRupees?: number;
      notes?: string;
    }
  ) =>
    request<{ estimate: Estimate & { items: EstimateItem[] } }>(`/api/estimates/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Dues & Payments
  getDues: (params?: { minAmount?: number; dueToday?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.minAmount) qs.set('minAmount', String(params.minAmount));
    if (params?.dueToday) qs.set('dueToday', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ dues: Customer[] }>(`/api/dues${suffix}`);
  },

  createCreditTransaction: (payload: {
    customerId?: number;
    customerName?: string;
    customerPhone?: string;
    description: string;
    amountRupees?: number;
    amountPaise?: number;
    dueDate?: string;
    reminderDays?: number;
    remindAt?: string;
    voiceTranscript?: string;
  }) =>
    request<{ customer: Customer }>('/api/dues', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Reminders & Calendar
  getReminders: (status?: string) => {
    const suffix = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    return request<{ reminders: Reminder[] }>(`/api/reminders${suffix}`);
  },

  createReminder: (payload: {
    customerId: number;
    creditTransactionId?: number | null;
    title?: string;
    notes?: string;
    amountRupees?: number;
    amountPaise?: number;
    remindAt?: string;
    afterDays?: number;
  }) =>
    request<{ reminder: Reminder }>('/api/reminders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateReminder: (
    id: number,
    payload: {
      status?: 'pending' | 'completed' | 'dismissed';
      remindAt?: string;
      snoozeDays?: number;
      title?: string;
      notes?: string;
    }
  ) =>
    request<{ reminder: Reminder }>(`/api/reminders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteReminder: (id: number) =>
    request<{ deleted: boolean; id: number }>(`/api/reminders/${id}`, {
      method: 'DELETE',
    }),

  getPayments: () => request<{ payments: Payment[] }>('/api/payments'),

  recordPayment: (payload: {
    customerId: number;
    amountRupees?: number;
    amountPaise?: number;
    paymentMode?: 'cash' | 'upi' | 'bank_transfer' | 'cheque';
    referenceNote?: string;
    idempotencyKey?: string;
    voiceTranscript?: string;
  }) =>
    request<{ payment: Payment; customer: Customer }>('/api/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Voice
  getVoiceStatus: () => request<VoiceStatus>('/api/voice/status'),

  transcribeWithWispr: (payload: {
    audioBase64: string;
    language?: string[];
    context?: { before_text?: string };
  }) =>
    request<{
      provider: string;
      text: string;
      detected_language?: string;
    }>('/api/voice/transcribe', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  interpretVoice: (transcript: string) =>
    request<VoiceInterpretResponse>('/api/voice/interpret', {
      method: 'POST',
      body: JSON.stringify({ transcript }),
    }),
};
