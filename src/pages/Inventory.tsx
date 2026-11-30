import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search, Upload, X } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { ProductTable } from '../components/ProductTable.tsx';
import { VoiceButton } from '../components/VoiceButton.tsx';
import { VoiceDictateButton } from '../components/VoiceInputButton.tsx';
import { useVoiceAssistant } from '../hooks/useVoiceAssistant.ts';
import { useI18n } from '../i18n/LanguageContext.tsx';
import { api } from '../services/api.ts';
import type { LanguageCode, Product, VoiceInterpretResponse } from '../types/index.ts';
import { paiseToRupees } from '../utils/formatters.ts';

const CATEGORIES = [
  'All',
  'Wires and cables',
  'Fans',
  'Lights and bulbs',
  'Switches and sockets',
  'MCBs',
  'Geysers',
  'Other electrical products',
];

interface InventoryProps {
  language?: LanguageCode;
  onAddToEstimate: (product: Product) => void;
}

export function Inventory({ language = 'en-IN', onAddToEstimate }: InventoryProps) {
  const { t } = useI18n();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [brand, setBrand] = useState('All');

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState(
    'name,brand,category,specification,unit,price,stock\nWire 1.5 mm,Finolex,Wires and cables,1.5 mm FR 90m,bundle,1480,25\nLED Bulb 15W,Philips,Lights and bulbs,15W Cool Daylight,pcs,190,60'
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Form state
  const [fName, setFName] = useState('');
  const [fBrand, setFBrand] = useState('');
  const [fCategory, setFCategory] = useState('Wires and cables');
  const [fSpec, setFSpec] = useState('');
  const [fUnit, setFUnit] = useState('pcs');
  const [fPriceRupees, setFPriceRupees] = useState('');
  const [fStock, setFStock] = useState('10');
  const [fAliases, setFAliases] = useState('');

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getProducts();
      setProducts(res.products);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const brands = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.brand))).sort();
    return ['All', ...unique];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (brand !== 'All' && p.brand !== brand) return false;
      if (!q) return true;
      return `${p.name} ${p.brand} ${p.specification} ${p.category} ${p.aliases}`
        .toLowerCase()
        .includes(q);
    });
  }, [products, search, category, brand]);

  const handleVoiceProductCommand = useCallback((res: VoiceInterpretResponse) => {
    if (res.parsed.intent === 'PRODUCT_ADD' && res.parsed.productDraft) {
      const d = res.parsed.productDraft;
      setEditingProduct(null);
      setFName(d.name);
      setFBrand(d.brand);
      setFCategory(d.category);
      setFSpec(d.specification);
      setFUnit(d.unit);
      setFPriceRupees(d.sellingPriceRupees > 0 ? String(d.sellingPriceRupees) : '');
      setFStock(String(d.stockQty));
      setFAliases(d.aliases);
      setFormOpen(true);
      return;
    }
    if (res.parsed.intent === 'SEARCH_CUSTOMER' && res.parsed.customerQuery) {
      setSearch(res.parsed.customerQuery);
    }
  }, []);

  const voice = useVoiceAssistant(language, handleVoiceProductCommand);

  const openAddModal = () => {
    setEditingProduct(null);
    setFName('');
    setFBrand('');
    setFCategory('Wires and cables');
    setFSpec('');
    setFUnit('pcs');
    setFPriceRupees('');
    setFStock('10');
    setFAliases('');
    setFormOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setFName(product.name);
    setFBrand(product.brand);
    setFCategory(product.category);
    setFSpec(product.specification);
    setFUnit(product.unit);
    setFPriceRupees(String(paiseToRupees(product.selling_price_paise)));
    setFStock(String(product.stock_qty));
    setFAliases(product.aliases);
    setFormOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        name: fName.trim(),
        brand: fBrand.trim(),
        category: fCategory,
        specification: fSpec.trim(),
        unit: fUnit.trim() || 'pcs',
        sellingPriceRupees: Number(fPriceRupees) || 0,
        stock_qty: Math.max(0, Math.round(Number(fStock) || 0)),
        is_sample_price: false,
        aliases: fAliases.trim(),
      };
      if (editingProduct) {
        await api.updateProduct(editingProduct.id, payload);
        setStatusMsg(`Updated "${payload.brand} ${payload.name}".`);
      } else {
        await api.createProduct(payload);
        setStatusMsg(`Added "${payload.brand} ${payload.name}" to catalogue.`);
      }
      setFormOpen(false);
      await loadProducts();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save product');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProduct = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await api.deleteProduct(deleteTarget.id);
      setStatusMsg(`Deleted "${deleteTarget.brand} ${deleteTarget.name}".`);
      setDeleteTarget(null);
      await loadProducts();
    } finally {
      setBusy(false);
    }
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const lines = csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        setStatusMsg('CSV must contain a header row and at least one product row.');
        setBusy(false);
        return;
      }
      const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
      const items = lines.slice(1).map((line) => {
        const cols = line.split(',').map((c) => c.trim());
        const row: Record<string, string> = {};
        headers.forEach((h, i) => {
          row[h] = cols[i] ?? '';
        });
        return {
          name: row.name || '',
          brand: row.brand || 'Generic',
          category: row.category || 'Other electrical products',
          specification: row.specification || '',
          unit: row.unit || 'pcs',
          sellingPriceRupees: Number(row.price || row.sellingpricerupees || 0),
          stock_qty: Number(row.stock || row.stock_qty || 0),
          aliases: row.aliases || '',
        };
      });
      const res = await api.importProductsCsv(items);
      setStatusMsg(`Imported ${res.importedCount} products from CSV.`);
      setCsvOpen(false);
      await loadProducts();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'CSV import failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-5">
      <VoiceButton
        title={t('inv_voice_title')}
        subtitle={t('inv_voice_subtitle')}
        isListening={voice.isListening}
        isProcessing={voice.isProcessing}
        interimText={voice.interimText}
        lastTranscript={voice.lastTranscript}
        lastReply={voice.lastReply}
        error={voice.error}
        voiceStatus={voice.voiceStatus}
        language={language}
        onToggleListening={() => void voice.toggleListening()}
        onSubmitText={(text) => {
          const clean = text.trim();
          const prefixed = /^(?:add|new|create)\b/i.test(clean) ? clean : `Add new item ${clean}`;
          void voice.processTranscript(prefixed, true);
        }}
        onReplaySpeech={(text) => voice.speak(text)}
        suggestions={[
          'Add new item Havells 4 mm wire 2200 rupees per bundle stock 15',
          'Add item Philips 18W LED Tube Light 320 rupees 25 pieces',
          'New product Anchor 6A Socket 65 rupees',
        ]}
      />

      {statusMsg && (
        <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900">
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search, Filters & Actions */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-1 max-w-md items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('inv_search_placeholder')}
                className="h-11 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-4 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <VoiceDictateButton
              language={language}
              compact={false}
              title="Voice search products"
              onTranscript={(text) => setSearch(text)}
              onError={(msg) => setStatusMsg(msg)}
            />
          </div>

          <select
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800"
            aria-label="Filter by brand"
          >
            {brands.map((b) => (
              <option key={b} value={b}>
                {b === 'All' ? t('inv_all_brands') : b}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCsvOpen(true)}
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            <span>{t('inv_import_csv')}</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>{t('inv_add_product')}</span>
          </button>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              category === cat
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : (
        <ProductTable
          products={filteredProducts}
          onEdit={openEditModal}
          onDelete={(p) => setDeleteTarget(p)}
          onQuickAddToEstimate={onAddToEstimate}
        />
      )}

      {/* Add / Edit Product Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {editingProduct ? t('inv_edit_product') : t('inv_add_new_product')}
              </h3>
              <div className="flex items-center gap-2">
                {!editingProduct && (
                  <VoiceDictateButton
                    language={language}
                    label={t('inv_speak_item')}
                    title={t('inv_speak_item')}
                    onTranscript={(text) => {
                      const clean = text.trim();
                      const prefixed = /^(?:add|new|create)\b/i.test(clean)
                        ? clean
                        : `Add new item ${clean}`;
                      void voice.processTranscript(prefixed, false);
                    }}
                  />
                )}
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <form onSubmit={handleSaveProduct} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-slate-700">{t('inv_product_name')}</label>
                  <input
                    required
                    value={fName}
                    onChange={(e) => setFName(e.target.value)}
                    placeholder="e.g. Wire 1.5 mm"
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">{t('inv_brand')} *</label>
                  <input
                    required
                    value={fBrand}
                    onChange={(e) => setFBrand(e.target.value)}
                    placeholder="e.g. Havells"
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-slate-700">{t('inv_category')} *</label>
                  <select
                    value={fCategory}
                    onChange={(e) => setFCategory(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">{t('inv_spec')}</label>
                  <input
                    value={fSpec}
                    onChange={(e) => setFSpec(e.target.value)}
                    placeholder="e.g. 90m FR PVC Coil"
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700">{t('inv_unit')}</label>
                  <input
                    value={fUnit}
                    onChange={(e) => setFUnit(e.target.value)}
                    placeholder="pcs / bundle"
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">{t('inv_price_rupees')}</label>
                  <input
                    required
                    type="number"
                    min={0}
                    step="0.01"
                    value={fPriceRupees}
                    onChange={(e) => setFPriceRupees(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono-num text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">{t('inv_stock_qty')}</label>
                  <input
                    required
                    type="number"
                    min={0}
                    value={fStock}
                    onChange={(e) => setFStock(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono-num text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">{t('inv_aliases')}</label>
                <input
                  value={fAliases}
                  onChange={(e) => setFAliases(e.target.value)}
                  placeholder="wire, cable, pankha, bulb"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-10 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {busy ? t('saving') : t('inv_save_product')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {csvOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">Import Products via CSV</h3>
              <button
                type="button"
                onClick={() => setCsvOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Upload a `.csv` file or paste CSV rows with columns: <code>name,brand,category,specification,unit,price,stock</code>
            </p>
            <form onSubmit={handleImportCsv} className="mt-4 space-y-3">
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileUpload}
                className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-slate-800"
              />
              <textarea
                rows={7}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCsvOpen(false)}
                  className="h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-10 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800"
                >
                  {busy ? 'Importing...' : 'Import Products'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Product?"
        description={
          deleteTarget
            ? `Remove ${deleteTarget.brand} ${deleteTarget.name} from the inventory catalogue?`
            : ''
        }
        confirmLabel="Delete"
        tone="danger"
        loading={busy}
        onConfirm={() => void handleDeleteProduct()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
