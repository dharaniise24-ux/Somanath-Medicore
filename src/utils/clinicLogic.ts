import type {
  AddMedicineInput,
  ClinicAiContext,
  ConsultationDraft,
  ConsultVitals,
  DosageForm,
  FoodTiming,
  Medicine,
  MedicineBatch,
  Patient,
  TimingSchedule,
} from '../types/clinic.ts';

export const CLINIC_INFO = {
  name: 'Somanath Clinic',
  systemName: 'Somanath Medicore',
  address: 'Kannamangala Main Road, Near Shiva Temple, Kannamangala, Bengaluru, Karnataka – 560115, India',
  shortAddress: 'Kannamangala Main Road, Near Shiva Temple, Bengaluru 560115',
  phone: '089043 84008',
  currency: '₹',
  timeZone: 'Asia/Kolkata',
} as const;

export const DOSAGE_FORMS: DosageForm[] = [
  'Tablet',
  'Capsule',
  'Syrup',
  'Liquid',
  'Drops',
  'Ointment/Cream',
  'Inhaler',
  'Injection',
];

export const TIMING_SCHEDULES: TimingSchedule[] = [
  'Morning',
  'Afternoon',
  'Night',
  'Morning – Afternoon (M-A)',
  'Afternoon – Night (A-N)',
  'Night – Morning (N-M)',
  'Morning – Afternoon – Night (M-A-N)',
  'As Needed / SOS',
];

export const FOOD_TIMINGS: FoodTiming[] = [
  'Before Food',
  'After Food',
  'With Food',
  'Any Time',
];

export function getDefaultDosageForForm(form: DosageForm): string {
  switch (form) {
    case 'Tablet':
      return '1 tablet';
    case 'Capsule':
      return '1 capsule';
    case 'Syrup':
      return '5 mL';
    case 'Liquid':
      return '10 mL';
    case 'Drops':
      return '2 drops';
    case 'Ointment/Cream':
      return 'Apply thin layer';
    case 'Inhaler':
      return '2 puffs';
    case 'Injection':
      return '1 ampoule (IM/IV)';
  }
}

export function getTimingDosesPerDay(schedule: TimingSchedule): number {
  switch (schedule) {
    case 'Morning':
    case 'Afternoon':
    case 'Night':
    case 'As Needed / SOS':
      return 1;
    case 'Morning – Afternoon (M-A)':
    case 'Afternoon – Night (A-N)':
    case 'Night – Morning (N-M)':
      return 2;
    case 'Morning – Afternoon – Night (M-A-N)':
      return 3;
  }
}

export function estimatePrescriptionQuantity(
  timingSchedule: TimingSchedule,
  durationText: string,
  dosageForm: DosageForm
): number {
  // Bottles, tubes, inhalers, drops are usually dispensed by unit pack (1 pack)
  if (
    dosageForm === 'Syrup' ||
    dosageForm === 'Liquid' ||
    dosageForm === 'Drops' ||
    dosageForm === 'Ointment/Cream' ||
    dosageForm === 'Inhaler'
  ) {
    return 1;
  }

  const match = durationText.match(/(\d+)/);
  const days = match ? Math.max(1, parseInt(match[1], 10)) : 5;
  const dosesPerDay = getTimingDosesPerDay(timingSchedule);
  return Math.max(1, days * dosesPerDay);
}

/**
 * Formats YYYY-MM-DD or Date into DD-MM-YYYY (Asia/Kolkata safe).
 */
export function formatDateDDMMYYYY(dateInput: string | Date): string {
  if (!dateInput) return '';
  if (typeof dateInput === 'string') {
    const trimmed = dateInput.trim();
    // Already DD-MM-YYYY
    if (/^\d{2}-\d{2}-\d{4}$/.test(trimmed)) {
      return trimmed;
    }
    // ISO date YYYY-MM-DD (optionally with time)
    const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      return `${isoMatch[3]}-${isoMatch[2]}-${isoMatch[1]}`;
    }
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return formatDateObjKolkata(parsed);
    }
    return trimmed;
  }
  return formatDateObjKolkata(dateInput);
}

function formatDateObjKolkata(date: Date): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).formatToParts(date);
    const day = parts.find((p) => p.type === 'day')?.value ?? '01';
    const month = parts.find((p) => p.type === 'month')?.value ?? '01';
    const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
    return `${day}-${month}-${year}`;
  } catch {
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yyyy = date.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
  }
}

export function getTodayISO(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const month = parts.find((p) => p.type === 'month')?.value ?? '01';
    const day = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${year}-${month}-${day}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function getCurrentTimeIST(): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date());
  } catch {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
}

export type ExpiryStatus = 'expired' | 'near-expiry' | 'valid';

/**
 * Checks whether an expiry date (YYYY-MM-DD) is expired, expiring within 6 months, or valid.
 */
export function getExpiryStatus(expiryDateStr: string, referenceDate: Date = new Date()): ExpiryStatus {
  const match = expiryDateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  let expDate: Date;
  if (match) {
    expDate = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 59, 999);
  } else {
    expDate = new Date(expiryDateStr);
  }
  if (Number.isNaN(expDate.getTime())) return 'valid';

  const startOfToday = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    0,
    0,
    0,
    0
  );

  if (expDate < startOfToday) {
    return 'expired';
  }

  const sixMonthsOut = new Date(
    startOfToday.getFullYear(),
    startOfToday.getMonth() + 6,
    startOfToday.getDate(),
    23,
    59,
    59,
    999
  );

  if (expDate <= sixMonthsOut) {
    return 'near-expiry';
  }
  return 'valid';
}

export function isLowStock(medicine: Medicine): boolean {
  return medicine.stock <= medicine.reorderLevel;
}

export function hasExpiringBatchWithinSixMonths(
  medicine: Medicine,
  referenceDate: Date = new Date()
): boolean {
  return medicine.batches.some((b) => {
    const status = getExpiryStatus(b.expiry, referenceDate);
    return status === 'near-expiry' || status === 'expired';
  });
}

export function getSortedBatchesByExpiry(batches: MedicineBatch[]): MedicineBatch[] {
  return [...batches].sort((a, b) => a.expiry.localeCompare(b.expiry));
}

export interface BarcodeLookupResult {
  medicine: Medicine;
  batch?: MedicineBatch;
  matchedBy: 'barcode' | 'batch' | 'name';
}

export function findMedicineByCode(
  medicines: Medicine[],
  rawCode: string
): BarcodeLookupResult | null {
  const code = rawCode.trim().toUpperCase();
  if (!code) return null;

  for (const med of medicines) {
    if (med.barcode && med.barcode.trim().toUpperCase() === code) {
      const earliestBatch = getSortedBatchesByExpiry(med.batches)[0];
      return { medicine: med, batch: earliestBatch, matchedBy: 'barcode' };
    }
  }

  for (const med of medicines) {
    const batch = med.batches.find((b) => b.batchNumber.trim().toUpperCase() === code);
    if (batch) {
      return { medicine: med, batch, matchedBy: 'batch' };
    }
  }

  // Fallback partial match on barcode or medicine name
  for (const med of medicines) {
    if (med.name.toUpperCase() === code) {
      const earliestBatch = getSortedBatchesByExpiry(med.batches)[0];
      return { medicine: med, batch: earliestBatch, matchedBy: 'name' };
    }
  }

  return null;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateAddMedicineInput(input: AddMedicineInput): ValidationResult {
  const errors: Record<string, string> = {};

  if (!input.name.trim()) {
    errors.name = 'Medicine name is required.';
  }
  if (!input.batchNumber.trim()) {
    errors.batchNumber = 'Batch number is required.';
  }
  if (!input.expiry || !/^\d{4}-\d{2}-\d{2}$/.test(input.expiry.trim())) {
    errors.expiry = 'Valid expiry date is required.';
  }
  if (!Number.isFinite(input.stockQuantity) || input.stockQuantity <= 0) {
    errors.stockQuantity = 'Stock quantity must be greater than 0.';
  }
  if (!Number.isFinite(input.purchasePrice) || input.purchasePrice < 0) {
    errors.purchasePrice = 'Purchase price cannot be negative.';
  }
  if (!Number.isFinite(input.mrp) || input.mrp <= 0) {
    errors.mrp = 'MRP must be greater than ₹0.';
  }
  if (!Number.isFinite(input.sellingPrice) || input.sellingPrice <= 0) {
    errors.sellingPrice = 'Selling price must be greater than ₹0.';
  } else if (Number.isFinite(input.mrp) && input.mrp > 0 && input.sellingPrice > input.mrp) {
    errors.sellingPrice = 'Selling price cannot exceed MRP.';
  }
  if (!Number.isFinite(input.reorderLevel) || input.reorderLevel < 0) {
    errors.reorderLevel = 'Reorder level must be 0 or greater.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface UpsertMedicineResult {
  medicines: Medicine[];
  medicine: Medicine;
  isUpdate: boolean;
  batchMerged: boolean;
}

export function upsertMedicineStock(
  medicines: Medicine[],
  input: AddMedicineInput
): UpsertMedicineResult {
  const cleanName = input.name.trim();
  const cleanBarcode = input.barcode.trim();
  const cleanBatchNumber = input.batchNumber.trim().toUpperCase();
  const cleanStrength = input.strength.trim();
  const cleanGeneric = input.genericName.trim() || cleanName.split(' ')[0] || 'Generic';
  const cleanBrand = input.brand.trim() || 'Standard';
  const cleanSupplier = input.supplier.trim() || 'Local Distributor';

  const existingIndex = medicines.findIndex((m) => {
    if (input.existingMedicineId && m.id === input.existingMedicineId) return true;
    if (cleanBarcode && m.barcode && m.barcode.trim().toUpperCase() === cleanBarcode.toUpperCase()) {
      return true;
    }
    return (
      m.name.trim().toLowerCase() === cleanName.toLowerCase() &&
      m.dosageForm === input.dosageForm
    );
  });

  if (existingIndex >= 0) {
    const existing = medicines[existingIndex];
    const existingBatchIdx = existing.batches.findIndex(
      (b) => b.batchNumber.trim().toUpperCase() === cleanBatchNumber && b.expiry === input.expiry
    );

    let updatedBatches: MedicineBatch[];
    let batchMerged = false;

    if (existingBatchIdx >= 0) {
      batchMerged = true;
      updatedBatches = existing.batches.map((b, idx) =>
        idx === existingBatchIdx
          ? {
              ...b,
              qty: b.qty + input.stockQuantity,
              purchasePrice: input.purchasePrice,
              mrp: input.mrp,
              sellingPrice: input.sellingPrice,
              supplier: cleanSupplier,
            }
          : b
      );
    } else {
      const newBatch: MedicineBatch = {
        batchId: `B-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        batchNumber: cleanBatchNumber,
        expiry: input.expiry,
        qty: input.stockQuantity,
        purchasePrice: input.purchasePrice,
        mrp: input.mrp,
        sellingPrice: input.sellingPrice,
        supplier: cleanSupplier,
      };
      updatedBatches = getSortedBatchesByExpiry([...existing.batches, newBatch]);
    }

    const totalStock = updatedBatches.reduce((sum, b) => sum + b.qty, 0);
    const updatedMedicine: Medicine = {
      ...existing,
      barcode: cleanBarcode || existing.barcode,
      name: cleanName,
      genericName: cleanGeneric,
      brand: cleanBrand,
      strength: cleanStrength || existing.strength,
      dosageForm: input.dosageForm,
      purchasePrice: input.purchasePrice,
      mrp: input.mrp,
      sellingPrice: input.sellingPrice,
      reorderLevel: input.reorderLevel,
      supplier: cleanSupplier,
      stock: totalStock,
      batches: updatedBatches,
    };

    const nextMedicines = medicines.map((m, idx) =>
      idx === existingIndex ? updatedMedicine : m
    );

    return {
      medicines: nextMedicines,
      medicine: updatedMedicine,
      isUpdate: true,
      batchMerged,
    };
  }

  // Generate unique M-ID
  const maxNum = medicines.reduce((max, m) => {
    const match = m.id.match(/^M-(\d+)$/);
    return match ? Math.max(max, parseInt(match[1], 10)) : max;
  }, 0);

  const newBatch: MedicineBatch = {
    batchId: `B-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    batchNumber: cleanBatchNumber,
    expiry: input.expiry,
    qty: input.stockQuantity,
    purchasePrice: input.purchasePrice,
    mrp: input.mrp,
    sellingPrice: input.sellingPrice,
    supplier: cleanSupplier,
  };

  const newMedicine: Medicine = {
    id: `M-${maxNum + 1}`,
    barcode: cleanBarcode || `89012345${String(10000 + maxNum + 1)}`,
    name: cleanName,
    genericName: cleanGeneric,
    brand: cleanBrand,
    strength: cleanStrength || 'Standard',
    dosageForm: input.dosageForm,
    purchasePrice: input.purchasePrice,
    mrp: input.mrp,
    sellingPrice: input.sellingPrice,
    stock: input.stockQuantity,
    reorderLevel: input.reorderLevel,
    supplier: cleanSupplier,
    batches: [newBatch],
  };

  return {
    medicines: [newMedicine, ...medicines],
    medicine: newMedicine,
    isUpdate: false,
    batchMerged: false,
  };
}

/**
 * Deducts dispensed quantity across batches using FEFO (First Expired, First Out).
 */
export function deductMedicineStockFEFO(
  medicines: Medicine[],
  medicineName: string,
  qtyToDeduct: number
): { medicines: Medicine[]; usedBatch: string; usedExpiry: string; rate: number } {
  const idx = medicines.findIndex(
    (m) =>
      m.name.toLowerCase() === medicineName.toLowerCase() ||
      m.name.toLowerCase().includes(medicineName.toLowerCase().split(' ')[0])
  );

  if (idx < 0) {
    return {
      medicines,
      usedBatch: 'MANUAL',
      usedExpiry: 'Verify Pack',
      rate: 0,
    };
  }

  const target = medicines[idx];
  const sortedBatches = getSortedBatchesByExpiry(target.batches);
  let remaining = Math.max(0, qtyToDeduct);
  let primaryBatch = sortedBatches[0]?.batchNumber || 'BAT001';
  let primaryExpiry = sortedBatches[0]?.expiry || '2028-12-31';
  let primaryPicked = false;

  const nextBatches = sortedBatches.map((batch) => {
    if (remaining <= 0 || batch.qty <= 0) return batch;
    if (!primaryPicked) {
      primaryBatch = batch.batchNumber;
      primaryExpiry = batch.expiry;
      primaryPicked = true;
    }
    const deduct = Math.min(batch.qty, remaining);
    remaining -= deduct;
    return { ...batch, qty: batch.qty - deduct };
  });

  const nextStock = nextBatches.reduce((sum, b) => sum + b.qty, 0);
  const updatedMed: Medicine = {
    ...target,
    stock: nextStock,
    batches: nextBatches,
  };

  return {
    medicines: medicines.map((m, i) => (i === idx ? updatedMed : m)),
    usedBatch: primaryBatch,
    usedExpiry: primaryExpiry,
    rate: target.sellingPrice,
  };
}

/**
 * Built-in Somanath Medicore Assistant fallback when Gemini API key is not configured
 * or when network/API call is unavailable.
 */
export function generateFallbackAssistantReply(
  query: string,
  context?: Partial<ClinicAiContext>
): string {
  const q = (query || '').trim().toLowerCase();
  const lowStock = context?.lowStockMedicines ?? [];
  const expiring = context?.expiringBatches ?? [];
  const pendingRx = context?.pendingPrescriptions ?? [];

  if (!q) {
    return `Welcome to ${CLINIC_INFO.systemName} (${CLINIC_INFO.name}, Kannamangala, Bengaluru). Ask me about low stock alerts, near-expiry batches, prescription drafting, barcode stock entry, or clinic workflows.`;
  }

  // Stock / Low stock / Reorder / Inventory queries
  if (
    q.includes('low stock') ||
    q.includes('reorder') ||
    q.includes('inventory') ||
    q.includes('stock') ||
    q.includes('expir') ||
    q.includes('batch')
  ) {
    const lines: string[] = [];
    lines.push(
      `Pharmacy Stock Snapshot (${context?.totalMedicinesCount ?? 0} medicines in catalogue):`
    );

    if (lowStock.length > 0) {
      lines.push(
        `\nLow-Stock Reorder Alerts (${lowStock.length}):\n` +
          lowStock
            .map(
              (m) =>
                `• ${m.name}: ${m.stock} units left (Reorder level: ${m.reorderLevel}, Supplier: ${m.supplier})`
            )
            .join('\n')
      );
    } else {
      lines.push('\nLow-Stock Alerts: All medicines are currently above their reorder levels.');
    }

    if (expiring.length > 0) {
      lines.push(
        `\nExpiring Within 6 Months / Expired (${expiring.length} batches):\n` +
          expiring
            .map(
              (b) =>
                `• ${b.medicineName} — Batch #${b.batchNumber} (${b.qty} units) — Exp: ${formatDateDDMMYYYY(
                  b.expiry
                )} [${b.status === 'expired' ? 'EXPIRED' : '<6 Months'}]`
            )
            .join('\n')
      );
    } else {
      lines.push('\nExpiry Check: No batches are expiring within the next 6 months.');
    }

    lines.push(
      '\nTip: Use Pharmacy Inventory → "+ Add Medicine" or "Scan Barcode" to record new batches. Always verify physical batch expiry on the strip/bottle before saving.'
    );
    return lines.join('\n');
  }

  // Prescription / Draft / Dosage / Timing queries
  if (
    q.includes('prescri') ||
    q.includes('draft') ||
    q.includes('rx') ||
    q.includes('fever') ||
    q.includes('cough') ||
    q.includes('dosage') ||
    q.includes('syrup') ||
    q.includes('timing')
  ) {
    const pendingNote =
      pendingRx.length > 0
        ? `\n\nCurrently Pending Prescriptions (${pendingRx.length}):\n` +
          pendingRx
            .map((p) => `• ${p.id} — ${p.patientName} (${p.itemCount} items, by ${p.doctor})`)
            .join('\n')
        : '';

    return (
      `Prescription Drafting Guide (${CLINIC_INFO.systemName}):\n` +
      `• Supported Dosage Forms: Tablet, Capsule, Syrup (mL), Liquid (mL), Drops, Ointment/Cream, Inhaler, Injection.\n` +
      `• Supported Timing Schedules: Morning, Afternoon, Night, M-A, A-N, N-M, M-A-N, and As Needed / SOS.\n` +
      `• Food Timing: Before Food, After Food, With Food, or Any Time.\n\n` +
      `Sample Supportive Care Note (for physician review & clinical discretion):\n` +
      `"Patient advised adequate oral hydration, light diet, and rest. Monitor temperature every 6 hours. Take prescribed antipyretic/symptomatic medications as scheduled and review in 3 days or earlier if symptoms worsen."` +
      pendingNote
    );
  }

  // Pharmacy / Dispensing / Barcode queries
  if (q.includes('barcode') || q.includes('scan') || q.includes('dispens') || q.includes('invoice')) {
    return (
      `Pharmacy Barcode & Dispensing Workflow:\n` +
      `1. Open Pharmacy Inventory and click "Scan Barcode" (or "+ Add Medicine") to scan with the device camera or enter a barcode/batch code manually.\n` +
      `2. Existing products auto-fill automatically; verify the printed batch number and expiry date (DD-MM-YYYY) before saving stock.\n` +
      `3. Open Dispensing & Invoices to review ${pendingRx.length} pending prescription(s), apply FEFO batch deduction, and generate a GST invoice in INR (₹).`
    );
  }

  // Clinic details / appointments / queue / workflow
  if (
    q.includes('clinic') ||
    q.includes('address') ||
    q.includes('contact') ||
    q.includes('phone') ||
    q.includes('queue') ||
    q.includes('workflow') ||
    q.includes('appointment')
  ) {
    return (
      `${CLINIC_INFO.name} (${CLINIC_INFO.systemName})\n` +
      `Address: ${CLINIC_INFO.address}\n` +
      `Contact: ${CLINIC_INFO.phone} | Time Zone: IST (Asia/Kolkata) | Currency: INR (₹)\n\n` +
      `Current Clinic Activity:\n` +
      `• Registered Patients: ${context?.patientCount ?? 0}\n` +
      `• Today's Queue: ${context?.queueCount ?? 0}\n` +
      `• Pending Prescriptions: ${context?.pendingPrescriptionsCount ?? pendingRx.length}\n` +
      `• Low-Stock Items: ${lowStock.length} | Near-Expiry Batches: ${expiring.length}\n\n` +
      `Workflow: Reception registers patients & issues tokens → Doctor records vitals & sends e-Prescription → Pharmacist verifies batches, dispenses FEFO stock & prints invoice.`
    );
  }

  // General helpful response
  return (
    `Somanath Medicore Built-in Assistant (${context?.role ? `${context.role} view` : 'Clinic Desk'}):\n` +
    `I received your request: "${query.trim()}".\n\n` +
    `Live Clinic Summary:\n` +
    `• Patients: ${context?.patientCount ?? 0} | Queue: ${context?.queueCount ?? 0} | Pending Rx: ${
      context?.pendingPrescriptionsCount ?? pendingRx.length
    }\n` +
    `• Medicines: ${context?.totalMedicinesCount ?? 0} (${lowStock.length} low stock, ${
      expiring.length
    } batches expiring <6 months)\n\n` +
    `You can ask me to:\n` +
    `• "Summarize low stock and expiring batches"\n` +
    `• "Help draft a prescription advice note"\n` +
    `• "Explain the barcode stock-in and FEFO dispensing workflow"\n` +
    `• "Show Somanath Clinic contact and queue summary"`
  );
}

// ---------------------------------------------------------------------------
// Consultation drafts (receptionist -> doctor hand-off)
// ---------------------------------------------------------------------------

/** Blank vitals for a brand-new draft: the doctor fills them in. */
export const EMPTY_CONSULT_VITALS: ConsultVitals = {
  bp: '',
  temp: '',
  grbs: '',
  weight: '',
  bmi: '',
};

/** Next free draft id (DR-501, DR-502, ...), based on the highest id already used. */
export function nextDraftId(drafts: ConsultationDraft[]): string {
  let max = 500;
  for (const d of drafts) {
    const n = Number(d.id.replace(/^DR-/, ''));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `DR-${max + 1}`;
}

/**
 * Creates the draft the receptionist saves when registering a patient.
 * It carries no clinical content yet; the doctor completes it.
 */
export function createReceptionDraft(args: {
  id: string;
  patient: Patient;
  createdBy: string;
  now: string; // DD-MM-YYYY HH:MM
}): ConsultationDraft {
  return {
    id: args.id,
    patientId: args.patient.id,
    createdBy: args.createdBy,
    createdAt: args.now,
    updatedAt: args.now,
    status: 'Draft',
    vitals: { ...EMPTY_CONSULT_VITALS },
    symptoms: [],
    notes: '',
    items: [],
  };
}

/**
 * The open (not yet finalised) draft for a patient, or undefined.
 * Drafts are stored newest first, so the most recent one wins.
 */
export function findActiveDraft(
  drafts: ConsultationDraft[],
  patientId: string
): ConsultationDraft | undefined {
  return drafts.find((d) => d.patientId === patientId && d.status === 'Draft');
}
