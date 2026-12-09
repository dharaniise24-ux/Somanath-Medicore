import React, { useEffect, useState } from 'react';
import { Pill, ScanBarcode, X, ShieldAlert, CheckCircle2 } from 'lucide-react';
import type { AddMedicineInput, DosageForm, Medicine } from '../types/clinic';
import {
  DOSAGE_FORMS,
  formatDateDDMMYYYY,
  getExpiryStatus,
  validateAddMedicineInput,
} from '../utils/clinicLogic';

interface AddMedicineModalProps {
  isOpen: boolean;
  onClose: () => void;
  medicines: Medicine[];
  initialBarcode?: string;
  prefillMedicine?: Medicine | null;
  onOpenScanner: () => void;
  onSaveMedicine: (input: AddMedicineInput) => void;
}

function getDefaultExpiryISO(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 2);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const AddMedicineModal: React.FC<AddMedicineModalProps> = ({
  isOpen,
  onClose,
  medicines,
  initialBarcode = '',
  prefillMedicine = null,
  onOpenScanner,
  onSaveMedicine,
}) => {
  const [existingMedicineId, setExistingMedicineId] = useState<string>('');
  const [barcode, setBarcode] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [genericName, setGenericName] = useState<string>('');
  const [brand, setBrand] = useState<string>('');
  const [strength, setStrength] = useState<string>('');
  const [dosageForm, setDosageForm] = useState<DosageForm>('Tablet');
  const [batchNumber, setBatchNumber] = useState<string>('');
  const [expiry, setExpiry] = useState<string>(getDefaultExpiryISO());
  const [purchasePrice, setPurchasePrice] = useState<string>('25');
  const [mrp, setMrp] = useState<string>('50');
  const [sellingPrice, setSellingPrice] = useState<string>('45');
  const [stockQuantity, setStockQuantity] = useState<string>('50');
  const [reorderLevel, setReorderLevel] = useState<string>('25');
  const [supplier, setSupplier] = useState<string>('Karnataka Medico Distributors');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const applyMedicinePrefill = (med: Medicine | null, barcodeOverride?: string) => {
    if (med) {
      setExistingMedicineId(med.id);
      setBarcode(barcodeOverride || med.barcode || '');
      setName(med.name);
      setGenericName(med.genericName);
      setBrand(med.brand);
      setStrength(med.strength);
      setDosageForm(med.dosageForm);
      setBatchNumber('');
      setExpiry(getDefaultExpiryISO());
      setPurchasePrice(String(med.purchasePrice));
      setMrp(String(med.mrp));
      setSellingPrice(String(med.sellingPrice));
      setStockQuantity('50');
      setReorderLevel(String(med.reorderLevel));
      setSupplier(med.supplier || 'Karnataka Medico Distributors');
    } else {
      setExistingMedicineId('');
      setBarcode(barcodeOverride || '');
      setName('');
      setGenericName('');
      setBrand('');
      setStrength('');
      setDosageForm('Tablet');
      setBatchNumber('');
      setExpiry(getDefaultExpiryISO());
      setPurchasePrice('25');
      setMrp('50');
      setSellingPrice('45');
      setStockQuantity('50');
      setReorderLevel('25');
      setSupplier('Karnataka Medico Distributors');
    }
    setErrors({});
  };

  useEffect(() => {
    if (isOpen) {
      applyMedicinePrefill(prefillMedicine ?? null, initialBarcode);
    }
  }, [isOpen, prefillMedicine, initialBarcode]);

  if (!isOpen) return null;

  const handleSelectExisting = (medId: string) => {
    if (!medId) {
      applyMedicinePrefill(null, barcode);
      return;
    }
    const found = medicines.find((m) => m.id === medId) || null;
    applyMedicinePrefill(found);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: AddMedicineInput = {
      existingMedicineId: existingMedicineId || undefined,
      barcode: barcode.trim(),
      name: name.trim(),
      genericName: genericName.trim(),
      brand: brand.trim(),
      strength: strength.trim(),
      dosageForm,
      batchNumber: batchNumber.trim(),
      expiry: expiry.trim(),
      purchasePrice: Number(purchasePrice),
      mrp: Number(mrp),
      sellingPrice: Number(sellingPrice),
      stockQuantity: Number(stockQuantity),
      reorderLevel: Number(reorderLevel),
      supplier: supplier.trim(),
    };

    const validation = validateAddMedicineInput(payload);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    onSaveMedicine(payload);
    applyMedicinePrefill(null, '');
    onClose();
  };

  const expiryStatus = expiry ? getExpiryStatus(expiry) : 'valid';

  return (
    <div
      className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-medicine-modal-title"
    >
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 bg-teal-800 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-white/10 rounded-lg">
              <Pill className="w-5 h-5 text-teal-200" />
            </div>
            <div>
              <h3 id="add-medicine-modal-title" className="text-base font-bold leading-tight">
                {existingMedicineId
                  ? 'Add Stock Batch to Existing Medicine'
                  : 'Add New Medicine & Opening Stock'}
              </h3>
              <p className="text-xs text-teal-200">
                Updates pharmacy catalogue, stock count, low-stock & expiry alerts immediately
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenScanner}
              className="px-3 py-1.5 bg-teal-700 hover:bg-teal-600 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 border border-teal-600"
            >
              <ScanBarcode className="w-4 h-4" /> Scan Barcode
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close add medicine modal"
              className="p-1.5 rounded-lg text-teal-100 hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto">
          {/* Quick Existing Medicine Picker */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1">
              <label
                htmlFor="existing-med-select"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Restock Existing Medicine (or leave blank to register a new medicine)
              </label>
              <select
                id="existing-med-select"
                value={existingMedicineId}
                onChange={(e) => handleSelectExisting(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="">+ Register New Medicine</option>
                {medicines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.dosageForm}) — Current Stock: {m.stock}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {existingMedicineId && (
            <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl flex items-center gap-2 text-xs text-teal-900">
              <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
              <span>
                Existing product matched! Enter the new <strong>Batch Number</strong>,{' '}
                <strong>Expiry Date</strong>, and <strong>Stock Quantity</strong> to append stock.
              </span>
            </div>
          )}

          {/* Product Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="med-barcode" className="block text-xs font-semibold text-slate-700 mb-1">
                Product Barcode / EAN
              </label>
              <input
                id="med-barcode"
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="e.g. 8901234560011 (auto-generated if blank)"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="med-form" className="block text-xs font-semibold text-slate-700 mb-1">
                Dosage Form *
              </label>
              <select
                id="med-form"
                value={dosageForm}
                onChange={(e) => setDosageForm(e.target.value as DosageForm)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {DOSAGE_FORMS.map((form) => (
                  <option key={form} value={form}>
                    {form}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="med-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Medicine Name &amp; Strength *
              </label>
              <input
                id="med-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Azithromycin 500mg"
                className={`w-full px-3 py-2 rounded-lg border text-sm ${
                  errors.name ? 'border-red-500 bg-red-50/40' : 'border-slate-300'
                }`}
              />
              {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="med-generic" className="block text-xs font-semibold text-slate-700 mb-1">
                Generic / Composition
              </label>
              <input
                id="med-generic"
                type="text"
                value={genericName}
                onChange={(e) => setGenericName(e.target.value)}
                placeholder="e.g. Azithromycin"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label htmlFor="med-brand" className="block text-xs font-semibold text-slate-700 mb-1">
                Brand / Manufacturer
              </label>
              <input
                id="med-brand"
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Azithral / Cipla"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label htmlFor="med-strength" className="block text-xs font-semibold text-slate-700 mb-1">
                Strength / Pack Size
              </label>
              <input
                id="med-strength"
                type="text"
                value={strength}
                onChange={(e) => setStrength(e.target.value)}
                placeholder="e.g. 500mg / 100ml / 15g"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          {/* Batch, Expiry & Stock Section */}
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Batch, Expiry &amp; Pricing (INR ₹)
              </h4>
              <span className="text-[11px] text-amber-700 flex items-center gap-1 font-medium">
                <ShieldAlert className="w-3.5 h-3.5" /> Verify batch &amp; expiry on pack
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="med-batch" className="block text-xs font-semibold text-slate-700 mb-1">
                  Batch Number *
                </label>
                <input
                  id="med-batch"
                  type="text"
                  value={batchNumber}
                  onChange={(e) => setBatchNumber(e.target.value)}
                  placeholder="e.g. AZT2605"
                  className={`w-full px-3 py-2 rounded-lg border text-sm font-mono uppercase ${
                    errors.batchNumber ? 'border-red-500 bg-red-50/40' : 'border-slate-300'
                  }`}
                />
                {errors.batchNumber && (
                  <p className="text-xs text-red-600 mt-1">{errors.batchNumber}</p>
                )}
              </div>

              <div>
                <label htmlFor="med-expiry" className="block text-xs font-semibold text-slate-700 mb-1">
                  Expiry Date *
                </label>
                <input
                  id="med-expiry"
                  type="date"
                  value={expiry}
                  onChange={(e) => setExpiry(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border text-sm tabular-nums ${
                    errors.expiry ? 'border-red-500 bg-red-50/40' : 'border-slate-300'
                  }`}
                />
                {errors.expiry ? (
                  <p className="text-xs text-red-600 mt-1">{errors.expiry}</p>
                ) : expiry ? (
                  <p
                    className={`text-[11px] mt-1 font-medium ${
                      expiryStatus === 'expired'
                        ? 'text-red-700'
                        : expiryStatus === 'near-expiry'
                        ? 'text-amber-700'
                        : 'text-slate-500'
                    }`}
                  >
                    Display: {formatDateDDMMYYYY(expiry)}
                    {expiryStatus === 'expired'
                      ? ' — Already expired!'
                      : expiryStatus === 'near-expiry'
                      ? ' — Expiring within 6 months'
                      : ''}
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="med-qty" className="block text-xs font-semibold text-slate-700 mb-1">
                  Stock Quantity *
                </label>
                <input
                  id="med-qty"
                  type="number"
                  min={1}
                  value={stockQuantity}
                  onChange={(e) => setStockQuantity(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border text-sm tabular-nums ${
                    errors.stockQuantity ? 'border-red-500 bg-red-50/40' : 'border-slate-300'
                  }`}
                />
                {errors.stockQuantity && (
                  <p className="text-xs text-red-600 mt-1">{errors.stockQuantity}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="med-purchase-price"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Purchase Price (₹) *
                </label>
                <input
                  id="med-purchase-price"
                  type="number"
                  step="0.01"
                  min={0}
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border text-sm tabular-nums ${
                    errors.purchasePrice ? 'border-red-500 bg-red-50/40' : 'border-slate-300'
                  }`}
                />
                {errors.purchasePrice && (
                  <p className="text-xs text-red-600 mt-1">{errors.purchasePrice}</p>
                )}
              </div>

              <div>
                <label htmlFor="med-mrp" className="block text-xs font-semibold text-slate-700 mb-1">
                  MRP (₹) *
                </label>
                <input
                  id="med-mrp"
                  type="number"
                  step="0.01"
                  min={0.01}
                  value={mrp}
                  onChange={(e) => setMrp(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border text-sm tabular-nums ${
                    errors.mrp ? 'border-red-500 bg-red-50/40' : 'border-slate-300'
                  }`}
                />
                {errors.mrp && <p className="text-xs text-red-600 mt-1">{errors.mrp}</p>}
              </div>

              <div>
                <label
                  htmlFor="med-selling-price"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Selling Price (₹) *
                </label>
                <input
                  id="med-selling-price"
                  type="number"
                  step="0.01"
                  min={0.01}
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border text-sm tabular-nums ${
                    errors.sellingPrice ? 'border-red-500 bg-red-50/40' : 'border-slate-300'
                  }`}
                />
                {errors.sellingPrice && (
                  <p className="text-xs text-red-600 mt-1">{errors.sellingPrice}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="med-reorder"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Reorder Level *
                </label>
                <input
                  id="med-reorder"
                  type="number"
                  min={0}
                  value={reorderLevel}
                  onChange={(e) => setReorderLevel(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border text-sm tabular-nums ${
                    errors.reorderLevel ? 'border-red-500 bg-red-50/40' : 'border-slate-300'
                  }`}
                />
                {errors.reorderLevel && (
                  <p className="text-xs text-red-600 mt-1">{errors.reorderLevel}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="med-supplier"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Supplier / Distributor
                </label>
                <input
                  id="med-supplier"
                  type="text"
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  placeholder="e.g. Karnataka Medico Distributors, Bengaluru"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-6 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-sm font-semibold shadow"
            >
              {existingMedicineId ? 'Save Stock Batch' : 'Save Medicine Stock'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
