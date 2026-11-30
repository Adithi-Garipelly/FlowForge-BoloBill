import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Lock,
  MessageCircle,
  Minus,
  Pencil,
  Plus,
  Search,
  Trash2,
  Unlock,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { VoiceButton } from '../components/VoiceButton.tsx';
import { VoiceDictateButton } from '../components/VoiceInputButton.tsx';
import { useVoiceAssistant } from '../hooks/useVoiceAssistant.ts';
import { useI18n } from '../i18n/LanguageContext.tsx';
import { api } from '../services/api.ts';
import {
  applyEstimateModification,
  productToEstimateItem,
} from '../services/parserService.ts';
import type {
  BusinessSettings,
  Customer,
  Estimate,
  EstimateItem,
  LanguageCode,
  ParsedLineMatch,
  Product,
  UserRole,
  VoiceInterpretResponse,
} from '../types/index.ts';
import {
  formatDate,
  formatINR,
  generatePdfQuotation,
  paiseToRupees,
  rupeesToPaise,
} from '../utils/formatters.ts';
import {
  buildEstimateWhatsAppText,
  normalizeIndianPhone,
  openWhatsAppChat,
} from '../utils/whatsapp.ts';

interface EstimatesProps {
  language: LanguageCode;
  userRole?: UserRole;
  onRequestOwnerMode?: () => void;
  initialVoicePayload?: { result: VoiceInterpretResponse; transcript: string } | null;
  onClearInitialPayload: () => void;
  preselectedProduct?: Product | null;
  onClearPreselectedProduct: () => void;
}

export function Estimates({
  language,
  userRole = 'owner',
  onRequestOwnerMode,
  initialVoicePayload,
  onClearInitialPayload,
  preselectedProduct,
  onClearPreselectedProduct,
}: EstimatesProps) {
  const { t } = useI18n();
  const isOwner = userRole === 'owner';

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [savedEstimates, setSavedEstimates] = useState<Estimate[]>([]);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);

  const [draftItems, setDraftItems] = useState<EstimateItem[]>([]);
  const [editingEstimateId, setEditingEstimateId] = useState<number | null>(null);
  const [editingEstimateNumber, setEditingEstimateNumber] = useState<string | null>(null);
  const [ambiguousMatches, setAmbiguousMatches] = useState<ParsedLineMatch[]>([]);
  const [unknownSegments, setUnknownSegments] = useState<string[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [walkInName, setWalkInName] = useState('Walk-in Customer');
  const [customerPhoneInput, setCustomerPhoneInput] = useState('');

  const [discountMode, setDiscountMode] = useState<'flat' | 'percent' | 'final'>('flat');
  const [discountRupees, setDiscountRupees] = useState(0);
  const [discountPercentInput, setDiscountPercentInput] = useState('');
  const [finalPriceInput, setFinalPriceInput] = useState('');

  const [markAsCredit, setMarkAsCredit] = useState(false);
  const [reminderDays, setReminderDays] = useState(7);
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [lastTranscript, setLastTranscript] = useState('');

  const [manualProductId, setManualProductId] = useState<string>('');
  const [manualQty, setManualQty] = useState<number>(1);
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');

  const [whatsappModal, setWhatsappModal] = useState<{
    phone: string;
    customerName: string;
    message: string;
  } | null>(null);

  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [prodRes, custRes, estRes, setRes] = await Promise.all([
      api.getProducts(),
      api.getCustomers(),
      api.getEstimates(),
      api.getSettings(),
    ]);
    setProducts(prodRes.products);
    setCustomers(custRes.customers);
    setSavedEstimates(estRes.estimates);
    setSettings(setRes.settings);
    if (prodRes.products.length > 0 && !manualProductId) {
      setManualProductId(String(prodRes.products[0].id));
    }
  }, [manualProductId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const addOrMergeItem = useCallback((newItem: EstimateItem) => {
    setDraftItems((prev) => {
      const idx = prev.findIndex(
        (p) => p.product_id !== null && p.product_id === newItem.product_id
      );
      if (idx >= 0) {
        return prev.map((item, i) => {
          if (i !== idx) return item;
          const nextQty = item.quantity + newItem.quantity;
          return {
            ...item,
            quantity: nextQty,
            line_total_paise: Math.round(nextQty * item.unit_price_paise),
          };
        });
      }
      return [...prev, newItem];
    });
  }, []);

  const applyInterpretResult = useCallback(
    (res: VoiceInterpretResponse, transcript: string) => {
      setLastTranscript((prev) => (prev ? `${prev}; ${transcript}` : transcript));

      if (res.parsed.intent === 'ESTIMATE_ADD_ITEMS' && res.parsed.items) {
        const matched = res.parsed.items.filter((i) => i.status === 'matched' && i.product);
        const ambiguous = res.parsed.items.filter((i) => i.status === 'ambiguous');
        const unknown = res.parsed.items
          .filter((i) => i.status === 'unknown')
          .map((i) => i.rawSegment);

        for (const m of matched) {
          if (m.product) {
            addOrMergeItem(productToEstimateItem(m.product, m.quantity));
          }
        }
        setAmbiguousMatches((prev) => [...prev, ...ambiguous]);
        setUnknownSegments(unknown);
        return;
      }

      if (res.parsed.intent === 'ESTIMATE_MODIFY' && res.parsed.modification) {
        setDraftItems((prev) => {
          const { updatedItems, feedback } = applyEstimateModification(
            prev,
            res.parsed.modification!
          );
          setBannerMessage(feedback);
          return updatedItems;
        });
        return;
      }

      if (res.parsed.intent === 'ESTIMATE_ACTION') {
        if (res.parsed.estimateAction === 'generate') {
          setConfirmSaveOpen(true);
        } else if (res.parsed.estimateAction === 'cancel') {
          setDraftItems([]);
          setAmbiguousMatches([]);
          setUnknownSegments([]);
          setBannerMessage('Estimate draft cleared.');
        }
      }
    },
    [addOrMergeItem]
  );

  const voice = useVoiceAssistant(language, applyInterpretResult);

  // Handle payload passed from Dashboard voice bar
  useEffect(() => {
    if (initialVoicePayload) {
      applyInterpretResult(initialVoicePayload.result, initialVoicePayload.transcript);
      onClearInitialPayload();
    }
  }, [initialVoicePayload, applyInterpretResult, onClearInitialPayload]);

  // Handle "+ Estimate" clicked from Inventory page
  useEffect(() => {
    if (preselectedProduct) {
      addOrMergeItem(productToEstimateItem(preselectedProduct, 1));
      onClearPreselectedProduct();
    }
  }, [preselectedProduct, addOrMergeItem, onClearPreselectedProduct]);

  const subtotalPaise = draftItems.reduce((sum, item) => sum + item.line_total_paise, 0);
  const subtotalRupees = paiseToRupees(subtotalPaise);
  const discountPaise = Math.min(subtotalPaise, Math.max(0, rupeesToPaise(discountRupees || 0)));
  const grandTotalPaise = Math.max(0, subtotalPaise - discountPaise);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const selectedCustomer = customers.find((c) => String(c.id) === selectedCustomerId) || null;

  useEffect(() => {
    if (selectedCustomer) {
      setCustomerPhoneInput(selectedCustomer.phone || '');
    }
  }, [selectedCustomer]);

  const handleSelectDiscountMode = (mode: 'flat' | 'percent' | 'final') => {
    setDiscountMode(mode);
    if (mode === 'percent') {
      const pct = subtotalRupees > 0 ? Math.round((discountRupees / subtotalRupees) * 1000) / 10 : 0;
      setDiscountPercentInput(pct > 0 ? String(pct) : '');
    } else if (mode === 'final') {
      setFinalPriceInput(String(paiseToRupees(grandTotalPaise)));
    }
  };

  const handlePercentDiscountChange = (val: string) => {
    setDiscountPercentInput(val);
    const pct = Math.min(100, Math.max(0, Number(val) || 0));
    setDiscountRupees(Math.round((subtotalRupees * pct) / 100));
  };

  const handleFinalPriceChange = (val: string) => {
    setFinalPriceInput(val);
    const target = Math.max(0, Number(val) || 0);
    setDiscountRupees(Math.max(0, Math.round((subtotalRupees - target) * 100) / 100));
  };

  const handleSelectReminderDays = (days: number) => {
    setReminderDays(days);
    const d = new Date();
    d.setDate(d.getDate() + days);
    setDueDate(d.toISOString().slice(0, 10));
  };

  const handleResolveAmbiguity = (ambiguousIndex: number, chosen: Product, quantity: number) => {
    addOrMergeItem(productToEstimateItem(chosen, quantity));
    setAmbiguousMatches((prev) => prev.filter((_, idx) => idx !== ambiguousIndex));
  };

  const updateItemQty = (index: number, nextQty: number) => {
    const qty = Math.max(1, nextQty);
    setDraftItems((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? {
              ...item,
              quantity: qty,
              line_total_paise: Math.round(qty * item.unit_price_paise),
            }
          : item
      )
    );
  };

  const updateItemRateRupees = (index: number, nextRupees: number) => {
    if (!isOwner) return;
    const safeRupees = Math.max(0, Number.isFinite(nextRupees) ? nextRupees : 0);
    const paise = rupeesToPaise(safeRupees);
    setDraftItems((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? {
              ...item,
              unit_price_paise: paise,
              is_sample_price: 0,
              line_total_paise: Math.round(item.quantity * paise),
            }
          : item
      )
    );
  };

  const resetItemRateToCatalog = (index: number) => {
    if (!isOwner) return;
    const item = draftItems[index];
    if (!item?.product_id) return;
    const prod = products.find((p) => p.id === item.product_id);
    if (!prod) return;
    setDraftItems((prev) =>
      prev.map((row, idx) =>
        idx === index
          ? {
              ...row,
              unit_price_paise: prod.selling_price_paise,
              is_sample_price: prod.is_sample_price,
              line_total_paise: Math.round(row.quantity * prod.selling_price_paise),
            }
          : row
      )
    );
  };

  const removeItem = (index: number) => {
    setDraftItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleManualAdd = () => {
    const prod = products.find((p) => String(p.id) === manualProductId);
    if (!prod || manualQty <= 0) return;
    addOrMergeItem(productToEstimateItem(prod, manualQty));
  };

  const handleQuickCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerName.trim()) return;
    const res = await api.createCustomer({
      name: newCustomerName.trim(),
      phone: newCustomerPhone.trim(),
    });
    setCustomers((prev) => [...prev, res.customer]);
    setSelectedCustomerId(String(res.customer.id));
    setCustomerPhoneInput(res.customer.phone || '');
    setNewCustomerName('');
    setNewCustomerPhone('');
    setShowNewCustomerForm(false);
  };

  const handleLoadEstimateForOwnerEdit = (est: Estimate) => {
    if (!isOwner) {
      onRequestOwnerMode?.();
      return;
    }
    setEditingEstimateId(est.id);
    setEditingEstimateNumber(est.estimate_number);
    setDraftItems(est.items ?? []);
    setSelectedCustomerId(est.customer_id ? String(est.customer_id) : '');
    setWalkInName(est.customer_name_snapshot || 'Walk-in Customer');
    setCustomerPhoneInput(est.customer_phone_snapshot || '');
    setDiscountMode('flat');
    setDiscountRupees(paiseToRupees(est.discount_paise));
    setMarkAsCredit(est.status === 'converted_to_credit');
    setBannerMessage(`Loaded ${est.estimate_number} for Owner price & discount finalization.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmSaveEstimate = async () => {
    if (draftItems.length === 0) return;
    setSaving(true);
    try {
      const selectedCust = customers.find((c) => String(c.id) === selectedCustomerId);
      const effectivePhone = customerPhoneInput.trim() || selectedCust?.phone || '';

      const payloadItems = draftItems.map((i) => ({
        productId: i.product_id,
        productName: i.product_name,
        brand: i.brand,
        specification: i.specification,
        unit: i.unit,
        quantity: i.quantity,
        unitPricePaise: i.unit_price_paise,
        isSamplePrice: i.is_sample_price === 1,
      }));

      let savedEst: Estimate;
      if (editingEstimateId) {
        const res = await api.updateEstimate(editingEstimateId, {
          customerId: selectedCust ? selectedCust.id : null,
          customerName: selectedCust ? selectedCust.name : walkInName || 'Walk-in Customer',
          customerPhone: effectivePhone,
          items: payloadItems,
          discountRupees,
        });
        savedEst = res.estimate;
      } else {
        const res = await api.createEstimate({
          customerId: selectedCust ? selectedCust.id : null,
          customerName: selectedCust ? selectedCust.name : walkInName || 'Walk-in Customer',
          customerPhone: effectivePhone,
          items: payloadItems,
          discountRupees,
          markAsCredit: markAsCredit && Boolean(selectedCust),
          dueDate: markAsCredit ? dueDate : undefined,
          reminderDays: markAsCredit ? reminderDays : undefined,
          voiceTranscript: lastTranscript,
          languageUsed: language,
        });
        savedEst = res.estimate;
      }

      setConfirmSaveOpen(false);
      setBannerMessage(
        `${editingEstimateId ? 'Updated' : 'Saved'} estimate ${savedEst.estimate_number} for ${formatINR(savedEst.grand_total_paise)}.`
      );
      voice.speak(
        `Estimate ${savedEst.estimate_number} saved. Final total is ${formatINR(savedEst.grand_total_paise)}.`
      );
      setDraftItems([]);
      setEditingEstimateId(null);
      setEditingEstimateNumber(null);
      setAmbiguousMatches([]);
      setUnknownSegments([]);
      setDiscountRupees(0);
      setDiscountPercentInput('');
      setFinalPriceInput('');
      setMarkAsCredit(false);
      setLastTranscript('');
      await loadData();
    } catch (err) {
      voice.setError(err instanceof Error ? err.message : 'Failed to save estimate');
      setConfirmSaveOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadCurrentPdf = () => {
    if (draftItems.length === 0) return;
    const selectedCust = customers.find((c) => String(c.id) === selectedCustomerId);
    generatePdfQuotation({
      estimateNumber: editingEstimateNumber || `DRAFT-${Date.now().toString().slice(-4)}`,
      dateStr: new Date().toISOString().slice(0, 10),
      customerName: selectedCust ? selectedCust.name : walkInName || 'Walk-in Customer',
      customerPhone: customerPhoneInput.trim() || selectedCust?.phone,
      items: draftItems,
      subtotalPaise,
      discountPaise,
      grandTotalPaise,
      settings,
    });
  };

  const handleSendWhatsAppDraft = () => {
    if (draftItems.length === 0) return;
    const selectedCust = customers.find((c) => String(c.id) === selectedCustomerId);
    const cName = selectedCust ? selectedCust.name : walkInName || 'Walk-in Customer';
    const phone = customerPhoneInput.trim() || selectedCust?.phone || '';
    const message = buildEstimateWhatsAppText({
      estimateNumber: editingEstimateNumber || `EST-${Date.now().toString().slice(-4)}`,
      dateStr: new Date().toISOString().slice(0, 10),
      customerName: cName,
      items: draftItems,
      subtotalPaise,
      discountPaise,
      grandTotalPaise,
      isCredit: markAsCredit,
      dueDate: markAsCredit ? dueDate : null,
      settings,
    });

    if (normalizeIndianPhone(phone).length >= 10) {
      openWhatsAppChat(phone, message);
    } else {
      setWhatsappModal({ phone, customerName: cName, message });
    }
  };

  const handleSendWhatsAppSaved = (est: Estimate) => {
    const message = buildEstimateWhatsAppText({
      estimateNumber: est.estimate_number,
      dateStr: est.created_at,
      customerName: est.customer_name_snapshot,
      items: est.items ?? [],
      subtotalPaise: est.subtotal_paise,
      discountPaise: est.discount_paise,
      grandTotalPaise: est.grand_total_paise,
      isCredit: est.status === 'converted_to_credit',
      settings,
    });
    const phone = est.customer_phone_snapshot || '';
    if (normalizeIndianPhone(phone).length >= 10) {
      openWhatsAppChat(phone, message);
    } else {
      setWhatsappModal({
        phone,
        customerName: est.customer_name_snapshot,
        message,
      });
    }
  };

  return (
    <div className="space-y-6">
      <VoiceButton
        title={t('est_voice_title')}
        subtitle={t('est_voice_subtitle')}
        isListening={voice.isListening}
        isProcessing={voice.isProcessing}
        interimText={voice.interimText}
        lastTranscript={voice.lastTranscript}
        lastReply={voice.lastReply}
        error={voice.error}
        voiceStatus={voice.voiceStatus}
        language={language}
        onToggleListening={() => void voice.toggleListening()}
        onSubmitText={(text) => void voice.processTranscript(text, true)}
        onReplaySpeech={(text) => voice.speak(text)}
        suggestions={[
          'Two bundles of Havells 1.5 mm wire, three Crompton ceiling fans, twenty LED bulbs of 9 watts',
          'Add one more fan',
          'Change wire quantity to three',
          'Remove LED bulbs',
          'Rendu bundles wire add cheyyi',
          'Teen fan add karo',
        ]}
      />

      {bannerMessage && (
        <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900">
          <span>{bannerMessage}</span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Ambiguity Clarification Cards */}
      {ambiguousMatches.length > 0 && (
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-5 space-y-4">
          <div>
            <h3 className="font-display text-base font-bold text-amber-950">
              Clarify Product Selection
            </h3>
            <p className="text-sm text-amber-900">
              Multiple products match what you said. Select the exact brand or specification so prices stay accurate:
            </p>
          </div>
          {ambiguousMatches.map((amb, idx) => (
            <div key={`${amb.rawSegment}-${idx}`} className="rounded-lg border border-amber-200 bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-slate-900">
                  For “{amb.rawSegment}” (Qty: {amb.quantity})
                </div>
                <button
                  type="button"
                  onClick={() => setAmbiguousMatches((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  Skip
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {amb.candidates?.map((cand) => (
                  <button
                    key={cand.id}
                    type="button"
                    onClick={() => handleResolveAmbiguity(idx, cand, amb.quantity)}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-left text-xs font-semibold text-slate-900 hover:border-blue-600 hover:bg-blue-50"
                  >
                    <div>
                      {cand.brand} {cand.name}
                    </div>
                    <div className="mt-0.5 font-normal text-slate-600">
                      {cand.specification} · <span className="font-mono-num font-semibold">{formatINR(cand.selling_price_paise)}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Unknown item warning */}
      {unknownSegments.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          Could not find catalogue matches for: <strong>{unknownSegments.join(', ')}</strong>. Please speak again with brand/product name or pick from the manual selector below.
        </div>
      )}

      {/* Quotation Builder Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Left 2 columns: Line Items Table & Manual Picker */}
        <section className="xl:col-span-2 space-y-4">
          {/* Manual Item Add */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs font-semibold text-slate-500 mb-2">
              {t('est_manual_add')}
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <select
                value={manualProductId}
                onChange={(e) => setManualProductId(e.target.value)}
                className="h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.brand} {p.name} ({p.specification}) — {formatINR(p.selling_price_paise)}/{p.unit}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  value={manualQty}
                  onChange={(e) => setManualQty(Math.max(1, Number(e.target.value) || 1))}
                  className="h-11 w-20 rounded-lg border border-slate-300 px-3 text-center font-mono-num text-sm font-semibold"
                  aria-label="Manual item quantity"
                />
                <button
                  type="button"
                  onClick={handleManualAdd}
                  className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" />
                  <span>{t('est_add_item')}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Live Quotation Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {editingEstimateNumber
                      ? `${editingEstimateNumber}`
                      : t('est_current_items')}
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      isOwner
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {isOwner ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                    {isOwner ? t('owner_mode') : t('worker_mode')}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isOwner ? t('est_owner_desc') : t('est_worker_desc')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!isOwner && onRequestOwnerMode && (
                  <button
                    type="button"
                    onClick={onRequestOwnerMode}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap"
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    <span>{t('est_owner_unlock')}</span>
                  </button>
                )}
                {editingEstimateId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEstimateId(null);
                      setEditingEstimateNumber(null);
                      setDraftItems([]);
                      setDiscountRupees(0);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {t('cancel')}
                  </button>
                )}
                {draftItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => voice.speak(`Grand total is ${formatINR(grandTotalPaise)}`)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Volume2 className="h-4 w-4" />
                    <span>{t('est_read_total')}</span>
                  </button>
                )}
              </div>
            </div>

            {draftItems.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-base font-medium text-slate-800">{t('est_no_items')}</p>
                <p className="mt-1 text-sm text-slate-500">{t('est_no_items_sub')}</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">{t('est_col_product')}</th>
                      <th className="px-4 py-3">{t('inv_brand')}</th>
                      <th className="px-4 py-3 text-center">{t('est_col_quantity')}</th>
                      <th className="px-4 py-3 text-right">{t('est_col_rate')}</th>
                      <th className="px-4 py-3 text-right">{t('est_col_total')}</th>
                      <th className="px-4 py-3 text-right">{t('est_col_remove')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {draftItems.map((item, idx) => (
                      <tr key={`${item.product_id}-${idx}`}>
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-900">{item.product_name}</div>
                          <div className="text-xs text-slate-500">
                            {item.specification || item.unit}
                            {item.is_sample_price === 1 && ' · Sample rate'}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-medium text-slate-800">{item.brand}</td>
                        <td className="px-4 py-3.5">
                          <div className="mx-auto flex w-fit items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateItemQty(idx, item.quantity - 1)}
                              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <input
                              type="number"
                              min={1}
                              value={item.quantity}
                              onChange={(e) => updateItemQty(idx, Number(e.target.value) || 1)}
                              className="h-9 w-14 rounded-lg border border-slate-300 text-center font-mono-num text-sm font-semibold"
                            />
                            <button
                              type="button"
                              onClick={() => updateItemQty(idx, item.quantity + 1)}
                              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                              aria-label="Increase quantity"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          {(() => {
                            const catalogProd = item.product_id
                              ? products.find((p) => p.id === item.product_id)
                              : undefined;
                            const isEdited =
                              catalogProd && catalogProd.selling_price_paise !== item.unit_price_paise;
                            return (
                              <div className="inline-flex flex-col items-end">
                                <input
                                  type="number"
                                  min={0}
                                  disabled={!isOwner}
                                  value={paiseToRupees(item.unit_price_paise)}
                                  onChange={(e) => updateItemRateRupees(idx, Number(e.target.value))}
                                  className={`h-9 w-24 rounded-lg border px-2 text-right font-mono-num text-sm font-semibold ${
                                    isOwner
                                      ? 'border-slate-300 bg-white'
                                      : 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed'
                                  }`}
                                  aria-label={`Rate for ${item.product_name}`}
                                />
                                {isEdited && catalogProd && (
                                  <button
                                    type="button"
                                    onClick={() => resetItemRateToCatalog(idx)}
                                    className="mt-0.5 text-[11px] text-blue-700 hover:underline"
                                  >
                                    Catalogue: {formatINR(catalogProd.selling_price_paise)} (Reset)
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono-num font-bold text-slate-900">
                          {formatINR(item.line_total_paise)}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => removeItem(idx)}
                            className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-700"
                            aria-label={`Remove ${item.product_name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Customer & Grand Total Checkout */}
        <aside className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                {t('est_customer_details')}
              </h3>
              <button
                type="button"
                onClick={() => setShowNewCustomerForm((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>{showNewCustomerForm ? t('cancel') : t('est_new_customer')}</span>
              </button>
            </div>

            {showNewCustomerForm ? (
              <form onSubmit={handleQuickCreateCustomer} className="space-y-3 rounded-lg bg-slate-50 p-3">
                <input
                  type="text"
                  required
                  placeholder="Customer full name"
                  value={newCustomerName}
                  onChange={(e) => setNewCustomerName(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                />
                <input
                  type="tel"
                  placeholder="Phone number"
                  value={newCustomerPhone}
                  onChange={(e) => setNewCustomerPhone(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                />
                <button
                  type="submit"
                  className="h-10 w-full rounded-lg bg-blue-700 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Save & Select Customer
                </button>
              </form>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={customerSearch}
                      onChange={(e) => {
                        setCustomerSearch(e.target.value);
                        const q = e.target.value.trim().toLowerCase();
                        if (q) {
                          const firstMatch = customers.find(
                            (c) => c.name.toLowerCase().includes(q) || c.phone.includes(q)
                          );
                          if (firstMatch) setSelectedCustomerId(String(firstMatch.id));
                        }
                      }}
                      placeholder={t('est_search_cust_placeholder')}
                      className="h-9 w-full rounded-lg border border-slate-300 bg-slate-50 pl-8 pr-2 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <VoiceDictateButton
                    language={language}
                    title="Voice search customer"
                    onTranscript={(text) => {
                      setCustomerSearch(text);
                      const q = text.trim().toLowerCase();
                      const match = customers.find(
                        (c) => c.name.toLowerCase().includes(q) || c.phone.includes(q)
                      );
                      if (match) {
                        setSelectedCustomerId(String(match.id));
                      }
                    }}
                  />
                </div>

                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
                >
                  <option value="">{t('est_walkin')}</option>
                  {filteredCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </select>

                {!selectedCustomerId && (
                  <input
                    type="text"
                    value={walkInName}
                    onChange={(e) => setWalkInName(e.target.value)}
                    placeholder={t('est_walkin')}
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                  />
                )}

                <div>
                  <label className="text-xs font-semibold text-slate-600">
                    {t('est_mobile_label')}
                  </label>
                  <input
                    type="tel"
                    value={customerPhoneInput}
                    onChange={(e) => setCustomerPhoneInput(e.target.value)}
                    placeholder="e.g. 9848012345"
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono-num text-sm"
                  />
                </div>
              </div>
            )}

            <div className="border-t border-slate-100 pt-4 space-y-3 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>{t('est_subtotal')}</span>
                <span className="font-mono-num font-semibold text-slate-900">
                  {formatINR(subtotalPaise)}
                </span>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    {t('est_owner_discount_title')}
                  </span>
                  {!isOwner && <Lock className="h-3.5 w-3.5 text-amber-700" />}
                </div>

                {isOwner ? (
                  <>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-200/70 p-1 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => handleSelectDiscountMode('flat')}
                        className={`rounded-md py-1.5 ${
                          discountMode === 'flat' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        {t('est_discount_flat')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectDiscountMode('percent')}
                        className={`rounded-md py-1.5 ${
                          discountMode === 'percent' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        {t('est_discount_percent')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectDiscountMode('final')}
                        className={`rounded-md py-1.5 ${
                          discountMode === 'final' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        {t('est_discount_final')}
                      </button>
                    </div>

                    {discountMode === 'flat' && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-600">{t('est_discount_flat')}</span>
                        <input
                          type="number"
                          min={0}
                          value={discountRupees}
                          onChange={(e) =>
                            setDiscountRupees(Math.max(0, Number(e.target.value) || 0))
                          }
                          className="h-9 w-28 rounded-lg border border-slate-300 bg-white px-2 text-right font-mono-num text-sm"
                        />
                      </div>
                    )}

                    {discountMode === 'percent' && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-600">{t('est_discount_percent')}</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.5"
                          value={discountPercentInput}
                          onChange={(e) => handlePercentDiscountChange(e.target.value)}
                          placeholder="e.g. 5"
                          className="h-9 w-28 rounded-lg border border-slate-300 bg-white px-2 text-right font-mono-num text-sm"
                        />
                      </div>
                    )}

                    {discountMode === 'final' && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-600">{t('est_discount_final')}</span>
                        <input
                          type="number"
                          min={0}
                          value={finalPriceInput}
                          onChange={(e) => handleFinalPriceChange(e.target.value)}
                          placeholder={String(subtotalRupees)}
                          className="h-9 w-28 rounded-lg border border-slate-300 bg-white px-2 text-right font-mono-num text-sm font-bold text-blue-700"
                        />
                      </div>
                    )}

                    {discountPaise > 0 && (
                      <div className="flex justify-between text-xs text-emerald-700 font-medium">
                        <span>{t('est_discount_applied')}</span>
                        <span className="font-mono-num">- {formatINR(discountPaise)}</span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-xs text-amber-900">
                    <span>{t('est_locked_worker')}</span>
                    {onRequestOwnerMode && (
                      <button
                        type="button"
                        onClick={onRequestOwnerMode}
                        className="font-semibold text-blue-700 underline"
                      >
                        {t('est_unlock_owner')}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-baseline justify-between border-t border-slate-200 pt-3">
                <span className="font-display text-base font-bold text-slate-900">
                  {t('est_final_total')}
                </span>
                <span className="font-mono-num text-2xl font-bold text-blue-700">
                  {formatINR(grandTotalPaise)}
                </span>
              </div>
            </div>

            {selectedCustomerId && !editingEstimateId && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="text-xs font-semibold text-slate-700">
                  {t('est_settlement_title')}
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setMarkAsCredit(false)}
                    className={`rounded-lg border py-2 px-2 ${
                      !markAsCredit
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {t('est_paid_cash')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMarkAsCredit(true)}
                    className={`rounded-lg border py-2 px-2 ${
                      markAsCredit
                        ? 'border-amber-600 bg-amber-50 text-amber-900'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {t('est_credit_due')}
                  </button>
                </div>

                {markAsCredit && (
                  <div className="space-y-2 pt-1">
                    <div className="text-xs text-slate-600">{t('est_remind_after')}</div>
                    <div className="flex flex-wrap gap-1">
                      {[3, 7, 15, 30].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => handleSelectReminderDays(d)}
                          className={`rounded-md px-2 py-1 text-xs font-semibold ${
                            reminderDays === d
                              ? 'bg-slate-900 text-white'
                              : 'border border-slate-300 bg-white text-slate-700'
                          }`}
                        >
                          {d}d
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                      <span>{t('est_due_remind_date')}</span>
                      <input
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className="rounded border border-slate-300 bg-white px-2 py-1"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                disabled={draftItems.length === 0}
                onClick={() => setConfirmSaveOpen(true)}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                <CheckCircle2 className="h-5 w-5" />
                <span>
                  {editingEstimateId ? t('est_update_finalize') : t('est_confirm_save')}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={draftItems.length === 0}
                  onClick={handleDownloadCurrentPdf}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  <span>{t('est_download_pdf')}</span>
                </button>

                <button
                  type="button"
                  disabled={draftItems.length === 0}
                  onClick={handleSendWhatsAppDraft}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>{t('est_send_whatsapp')}</span>
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Saved Estimates History */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h3 className="font-display text-base font-bold text-slate-900">
            {t('est_saved_history')}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Estimate #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Items</th>
                <th className="px-4 py-3 text-right">Grand Total</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {savedEstimates.map((est) => (
                <tr key={est.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono-num font-semibold text-slate-900">
                    {est.estimate_number}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{est.customer_name_snapshot}</div>
                    {est.customer_phone_snapshot && (
                      <div className="text-xs text-slate-500 font-mono-num">
                        {est.customer_phone_snapshot}
                      </div>
                    )}
                    {est.status === 'converted_to_credit' && (
                      <div className="text-xs text-amber-700">Added to Credit Ledger</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{formatDate(est.created_at)}</td>
                  <td className="px-4 py-3 font-mono-num text-slate-700">
                    {est.items?.length ?? 0} lines
                  </td>
                  <td className="px-4 py-3 text-right font-mono-num font-bold text-slate-900">
                    {formatINR(est.grand_total_paise)}
                    {est.discount_paise > 0 && (
                      <div className="text-[11px] font-normal text-emerald-700">
                        Disc: {formatINR(est.discount_paise)}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleLoadEstimateForOwnerEdit(est)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        title="Owner edit rates & discount"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Finalize</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendWhatsAppSaved(est)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        title="Send bill via WhatsApp"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>WhatsApp</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          generatePdfQuotation({
                            estimateNumber: est.estimate_number,
                            dateStr: est.created_at,
                            customerName: est.customer_name_snapshot,
                            customerPhone: est.customer_phone_snapshot,
                            items: est.items ?? [],
                            subtotalPaise: est.subtotal_paise,
                            discountPaise: est.discount_paise,
                            grandTotalPaise: est.grand_total_paise,
                            settings,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>PDF</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* WhatsApp Send Modal when Phone Needed or Preview */}
      {whatsappModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Send Bill on WhatsApp
              </h3>
              <button
                type="button"
                onClick={() => setWhatsappModal(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Enter {whatsappModal.customerName}&apos;s mobile number to open WhatsApp with the itemized bill ready to send.
            </p>
            <div>
              <label className="text-xs font-semibold text-slate-700">Customer Mobile Number *</label>
              <input
                type="tel"
                value={whatsappModal.phone}
                onChange={(e) =>
                  setWhatsappModal({ ...whatsappModal, phone: e.target.value })
                }
                placeholder="10-digit mobile e.g. 9848012345"
                className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 font-mono-num text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">Bill Message Preview</label>
              <textarea
                rows={6}
                value={whatsappModal.message}
                onChange={(e) =>
                  setWhatsappModal({ ...whatsappModal, message: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 p-2.5 text-xs font-mono"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(whatsappModal.message);
                  setBannerMessage('Bill text copied to clipboard.');
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Text</span>
              </button>
              <button
                type="button"
                disabled={normalizeIndianPhone(whatsappModal.phone).length < 10}
                onClick={() => {
                  if (openWhatsAppChat(whatsappModal.phone, whatsappModal.message)) {
                    setWhatsappModal(null);
                  }
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Open WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmSaveOpen}
        title={editingEstimateId ? 'Update & Finalize Estimate?' : 'Save Estimate?'}
        description={`Confirm saving ${draftItems.length} items with Final Total ${formatINR(grandTotalPaise)}.`}
        confirmLabel={editingEstimateId ? 'Update Estimate' : 'Save Estimate'}
        tone="primary"
        loading={saving}
        onConfirm={() => void handleConfirmSaveEstimate()}
        onCancel={() => setConfirmSaveOpen(false)}
      />
    </div>
  );
}
