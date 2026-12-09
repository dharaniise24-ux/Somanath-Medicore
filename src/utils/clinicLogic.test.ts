import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DOSAGE_FORMS,
  TIMING_SCHEDULES,
  FOOD_TIMINGS,
  formatDateDDMMYYYY,
  getExpiryStatus,
  isLowStock,
  findMedicineByCode,
  validateAddMedicineInput,
  upsertMedicineStock,
  deductMedicineStockFEFO,
  estimatePrescriptionQuantity,
  getDefaultDosageForForm,
  generateFallbackAssistantReply,
  createReceptionDraft,
  findActiveDraft,
  nextDraftId,
  EMPTY_CONSULT_VITALS,
} from './clinicLogic.ts';
import type { AddMedicineInput, ConsultationDraft, Medicine, Patient } from '../types/clinic.ts';

const sampleMedicines: Medicine[] = [
  {
    id: 'M-1',
    barcode: '8901234560011',
    name: 'Paracetamol 650mg',
    genericName: 'Paracetamol',
    brand: 'Calpol',
    strength: '650mg',
    dosageForm: 'Tablet',
    purchasePrice: 20,
    mrp: 35,
    sellingPrice: 30,
    stock: 250,
    reorderLevel: 50,
    supplier: 'Karnataka Medico Distributors',
    batches: [
      { batchId: 'B-1', batchNumber: 'PCM2401', expiry: '2027-03-15', qty: 100 },
      { batchId: 'B-2', batchNumber: 'PCM2402', expiry: '2028-11-10', qty: 150 },
    ],
  },
  {
    id: 'M-2',
    barcode: '8901234560042',
    name: 'Ascoril Cough Syrup 100ml',
    genericName: 'Dextromethorphan',
    brand: 'Ascoril',
    strength: '100ml',
    dosageForm: 'Syrup',
    purchasePrice: 65,
    mrp: 95,
    sellingPrice: 88,
    stock: 12,
    reorderLevel: 20,
    supplier: 'Bengaluru Pharma Supply',
    batches: [{ batchId: 'B-3', batchNumber: 'ASC551', expiry: '2027-02-28', qty: 12 }],
  },
];

describe('clinicLogic core workflows', () => {
  it('supports all 8 clinic dosage forms, 8 timing schedules, and 4 food timings', () => {
    assert.equal(DOSAGE_FORMS.length, 8);
    assert.ok(DOSAGE_FORMS.includes('Syrup'));
    assert.ok(DOSAGE_FORMS.includes('Liquid'));
    assert.ok(DOSAGE_FORMS.includes('Ointment/Cream'));
    assert.ok(DOSAGE_FORMS.includes('Inhaler'));
    assert.ok(DOSAGE_FORMS.includes('Injection'));

    assert.equal(TIMING_SCHEDULES.length, 8);
    assert.ok(TIMING_SCHEDULES.includes('Morning – Afternoon (M-A)'));
    assert.ok(TIMING_SCHEDULES.includes('Afternoon – Night (A-N)'));
    assert.ok(TIMING_SCHEDULES.includes('Night – Morning (N-M)'));
    assert.ok(TIMING_SCHEDULES.includes('Morning – Afternoon – Night (M-A-N)'));
    assert.ok(TIMING_SCHEDULES.includes('As Needed / SOS'));

    assert.deepEqual(FOOD_TIMINGS, ['Before Food', 'After Food', 'With Food', 'Any Time']);
    assert.equal(getDefaultDosageForForm('Syrup'), '5 mL');
    assert.equal(getDefaultDosageForForm('Liquid'), '10 mL');
    assert.equal(estimatePrescriptionQuantity('Morning – Afternoon – Night (M-A-N)', '5 days', 'Tablet'), 15);
    assert.equal(estimatePrescriptionQuantity('Afternoon – Night (A-N)', '5 days', 'Capsule'), 10);
    assert.equal(estimatePrescriptionQuantity('Morning – Afternoon – Night (M-A-N)', '5 days', 'Syrup'), 1);
  });

  it('formats dates consistently in DD-MM-YYYY', () => {
    assert.equal(formatDateDDMMYYYY('2026-12-02'), '02-12-2026');
    assert.equal(formatDateDDMMYYYY('2027-03-15'), '15-03-2027');
    assert.equal(formatDateDDMMYYYY('15-03-2027'), '15-03-2027');
  });

  it('classifies expiry status accurately for expired, <6 months, and valid dates', () => {
    const ref = new Date(2026, 11, 2); // 02-12-2026
    assert.equal(getExpiryStatus('2026-11-30', ref), 'expired');
    assert.equal(getExpiryStatus('2027-03-15', ref), 'near-expiry');
    assert.equal(getExpiryStatus('2027-06-02', ref), 'near-expiry');
    assert.equal(getExpiryStatus('2027-08-01', ref), 'valid');
  });

  it('detects low stock accurately', () => {
    assert.equal(isLowStock(sampleMedicines[0]), false);
    assert.equal(isLowStock(sampleMedicines[1]), true);
  });

  it('finds medicines by product barcode or batch code (case-insensitive)', () => {
    const byBarcode = findMedicineByCode(sampleMedicines, '8901234560011');
    assert.ok(byBarcode);
    assert.equal(byBarcode.medicine.id, 'M-1');
    assert.equal(byBarcode.matchedBy, 'barcode');

    const byBatch = findMedicineByCode(sampleMedicines, 'asc551');
    assert.ok(byBatch);
    assert.equal(byBatch.medicine.id, 'M-2');
    assert.equal(byBatch.batch?.batchNumber, 'ASC551');
    assert.equal(byBatch.matchedBy, 'batch');

    assert.equal(findMedicineByCode(sampleMedicines, 'UNKNOWN999'), null);
  });

  it('validates add-medicine input and rejects invalid prices or quantities', () => {
    const badInput: AddMedicineInput = {
      barcode: '',
      name: '',
      genericName: '',
      brand: '',
      strength: '',
      dosageForm: 'Tablet',
      batchNumber: '',
      expiry: '',
      purchasePrice: -5,
      mrp: 50,
      sellingPrice: 60,
      stockQuantity: 0,
      reorderLevel: -1,
      supplier: '',
    };
    const res = validateAddMedicineInput(badInput);
    assert.equal(res.valid, false);
    assert.ok(res.errors.name);
    assert.ok(res.errors.batchNumber);
    assert.ok(res.errors.expiry);
    assert.ok(res.errors.stockQuantity);
    assert.ok(res.errors.purchasePrice);
    assert.ok(res.errors.sellingPrice);
    assert.ok(res.errors.reorderLevel);
  });

  it('adds a brand-new medicine and appends a new batch to an existing medicine', () => {
    const newMedInput: AddMedicineInput = {
      barcode: '8901234569999',
      name: 'Cetirizine 10mg',
      genericName: 'Cetirizine',
      brand: 'Okacet',
      strength: '10mg',
      dosageForm: 'Tablet',
      batchNumber: 'CTZ101',
      expiry: '2027-04-20',
      purchasePrice: 12,
      mrp: 24,
      sellingPrice: 22,
      stockQuantity: 15,
      reorderLevel: 25,
      supplier: 'Whitefield Pharma',
    };

    const added = upsertMedicineStock(sampleMedicines, newMedInput);
    assert.equal(added.isUpdate, false);
    assert.equal(added.medicines.length, 3);
    assert.equal(added.medicine.id, 'M-3');
    assert.equal(added.medicine.stock, 15);
    assert.equal(isLowStock(added.medicine), true);

    // Now add another batch to existing M-1 via barcode match
    const restockInput: AddMedicineInput = {
      barcode: '8901234560011',
      name: 'Paracetamol 650mg',
      genericName: 'Paracetamol',
      brand: 'Calpol',
      strength: '650mg',
      dosageForm: 'Tablet',
      batchNumber: 'PCM2609',
      expiry: '2029-06-30',
      purchasePrice: 21,
      mrp: 36,
      sellingPrice: 31,
      stockQuantity: 100,
      reorderLevel: 50,
      supplier: 'Karnataka Medico Distributors',
    };
    const updated = upsertMedicineStock(added.medicines, restockInput);
    assert.equal(updated.isUpdate, true);
    assert.equal(updated.medicines.length, 3);
    assert.equal(updated.medicine.stock, 350);
    assert.equal(updated.medicine.batches.length, 3);
  });

  it('deducts stock FEFO from earliest-expiring batch first', () => {
    const result = deductMedicineStockFEFO(sampleMedicines, 'Paracetamol 650mg', 120);
    assert.equal(result.usedBatch, 'PCM2401');
    const updatedM1 = result.medicines.find((m) => m.id === 'M-1')!;
    assert.equal(updatedM1.stock, 130);
    assert.equal(updatedM1.batches[0].qty, 0);
    assert.equal(updatedM1.batches[1].qty, 130);
  });

  it('produces contextual built-in assistant replies without crashing', () => {
    const reply = generateFallbackAssistantReply('Summarize low stock and expiring batches', {
      role: 'pharmacist',
      userName: 'Sunil (Pharmacist)',
      totalMedicinesCount: 2,
      lowStockMedicines: [
        { name: 'Ascoril Cough Syrup 100ml', stock: 12, reorderLevel: 20, supplier: 'Bengaluru Pharma Supply' },
      ],
      expiringBatches: [
        {
          medicineName: 'Paracetamol 650mg',
          batchNumber: 'PCM2401',
          expiry: '2027-03-15',
          qty: 100,
          status: 'near-expiry',
        },
      ],
    });
    assert.ok(reply.includes('Ascoril Cough Syrup 100ml'));
    assert.ok(reply.includes('PCM2401'));
    assert.ok(reply.includes('15-03-2027'));
  });
});

describe('consultation drafts', () => {
  const patient: Patient = {
    id: 'P-1001',
    name: 'Test Patient',
    age: 30,
    gender: 'Female',
    phone: '9999999999',
    address: 'Kannamangala',
    doctor: 'Dr. Somanath M.D.',
    consultationFee: 500,
    paid: true,
    registrationDate: '09-12-2026 10:00 AM',
  };

  it('creates a Draft with blank clinical content for the doctor to complete', () => {
    const draft = createReceptionDraft({
      id: 'DR-501',
      patient,
      createdBy: 'Ramesh (Reception)',
      now: '09-12-2026 10:00 AM',
    });
    assert.equal(draft.id, 'DR-501');
    assert.equal(draft.patientId, 'P-1001');
    assert.equal(draft.status, 'Draft');
    assert.equal(draft.createdBy, 'Ramesh (Reception)');
    assert.deepEqual(draft.vitals, EMPTY_CONSULT_VITALS);
    assert.deepEqual(draft.symptoms, []);
    assert.equal(draft.notes, '');
    assert.deepEqual(draft.items, []);
    assert.equal(draft.prescriptionId, undefined);
  });

  it('gives each new draft the next free DR- id', () => {
    assert.equal(nextDraftId([]), 'DR-501');
    const existing = [
      createReceptionDraft({ id: 'DR-503', patient, createdBy: 'x', now: 'n' }),
      createReceptionDraft({ id: 'DR-501', patient, createdBy: 'x', now: 'n' }),
    ];
    assert.equal(nextDraftId(existing), 'DR-504');
  });

  it('finds the open draft for a patient and ignores finalised ones', () => {
    const finalised: ConsultationDraft = {
      ...createReceptionDraft({ id: 'DR-501', patient, createdBy: 'x', now: 'n' }),
      status: 'Finalized',
      prescriptionId: 'RX-501',
    };
    const open = createReceptionDraft({ id: 'DR-502', patient, createdBy: 'x', now: 'n' });
    assert.equal(findActiveDraft([finalised], 'P-1001'), undefined);
    assert.equal(findActiveDraft([open, finalised], 'P-1001')?.id, 'DR-502');
    assert.equal(findActiveDraft([open], 'P-9999'), undefined);
  });
});
