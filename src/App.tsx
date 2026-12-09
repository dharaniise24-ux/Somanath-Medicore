/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Pill,
  FileText,
  LogOut,
  Plus,
  Clock,
  AlertTriangle,
  Printer,
  Download,
  Stethoscope,
  Smartphone,
  Sparkles,
  Phone,
  ScanBarcode,
  CheckCircle2,
  X,
  Bell,
} from 'lucide-react';
import type {
  AddMedicineInput,
  Appointment,
  AuditLog,
  ClinicAiContext,
  ConsultationDraft,
  ConsultVitals,
  Invoice,
  Medicine,
  Patient,
  Prescription,
  PrescriptionItem,
  QueueEntry,
  Role,
  User,
} from './types/clinic';
import {
  CLINIC_INFO,
  EMPTY_CONSULT_VITALS,
  createReceptionDraft,
  deductMedicineStockFEFO,
  findActiveDraft,
  formatDateDDMMYYYY,
  nextDraftId,
  getCurrentTimeIST,
  getExpiryStatus,
  getSortedBatchesByExpiry,
  getTodayISO,
  hasExpiringBatchWithinSixMonths,
  isLowStock,
  upsertMedicineStock,
  type BarcodeLookupResult,
} from './utils/clinicLogic';
import { CameraBarcodeScannerModal } from './components/CameraBarcodeScannerModal';
import { AddMedicineModal } from './components/AddMedicineModal';
import { PrescriptionBuilder } from './components/PrescriptionBuilder';
import { AiAssistantModal } from './components/AiAssistantModal';

const STORAGE_KEY = 'somanath_medicore_state_v2';

const SYMPTOM_OPTIONS = [
  'Fever',
  'Cough',
  'Cold',
  'Headache',
  'Body Pain',
  'Sore Throat',
  'Acidity / Gastritis',
  'Diarrhea',
];

const INITIAL_PATIENTS: Patient[] = [
  {
    id: 'P-1001',
    name: 'Rajesh Kumar',
    age: 42,
    gender: 'Male',
    phone: '9845012345',
    address: 'Kannamangala Main Road, Bengaluru',
    doctor: 'Dr. Somanath M.D.',
    consultationFee: 500,
    paid: true,
    registrationDate: '02-12-2026 09:30 AM',
  },
  {
    id: 'P-1002',
    name: 'Anitha Sharma',
    age: 35,
    gender: 'Female',
    phone: '9741122334',
    address: 'Whitefield Main Road, Bengaluru',
    doctor: 'Dr. Priya Somanath',
    consultationFee: 500,
    paid: true,
    registrationDate: '02-12-2026 09:45 AM',
  },
];

const INITIAL_MEDICINES: Medicine[] = [
  {
    id: 'M-1',
    barcode: '8901234560011',
    name: 'Paracetamol 650mg',
    genericName: 'Paracetamol',
    brand: 'Calpol / Dolo',
    strength: '650mg',
    dosageForm: 'Tablet',
    purchasePrice: 20,
    mrp: 35,
    sellingPrice: 30,
    stock: 450,
    reorderLevel: 50,
    supplier: 'Karnataka Medico Distributors',
    batches: [
      { batchId: 'B-201', batchNumber: 'PCM2401', expiry: '2027-03-15', qty: 250, purchasePrice: 20, mrp: 35, sellingPrice: 30 },
      { batchId: 'B-202', batchNumber: 'PCM2402', expiry: '2029-01-10', qty: 200, purchasePrice: 21, mrp: 35, sellingPrice: 30 },
    ],
  },
  {
    id: 'M-2',
    barcode: '8901234560028',
    name: 'Amoxicillin 500mg',
    genericName: 'Amoxicillin',
    brand: 'Mox',
    strength: '500mg',
    dosageForm: 'Capsule',
    purchasePrice: 82,
    mrp: 120,
    sellingPrice: 110,
    stock: 120,
    reorderLevel: 30,
    supplier: 'Karnataka Medico Distributors',
    batches: [{ batchId: 'B-301', batchNumber: 'AMX991', expiry: '2027-11-20', qty: 120, purchasePrice: 82, mrp: 120, sellingPrice: 110 }],
  },
  {
    id: 'M-3',
    barcode: '8901234560035',
    name: 'Pantoprazole 40mg',
    genericName: 'Pantoprazole',
    brand: 'Pan-40',
    strength: '40mg',
    dosageForm: 'Tablet',
    purchasePrice: 52,
    mrp: 85,
    sellingPrice: 75,
    stock: 200,
    reorderLevel: 40,
    supplier: 'Bengaluru Pharma Supply',
    batches: [{ batchId: 'B-401', batchNumber: 'PAN882', expiry: '2028-08-15', qty: 200, purchasePrice: 52, mrp: 85, sellingPrice: 75 }],
  },
  {
    id: 'M-4',
    barcode: '8901234560042',
    name: 'Ascoril Cough Syrup 100ml',
    genericName: 'Dextromethorphan + Chlorpheniramine',
    brand: 'Ascoril',
    strength: '100ml',
    dosageForm: 'Syrup',
    purchasePrice: 65,
    mrp: 95,
    sellingPrice: 88,
    stock: 14,
    reorderLevel: 20,
    supplier: 'Bengaluru Pharma Supply',
    batches: [{ batchId: 'B-501', batchNumber: 'ASC551', expiry: '2027-02-28', qty: 14, purchasePrice: 65, mrp: 95, sellingPrice: 88 }],
  },
  {
    id: 'M-5',
    barcode: '8901234560059',
    name: 'Otrivin Nasal Drops 10ml',
    genericName: 'Xylometazoline',
    brand: 'Otrivin',
    strength: '10ml',
    dosageForm: 'Drops',
    purchasePrice: 68,
    mrp: 98,
    sellingPrice: 90,
    stock: 42,
    reorderLevel: 15,
    supplier: 'Whitefield Pharma Agencies',
    batches: [{ batchId: 'B-601', batchNumber: 'OTR102', expiry: '2028-04-30', qty: 42, purchasePrice: 68, mrp: 98, sellingPrice: 90 }],
  },
  {
    id: 'M-6',
    barcode: '8901234560066',
    name: 'Budecort Inhaler 200mcg',
    genericName: 'Budesonide',
    brand: 'Cipla',
    strength: '200mcg',
    dosageForm: 'Inhaler',
    purchasePrice: 280,
    mrp: 365,
    sellingPrice: 345,
    stock: 18,
    reorderLevel: 10,
    supplier: 'Whitefield Pharma Agencies',
    batches: [{ batchId: 'B-701', batchNumber: 'BUD774', expiry: '2028-09-20', qty: 18, purchasePrice: 280, mrp: 365, sellingPrice: 345 }],
  },
];

const INITIAL_QUEUE: QueueEntry[] = [
  { id: 'Q-1', token: 1, patientId: 'P-1001', patientName: 'Rajesh Kumar', doctor: 'Dr. Somanath M.D.', status: 'Waiting', arrivalTime: '09:30 AM' },
  { id: 'Q-2', token: 2, patientId: 'P-1002', patientName: 'Anitha Sharma', doctor: 'Dr. Priya Somanath', status: 'Waiting', arrivalTime: '09:45 AM' },
];

const INITIAL_APPOINTMENTS: Appointment[] = [
  { id: 'APT-1', patientId: 'P-1001', patientName: 'Rajesh Kumar', doctor: 'Dr. Somanath M.D.', date: '2026-12-02', time: '10:00 AM', status: 'Confirmed' },
  { id: 'APT-2', patientId: 'P-1002', patientName: 'Anitha Sharma', doctor: 'Dr. Priya Somanath', date: '2026-12-02', time: '10:30 AM', status: 'Confirmed' },
];

const INITIAL_PRESCRIPTIONS: Prescription[] = [
  {
    id: 'RX-501',
    patientId: 'P-1001',
    patientName: 'Rajesh Kumar',
    age: 42,
    gender: 'Male',
    doctor: 'Dr. Somanath M.D.',
    date: '02-12-2026',
    vitals: { bp: '120/80', temp: '98.6°F', grbs: '110 mg/dL', weight: '72 kg', bmi: '24.2' },
    symptoms: ['Fever', 'Body Pain', 'Headache'],
    notes: 'Mild viral upper respiratory infection. Advised adequate hydration and rest.',
    items: [
      {
        medicineName: 'Paracetamol 650mg',
        dosageForm: 'Tablet',
        dosage: '1 tablet',
        timingSchedule: 'Morning – Afternoon – Night (M-A-N)',
        foodTiming: 'After Food',
        duration: '5 days',
        quantity: 15,
      },
      {
        medicineName: 'Pantoprazole 40mg',
        dosageForm: 'Tablet',
        dosage: '1 tablet',
        timingSchedule: 'Morning',
        foodTiming: 'Before Food',
        duration: '5 days',
        quantity: 5,
      },
    ],
    status: 'Pending',
  },
];

const INITIAL_AUDIT_LOGS: AuditLog[] = [
  {
    id: 'LOG-1',
    time: '09:00 AM',
    user: 'system',
    action: 'Somanath Medicore initialized at Somanath Clinic, Kannamangala, Bengaluru',
  },
];

interface PersistedState {
  patients: Patient[];
  medicines: Medicine[];
  queue: QueueEntry[];
  appointments: Appointment[];
  prescriptions: Prescription[];
  invoices: Invoice[];
  auditLogs: AuditLog[];
  drafts?: ConsultationDraft[]; // optional: older saved data has none
}

function loadPersistedState(): PersistedState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.medicines)) return null;
    return parsed as PersistedState;
  } catch {
    return null;
  }
}

interface ToastMessage {
  id: number;
  type: 'success' | 'info' | 'error';
  title: string;
  detail?: string;
}

export default function App() {
  const persisted = useMemo(() => loadPersistedState(), []);

  // Auth state
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Navigation tab
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'patients' | 'appointments' | 'queue' | 'consultation' | 'inventory' | 'dispensing' | 'reports' | 'users'
  >('dashboard');

  // Persisted Application Data States
  const [patients, setPatients] = useState<Patient[]>(persisted?.patients ?? INITIAL_PATIENTS);
  const [medicines, setMedicines] = useState<Medicine[]>(persisted?.medicines ?? INITIAL_MEDICINES);
  const [queue, setQueue] = useState<QueueEntry[]>(persisted?.queue ?? INITIAL_QUEUE);
  const [appointments, setAppointments] = useState<Appointment[]>(
    persisted?.appointments ?? INITIAL_APPOINTMENTS
  );
  const [prescriptions, setPrescriptions] = useState<Prescription[]>(
    persisted?.prescriptions ?? INITIAL_PRESCRIPTIONS
  );
  const [invoices, setInvoices] = useState<Invoice[]>(persisted?.invoices ?? []);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(
    persisted?.auditLogs ?? INITIAL_AUDIT_LOGS
  );
  // Consultation drafts: created by reception at registration, completed by the doctor
  const [drafts, setDrafts] = useState<ConsultationDraft[]>(persisted?.drafts ?? []);

  // Persist to localStorage on change
  useEffect(() => {
    try {
      const stateToSave: PersistedState = {
        patients,
        medicines,
        queue,
        appointments,
        prescriptions,
        invoices,
        auditLogs,
        drafts,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));
    } catch {
      // Ignore storage quota errors
    }
  }, [patients, medicines, queue, appointments, prescriptions, invoices, auditLogs, drafts]);

  // Toast feedback (never use window.alert / window.prompt in iframe)
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const showToast = (type: ToastMessage['type'], title: string, detail?: string) => {
    const id = Date.now();
    setToast({ id, type, title, detail });
    window.setTimeout(() => {
      setToast((curr) => (curr && curr.id === id ? null : curr));
    }, 5000);
  };

  // Consultation State (fully controlled so submit & PDF preview use real data)
  const [selectedPatientForConsult, setSelectedPatientForConsult] = useState<Patient | null>(null);
  const [consultVitals, setConsultVitals] = useState<ConsultVitals>({
    bp: '120/80',
    temp: '98.6',
    grbs: '105',
    weight: '70',
    bmi: '23.5',
  });
  const [consultSymptoms, setConsultSymptoms] = useState<string[]>(['Fever', 'Headache']);
  const [consultNotes, setConsultNotes] = useState<string>(
    'Patient presents with mild fever and headache for 2 days. Examination normal. Prescribed supportive care and antipyretics.'
  );
  const [currentRxItems, setCurrentRxItems] = useState<PrescriptionItem[]>([
    {
      medicineName: 'Paracetamol 650mg',
      dosageForm: 'Tablet',
      dosage: '1 tablet',
      timingSchedule: 'Morning – Afternoon – Night (M-A-N)',
      foodTiming: 'After Food',
      duration: '5 days',
      quantity: 15,
    },
    {
      medicineName: 'Pantoprazole 40mg',
      dosageForm: 'Tablet',
      dosage: '1 tablet',
      timingSchedule: 'Morning',
      foodTiming: 'Before Food',
      duration: '5 days',
      quantity: 5,
    },
  ]);

  // Inventory & Scanner States
  const [inventoryFilter, setInventoryFilter] = useState<'all' | 'lowStock' | 'nearExpiry'>('all');
  const [inventorySearch, setInventorySearch] = useState('');
  const [showAddMedicineModal, setShowAddMedicineModal] = useState(false);
  const [addMedInitialBarcode, setAddMedInitialBarcode] = useState('');
  const [addMedPrefill, setAddMedPrefill] = useState<Medicine | null>(null);

  const [showScannerModal, setShowScannerModal] = useState(false);
  const [scannerMode, setScannerMode] = useState<'inventory' | 'dispensing'>('inventory');

  // Other Modals
  const [showApkModal, setShowApkModal] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);
  const [showDocModal, setShowDocModal] = useState(false);
  const [documentContent, setDocumentContent] = useState<{ title: string; html: string } | null>(null);

  // Derived inventory alerts
  const lowStockMedicines = useMemo(() => medicines.filter((m) => isLowStock(m)), [medicines]);
  const nearExpiryMedicines = useMemo(
    () => medicines.filter((m) => hasExpiringBatchWithinSixMonths(m)),
    [medicines]
  );

  const filteredMedicines = useMemo(() => {
    const q = inventorySearch.trim().toLowerCase();
    return medicines
      .filter((m) => {
        if (inventoryFilter === 'lowStock' && !isLowStock(m)) return false;
        if (inventoryFilter === 'nearExpiry' && !hasExpiringBatchWithinSixMonths(m)) return false;
        if (q) {
          const inBasic =
            m.name.toLowerCase().includes(q) ||
            m.genericName.toLowerCase().includes(q) ||
            m.brand.toLowerCase().includes(q) ||
            m.barcode.toLowerCase().includes(q) ||
            m.dosageForm.toLowerCase().includes(q);
          const inBatch = m.batches.some((b) => b.batchNumber.toLowerCase().includes(q));
          if (!inBasic && !inBatch) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (inventoryFilter === 'nearExpiry') {
          const aFirst = getSortedBatchesByExpiry(a.batches)[0]?.expiry ?? '9999-12-31';
          const bFirst = getSortedBatchesByExpiry(b.batches)[0]?.expiry ?? '9999-12-31';
          return aFirst.localeCompare(bFirst);
        }
        return 0;
      });
  }, [medicines, inventoryFilter, inventorySearch]);

  // Live Clinic Context for AI Assistant
  const clinicAiContext: ClinicAiContext = useMemo(() => {
    const expiringBatches: ClinicAiContext['expiringBatches'] = [];
    for (const med of medicines) {
      for (const batch of med.batches) {
        const status = getExpiryStatus(batch.expiry);
        if (status === 'expired' || status === 'near-expiry') {
          expiringBatches.push({
            medicineName: med.name,
            batchNumber: batch.batchNumber,
            expiry: batch.expiry,
            qty: batch.qty,
            status,
          });
        }
      }
    }
    const pendingRx = prescriptions.filter((p) => p.status === 'Pending');
    return {
      role: currentUser?.role ?? 'receptionist',
      userName: currentUser?.name ?? 'Clinic Staff',
      patientCount: patients.length,
      queueCount: queue.length,
      pendingPrescriptionsCount: pendingRx.length,
      totalMedicinesCount: medicines.length,
      lowStockMedicines: lowStockMedicines.map((m) => ({
        name: m.name,
        stock: m.stock,
        reorderLevel: m.reorderLevel,
        supplier: m.supplier,
      })),
      expiringBatches,
      pendingPrescriptions: pendingRx.map((p) => ({
        id: p.id,
        patientName: p.patientName,
        doctor: p.doctor,
        itemCount: p.items.length,
      })),
    };
  }, [currentUser, patients, queue, medicines, lowStockMedicines, prescriptions]);

  const logAction = (user: string, action: string) => {
    const newLog: AuditLog = {
      id: `LOG-${Date.now()}`,
      time: getCurrentTimeIST(),
      user,
      action,
    };
    setAuditLogs((prev) => [newLog, ...prev]);
  };

  const handleDemoLogin = (role: Role) => {
    const userMap: Record<Role, User> = {
      receptionist: { id: 'U-1', name: 'Ramesh (Reception)', role: 'receptionist', username: 'receptionist' },
      doctor: { id: 'U-2', name: 'Dr. Somanath M.D.', role: 'doctor', username: 'doctor' },
      pharmacist: { id: 'U-3', name: 'Sunil (Pharmacist)', role: 'pharmacist', username: 'pharmacist' },
      admin: { id: 'U-4', name: 'Administrator', role: 'admin', username: 'admin' },
    };
    setCurrentUser(userMap[role]);
    setActiveTab('dashboard');
    logAction(userMap[role].name, `Logged in as ${role}`);
  };

  const handleCustomLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const uname = loginUsername.trim().toLowerCase();
    if (['receptionist', 'doctor', 'pharmacist', 'admin'].includes(uname)) {
      setLoginError('');
      handleDemoLogin(uname as Role);
    } else {
      setLoginError('Invalid username. Try demo logins: receptionist, doctor, pharmacist, admin');
    }
  };

  const openDocumentViewer = (title: string, html: string) => {
    setDocumentContent({ title, html });
    setShowDocModal(true);
  };

  const handleSaveMedicineStock = (input: AddMedicineInput) => {
    const result = upsertMedicineStock(medicines, input);
    setMedicines(result.medicines);
    const actor = currentUser?.name || 'Pharmacist';
    const actionText = result.isUpdate
      ? `Added ${input.stockQuantity} units (Batch #${input.batchNumber.toUpperCase()}, Exp ${formatDateDDMMYYYY(
          input.expiry
        )}) to ${result.medicine.name}`
      : `Added new medicine ${result.medicine.name} (${input.dosageForm}, Batch #${input.batchNumber.toUpperCase()}, Qty ${
          input.stockQuantity
        })`;
    logAction(actor, actionText);
    showToast(
      'success',
      result.isUpdate ? 'Stock Updated Successfully' : 'New Medicine Added to Inventory',
      `${result.medicine.name} — Total stock is now ${result.medicine.stock} units.`
    );
  };

  const handleOpenAddMedicineFresh = () => {
    setAddMedInitialBarcode('');
    setAddMedPrefill(null);
    setShowAddMedicineModal(true);
  };

  const handleOpenRestockMedicine = (med: Medicine) => {
    setAddMedInitialBarcode(med.barcode);
    setAddMedPrefill(med);
    setShowAddMedicineModal(true);
  };

  const handleScannerProceedToStock = (code: string, matched?: BarcodeLookupResult | null) => {
    setShowScannerModal(false);
    setAddMedInitialBarcode(code);
    setAddMedPrefill(matched?.medicine ?? null);
    setShowAddMedicineModal(true);
  };

  const handleNotifyAppointment = (apt: Appointment) => {
    const formattedDate = formatDateDDMMYYYY(apt.date);
    logAction(
      currentUser?.name || 'Receptionist',
      `Dispatched SMS & Email reminder for ${apt.id} (${apt.patientName} on ${formattedDate} at ${apt.time})`
    );
    showToast(
      'success',
      `Reminder sent to ${apt.patientName}`,
      `SMS & Email queued for appointment with ${apt.doctor} on ${formattedDate} at ${apt.time}.`
    );
  };

  const toggleSymptom = (sym: string) => {
    setConsultSymptoms((prev) =>
      prev.includes(sym) ? prev.filter((item) => item !== sym) : [...prev, sym]
    );
  };

  const nowStamp = () => `${formatDateDDMMYYYY(getTodayISO())} ${getCurrentTimeIST()}`;

  // Drafts still open for the doctor (newest first)
  const openDrafts = useMemo(() => drafts.filter((d) => d.status === 'Draft'), [drafts]);

  // Patient list label for the Consultation column of the records table
  const consultationStateOf = (patientId: string): string => {
    if (findActiveDraft(drafts, patientId)) return 'Draft – with doctor';
    if (drafts.some((d) => d.patientId === patientId && d.status === 'Finalized')) return 'Prescribed';
    return '—';
  };

  // Puts a patient into the doctor's form: the reception draft if one is open, otherwise a blank form
  const loadDraftIntoForm = (draft: ConsultationDraft | undefined) => {
    setConsultVitals(draft ? { ...draft.vitals } : { ...EMPTY_CONSULT_VITALS });
    setConsultSymptoms(draft ? [...draft.symptoms] : []);
    setConsultNotes(draft ? draft.notes : '');
    setCurrentRxItems(draft ? [...draft.items] : []);
  };

  const openConsultation = (patient: Patient) => {
    setSelectedPatientForConsult(patient);
    loadDraftIntoForm(findActiveDraft(drafts, patient.id));
  };

  // Form content as a draft record (used by Save Draft and by Finalize)
  const formAsDraftFields = () => ({
    vitals: { ...consultVitals },
    symptoms: [...consultSymptoms],
    notes: consultNotes,
    items: [...currentRxItems],
  });

  const handleSaveConsultDraft = () => {
    if (!selectedPatientForConsult) return;
    const actor = currentUser?.name ?? 'Clinic Staff';
    const now = nowStamp();
    const existing = findActiveDraft(drafts, selectedPatientForConsult.id);
    const saved: ConsultationDraft = existing
      ? { ...existing, ...formAsDraftFields(), updatedAt: now }
      : {
          ...createReceptionDraft({
            id: nextDraftId(drafts),
            patient: selectedPatientForConsult,
            createdBy: actor,
            now,
          }),
          ...formAsDraftFields(),
        };
    setDrafts(existing ? drafts.map((d) => (d.id === existing.id ? saved : d)) : [saved, ...drafts]);
    logAction(actor, `Saved consultation draft ${saved.id} for ${selectedPatientForConsult.name}`);
    showToast('success', `Draft ${saved.id} saved`, 'You can come back later and finish this prescription.');
  };

  const buildPrescriptionHtml = (
    patient: Patient,
    doctorName: string,
    dateStr: string,
    vitals: typeof consultVitals,
    symptoms: string[],
    notes: string,
    items: PrescriptionItem[]
  ) => {
    const itemsHtml = items
      .map(
        (it) => `
      <tr>
        <td style="border:1px solid #cbd5e1; padding:8px;">
          <strong>${it.medicineName}</strong><br/>
          <span style="font-size:11px; color:#475569;">${it.dosageForm}${
          it.instructions ? ` — ${it.instructions}` : ''
        }</span>
        </td>
        <td style="border:1px solid #cbd5e1; padding:8px;">${it.dosage}</td>
        <td style="border:1px solid #cbd5e1; padding:8px;">${it.timingSchedule}<br/><span style="font-size:11px; color:#0f766e;">${it.foodTiming}</span></td>
        <td style="border:1px solid #cbd5e1; padding:8px; text-align:center;">${it.duration}</td>
        <td style="border:1px solid #cbd5e1; padding:8px; text-align:center;">${it.quantity}</td>
      </tr>`
      )
      .join('');

    return `<div style="font-family: Arial, sans-serif; padding: 24px; max-width: 720px; margin: auto; border: 1px solid #cbd5e1; background: #fff;">
      <h2 style="text-align: center; color: #0f766e; margin: 0 0 4px 0;">${CLINIC_INFO.name}</h2>
      <p style="text-align: center; font-size: 11px; color: #475569; margin: 0;">${CLINIC_INFO.address}</p>
      <p style="text-align: center; font-size: 11px; color: #475569; margin: 2px 0 12px 0;">Contact: ${CLINIC_INFO.phone}</p>
      <hr style="border: none; border-top: 1px solid #cbd5e1; margin: 12px 0;"/>
      <div style="display: flex; justify-content: space-between; font-size: 13px; gap: 12px;">
        <div><strong>Patient:</strong> ${patient.name} (${patient.id})<br/><strong>Age / Gender:</strong> ${patient.age} yrs / ${patient.gender}</div>
        <div style="text-align:right;"><strong>Doctor:</strong> ${doctorName}<br/><strong>Date:</strong> ${dateStr}</div>
      </div>
      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 12px 0;"/>
      <p style="font-size: 12px; margin: 6px 0;"><strong>Vitals:</strong> BP: ${vitals.bp} mmHg | Temp: ${vitals.temp}°F | GRBS: ${vitals.grbs} mg/dL | Weight: ${vitals.weight} kg | BMI: ${vitals.bmi}</p>
      <p style="font-size: 12px; margin: 6px 0;"><strong>Symptoms:</strong> ${symptoms.length > 0 ? symptoms.join(', ') : 'None recorded'}</p>
      <p style="font-size: 12px; margin: 6px 0;"><strong>Clinical Notes:</strong> ${notes || '—'}</p>
      <h3 style="margin: 18px 0 8px 0; color: #0f766e; font-size: 15px;">Rx (Prescription)</h3>
      <table style="width:100%; border-collapse: collapse; font-size: 12px;">
        <thead>
          <tr style="background: #f0fdfa;">
            <th style="border:1px solid #cbd5e1; padding:8px; text-align:left;">Medicine &amp; Form</th>
            <th style="border:1px solid #cbd5e1; padding:8px; text-align:left;">Dosage</th>
            <th style="border:1px solid #cbd5e1; padding:8px; text-align:left;">Timing &amp; Food</th>
            <th style="border:1px solid #cbd5e1; padding:8px;">Duration</th>
            <th style="border:1px solid #cbd5e1; padding:8px;">Qty</th>
          </tr>
        </thead>
        <tbody>${itemsHtml}</tbody>
      </table>
      <div style="margin-top: 48px; display: flex; justify-content: flex-end;">
        <div style="text-align: center; font-size: 12px;">
          <p style="margin-bottom: 28px;">___________________________</p>
          <p style="margin: 0;"><strong>${doctorName}</strong><br/>${CLINIC_INFO.name}</p>
        </div>
      </div>
    </div>`;
  };

  // LOGIN SCREEN
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl overflow-hidden">
          <div className="bg-teal-800 p-6 text-white text-center">
            <div className="inline-flex p-3 bg-white/10 rounded-xl mb-3">
              <Stethoscope className="w-9 h-9 text-teal-200" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">{CLINIC_INFO.systemName}</h1>
            <p className="text-teal-100 text-xs mt-1 leading-relaxed">
              {CLINIC_INFO.name}, Kannamangala Main Road, Near Shiva Temple, Bengaluru – 560115
            </p>
            <p className="text-teal-200 text-xs mt-0.5 tabular-nums">Contact: {CLINIC_INFO.phone}</p>
          </div>

          <div className="p-8">
            <form onSubmit={handleCustomLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Username / Role ID
                </label>
                <input
                  type="text"
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  placeholder="receptionist, doctor, pharmacist, admin"
                  className="w-full px-4 py-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-teal-500 focus:border-teal-500 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="•••• (demo: 1234)"
                    className="w-full px-4 py-3 rounded-lg border border-slate-300 focus:ring-2 focus:ring-teal-500 focus:border-teal-500 text-sm"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-xs text-slate-500 hover:text-slate-700 font-medium"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              {loginError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-lg">
                  {loginError}
                </p>
              )}

              <button
                type="submit"
                className="w-full py-3 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-lg shadow-md transition text-sm"
              >
                Sign In to Dashboard
              </button>
            </form>

            <div className="mt-7 border-t border-slate-200 pt-5">
              <p className="text-xs text-slate-500 text-center mb-3 font-medium uppercase tracking-wider">
                Quick Demo Access Roles
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(['receptionist', 'doctor', 'pharmacist', 'admin'] as Role[]).map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => handleDemoLogin(role)}
                    className="px-3 py-2.5 bg-slate-100 hover:bg-teal-50 hover:text-teal-800 hover:border-teal-300 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 transition capitalize"
                  >
                    {role === 'admin' ? 'Administrator' : role}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={() => setShowApkModal(true)}
                className="text-xs text-teal-700 hover:text-teal-900 font-semibold inline-flex items-center gap-1.5"
              >
                <Smartphone className="w-4 h-4" /> Install Mobile App (Android PWA / APK Guide)
              </button>
            </div>
          </div>
        </div>

        {/* APK Modal on Login */}
        {showApkModal && (
          <div className="fixed inset-0 bg-slate-950/60 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Smartphone className="w-5 h-5 text-teal-700" /> Mobile App &amp; PWA Install
                </h3>
                <button
                  type="button"
                  onClick={() => setShowApkModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-4 text-sm text-slate-600">
                <p>
                  {CLINIC_INFO.systemName} is PWA-enabled for Android and iOS devices with offline support.
                </p>
                <div className="bg-teal-50 p-4 rounded-xl border border-teal-100 space-y-2">
                  <p className="font-semibold text-teal-900 text-xs">Installation Steps:</p>
                  <ol className="list-decimal list-inside space-y-1 text-teal-800 text-xs">
                    <li>Open this app in Chrome on your Android phone or tablet.</li>
                    <li>Tap the browser menu (3 dots) and select &ldquo;Install App&rdquo; or &ldquo;Add to Home Screen&rdquo;.</li>
                    <li>Launch directly from your home screen with full camera barcode support.</li>
                  </ol>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowApkModal(false);
                    showToast('info', 'PWA Install Ready', 'Use your browser menu → "Install App" or "Add to Home Screen".');
                  }}
                  className="w-full py-2.5 bg-teal-700 text-white rounded-lg font-semibold hover:bg-teal-800"
                >
                  Got It
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans">
      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 right-4 z-[60] max-w-md w-[calc(100vw-2rem)] rounded-xl shadow-xl border p-4 flex items-start gap-3 ${
            toast.type === 'success'
              ? 'bg-teal-900 text-white border-teal-700'
              : toast.type === 'error'
              ? 'bg-red-900 text-white border-red-700'
              : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          <CheckCircle2 className="w-5 h-5 text-teal-300 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold leading-snug">{toast.title}</p>
            {toast.detail && <p className="text-xs text-slate-200 mt-0.5">{toast.detail}</p>}
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-slate-300 hover:text-white p-0.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header (Responsive: logout always stays inside mobile viewport) */}
      <header className="bg-teal-800 text-white shadow-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="p-1.5 bg-teal-700 rounded-lg shrink-0">
              <Stethoscope className="w-5 h-5 text-teal-200" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold leading-tight truncate">
                {CLINIC_INFO.systemName}
              </h1>
              <p className="text-[11px] text-teal-200 hidden sm:block truncate">
                {CLINIC_INFO.shortAddress} | Ph: {CLINIC_INFO.phone}
              </p>
            </div>
          </div>

          {/* Mobile Compact Actions */}
          <div className="flex md:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowAiModal(true)}
              className="p-2 bg-teal-700 hover:bg-teal-600 rounded-lg text-teal-100"
              aria-label="Open AI Assistant"
              title="AI Assistant"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentUser(null)}
              className="px-2.5 py-2 bg-red-600 hover:bg-red-700 rounded-lg text-white font-semibold text-xs inline-flex items-center gap-1"
              title="Logout"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>

          {/* Desktop Actions */}
          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowAiModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 hover:bg-teal-600 rounded-lg text-xs font-semibold text-teal-100 transition"
            >
              <Sparkles className="w-4 h-4 text-amber-300" /> AI Assistant
            </button>
            <button
              type="button"
              onClick={() => setShowApkModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 hover:bg-teal-600 rounded-lg text-xs font-semibold text-teal-100 transition"
            >
              <Smartphone className="w-4 h-4" /> Mobile App
            </button>

            <div className="flex items-center gap-2 pl-3 border-l border-teal-700">
              <div className="text-right">
                <p className="text-xs font-bold leading-tight">{currentUser.name}</p>
                <p className="text-[10px] uppercase tracking-wider text-teal-300 font-semibold">
                  {currentUser.role}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCurrentUser(null)}
                className="p-2 bg-teal-700 hover:bg-red-600 rounded-lg text-teal-200 hover:text-white transition"
                title="Logout"
                aria-label="Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Role Navigation Bar */}
      <nav className="bg-white border-b border-slate-200 px-3 sm:px-4">
        <div className="max-w-7xl mx-auto flex space-x-1 overflow-x-auto py-2">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
              activeTab === 'dashboard'
                ? 'bg-teal-50 text-teal-800 border border-teal-200'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            Dashboard
          </button>

          {(currentUser.role === 'receptionist' || currentUser.role === 'admin') && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('patients')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                  activeTab === 'patients'
                    ? 'bg-teal-50 text-teal-800 border border-teal-200'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Patient Registration
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('appointments')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                  activeTab === 'appointments'
                    ? 'bg-teal-50 text-teal-800 border border-teal-200'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Appointments
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('queue')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                  activeTab === 'queue'
                    ? 'bg-teal-50 text-teal-800 border border-teal-200'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Patient Queue ({queue.length})
              </button>
            </>
          )}

          {(currentUser.role === 'doctor' || currentUser.role === 'admin') && (
            <button
              type="button"
              onClick={() => setActiveTab('consultation')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                activeTab === 'consultation'
                  ? 'bg-teal-50 text-teal-800 border border-teal-200'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Consultation &amp; Prescriptions
            </button>
          )}

          {(currentUser.role === 'pharmacist' || currentUser.role === 'admin') && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('inventory')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                  activeTab === 'inventory'
                    ? 'bg-teal-50 text-teal-800 border border-teal-200'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Pharmacy Inventory ({medicines.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('dispensing')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                  activeTab === 'dispensing'
                    ? 'bg-teal-50 text-teal-800 border border-teal-200'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Dispensing &amp; Invoices
              </button>
            </>
          )}

          {currentUser.role === 'admin' && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                  activeTab === 'reports'
                    ? 'bg-teal-50 text-teal-800 border border-teal-200'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Reports &amp; Analytics
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('users')}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                  activeTab === 'users'
                    ? 'bg-teal-50 text-teal-800 border border-teal-200'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                User Audit &amp; Access
              </button>
            </>
          )}
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6">
        {/* DASHBOARD VIEW */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <div className="bg-teal-900 rounded-2xl p-6 text-white shadow-md">
              <h2 className="text-xl sm:text-2xl font-bold">
                Welcome to {CLINIC_INFO.systemName}, {currentUser.name}
              </h2>
              <p className="text-teal-100 text-xs sm:text-sm mt-1">{CLINIC_INFO.address}</p>
              <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium">
                <span className="px-3 py-1 bg-white/15 rounded-md">
                  Role: {currentUser.role.toUpperCase()}
                </span>
                <span className="px-3 py-1 bg-white/15 rounded-md">
                  IST ({CLINIC_INFO.timeZone})
                </span>
                <span className="px-3 py-1 bg-white/15 rounded-md tabular-nums">
                  Contact: {CLINIC_INFO.phone}
                </span>
                <span className="px-3 py-1 bg-white/15 rounded-md tabular-nums">
                  Date: {formatDateDDMMYYYY(getTodayISO())}
                </span>
              </div>
            </div>

            {/* Key KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
              <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 font-semibold uppercase">Registered Patients</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">{patients.length}</p>
                </div>
                <div className="p-3 bg-teal-50 rounded-xl text-teal-700">
                  <Users className="w-5 h-5" />
                </div>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 font-semibold uppercase">Today&apos;s Queue</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">{queue.length}</p>
                </div>
                <div className="p-3 bg-blue-50 rounded-xl text-blue-700">
                  <Clock className="w-5 h-5" />
                </div>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 font-semibold uppercase">Active Medicines</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">{medicines.length}</p>
                  <p className="text-[11px] text-amber-700 font-medium mt-0.5">
                    {lowStockMedicines.length} low stock • {nearExpiryMedicines.length} expiring &lt;6m
                  </p>
                </div>
                <div className="p-3 bg-amber-50 rounded-xl text-amber-700">
                  <Pill className="w-5 h-5" />
                </div>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 font-semibold uppercase">Pending Prescriptions</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">
                    {prescriptions.filter((p) => p.status === 'Pending').length}
                  </p>
                </div>
                <div className="p-3 bg-purple-50 rounded-xl text-purple-700">
                  <FileText className="w-5 h-5" />
                </div>
              </div>
            </div>

            {/* Upcoming Appointments with Notify Action on Dashboard */}
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Bell className="w-4 h-4 text-teal-700" /> Upcoming Scheduled Appointments
                  </h3>
                  <p className="text-xs text-slate-500">
                    Send automated SMS / Email appointment reminders to patients
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-600">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-700 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="p-3">ID</th>
                      <th className="p-3">Patient</th>
                      <th className="p-3">Doctor</th>
                      <th className="p-3">Date (DD-MM-YYYY) &amp; Time</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {appointments.map((apt) => (
                      <tr key={apt.id} className="hover:bg-slate-50">
                        <td className="p-3 font-semibold text-teal-700 tabular-nums">{apt.id}</td>
                        <td className="p-3 font-medium text-slate-900">
                          {apt.patientName} ({apt.patientId})
                        </td>
                        <td className="p-3">{apt.doctor}</td>
                        <td className="p-3 tabular-nums">
                          {formatDateDDMMYYYY(apt.date)} at {apt.time}
                        </td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 bg-teal-50 text-teal-800 border border-teal-200 rounded text-xs font-semibold">
                            {apt.status}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleNotifyAppointment(apt)}
                            className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <Phone className="w-3.5 h-3.5" /> Notify
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Role Quick Workflows */}
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <h3 className="text-base font-bold text-slate-900 mb-4">Quick Navigation &amp; Workflows</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {(currentUser.role === 'receptionist' || currentUser.role === 'admin') && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('patients')}
                    className="p-4 rounded-xl border border-slate-200 hover:border-teal-500 hover:bg-teal-50/50 text-left transition"
                  >
                    <Users className="w-5 h-5 text-teal-700 mb-2" />
                    <h4 className="font-semibold text-slate-900 text-sm">Register New Patient</h4>
                    <p className="text-xs text-slate-500 mt-1">
                      Add patient details, assign doctor, and generate queue token.
                    </p>
                  </button>
                )}
                {(currentUser.role === 'doctor' || currentUser.role === 'admin') && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('consultation')}
                    className="p-4 rounded-xl border border-slate-200 hover:border-teal-500 hover:bg-teal-50/50 text-left transition"
                  >
                    <Stethoscope className="w-5 h-5 text-teal-700 mb-2" />
                    <h4 className="font-semibold text-slate-900 text-sm">Doctor Consultations</h4>
                    <p className="text-xs text-slate-500 mt-1">
                      Record vitals, symptoms, all dosage forms &amp; complete timing schedules.
                    </p>
                  </button>
                )}
                {(currentUser.role === 'pharmacist' || currentUser.role === 'admin') && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActiveTab('inventory')}
                      className="p-4 rounded-xl border border-slate-200 hover:border-teal-500 hover:bg-teal-50/50 text-left transition"
                    >
                      <ScanBarcode className="w-5 h-5 text-teal-700 mb-2" />
                      <h4 className="font-semibold text-slate-900 text-sm">
                        Pharmacy Inventory &amp; Scanner
                      </h4>
                      <p className="text-xs text-slate-500 mt-1">
                        Scan medicine barcodes with camera, add stock batches, and track &lt;6m expiry.
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('dispensing')}
                      className="p-4 rounded-xl border border-slate-200 hover:border-teal-500 hover:bg-teal-50/50 text-left transition"
                    >
                      <Pill className="w-5 h-5 text-teal-700 mb-2" />
                      <h4 className="font-semibold text-slate-900 text-sm">Pharmacy Dispensing</h4>
                      <p className="text-xs text-slate-500 mt-1">
                        Review e-prescriptions, apply FEFO stock deduction, and print GST invoices.
                      </p>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setShowAiModal(true)}
                  className="p-4 rounded-xl border border-slate-200 hover:border-teal-500 hover:bg-teal-50/50 text-left transition"
                >
                  <Sparkles className="w-5 h-5 text-teal-700 mb-2" />
                  <h4 className="font-semibold text-slate-900 text-sm">Open AI Assistant</h4>
                  <p className="text-xs text-slate-500 mt-1">
                    Summarize low-stock/expiring batches, draft advice notes, or check workflows.
                  </p>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* PATIENT REGISTRATION VIEW */}
        {activeTab === 'patients' && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <h2 className="text-lg font-bold text-slate-900 mb-4">Register New Patient</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.target as HTMLFormElement;
                  const newPatient: Patient = {
                    id: `P-${1000 + patients.length + 1}`,
                    name: (form.elements.namedItem('name') as HTMLInputElement).value.trim(),
                    age: Number((form.elements.namedItem('age') as HTMLInputElement).value),
                    gender: (form.elements.namedItem('gender') as HTMLSelectElement).value,
                    phone: (form.elements.namedItem('phone') as HTMLInputElement).value.trim(),
                    address: (form.elements.namedItem('address') as HTMLInputElement).value.trim(),
                    doctor: (form.elements.namedItem('doctor') as HTMLSelectElement).value,
                    consultationFee: Number((form.elements.namedItem('fee') as HTMLInputElement).value),
                    paid: true,
                    registrationDate: `${formatDateDDMMYYYY(getTodayISO())} ${getCurrentTimeIST()}`,
                  };
                  setPatients([newPatient, ...patients]);
                  setQueue((prev) => [
                    ...prev,
                    {
                      id: `Q-${prev.length + 1}`,
                      token: prev.length + 1,
                      patientId: newPatient.id,
                      patientName: newPatient.name,
                      doctor: newPatient.doctor,
                      status: 'Waiting',
                      arrivalTime: getCurrentTimeIST(),
                    },
                  ]);
                  const registrationDraft = createReceptionDraft({
                    id: nextDraftId(drafts),
                    patient: newPatient,
                    createdBy: currentUser.name,
                    now: newPatient.registrationDate,
                  });
                  setDrafts([registrationDraft, ...drafts]);
                  logAction(currentUser.name, `Registered patient ${newPatient.name} (${newPatient.id})`);
                  logAction(currentUser.name, `Saved consultation draft ${registrationDraft.id} for the doctor`);
                  form.reset();
                  showToast(
                    'success',
                    `Patient ${newPatient.name} Registered`,
                    `ID ${newPatient.id} assigned to today's queue. Draft ${registrationDraft.id} sent to the doctor.`
                  );
                }}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                  <input name="name" required className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" placeholder="Patient full name" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Age</label>
                  <input name="age" type="number" min={0} required className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" placeholder="Years" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
                  <select name="gender" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white">
                    <option>Male</option>
                    <option>Female</option>
                    <option>Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                  <input name="phone" required className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" placeholder="10-digit mobile" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Consulting Doctor</label>
                  <select name="doctor" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white">
                    <option>Dr. Somanath M.D.</option>
                    <option>Dr. Priya Somanath</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Consultation Fee (₹)</label>
                  <input name="fee" type="number" defaultValue={500} required className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums" />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
                  <input name="address" required className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" placeholder="Street, Area, Bengaluru" />
                </div>
                <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
                  <button type="submit" className="px-6 py-2.5 bg-teal-700 text-white rounded-lg font-semibold text-sm hover:bg-teal-800 shadow-xs">
                    Register &amp; Generate Token
                  </button>
                </div>
              </form>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <h3 className="text-base font-bold text-slate-900 mb-4">Recent Patient Records</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-600">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-700 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="p-3">Patient ID</th>
                      <th className="p-3">Name</th>
                      <th className="p-3">Age / Gender</th>
                      <th className="p-3">Phone</th>
                      <th className="p-3">Consulting Doctor</th>
                      <th className="p-3">Consultation</th>
                      <th className="p-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {patients.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="p-3 font-semibold text-teal-700 tabular-nums">{p.id}</td>
                        <td className="p-3 font-medium text-slate-900">{p.name}</td>
                        <td className="p-3">{p.age} yrs / {p.gender}</td>
                        <td className="p-3 tabular-nums">{p.phone}</td>
                        <td className="p-3">{p.doctor}</td>
                        <td className="p-3">
                          <span
                            className={`px-2.5 py-0.5 rounded text-xs font-semibold ${
                              consultationStateOf(p.id) === 'Draft – with doctor'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : consultationStateOf(p.id) === 'Prescribed'
                                  ? 'bg-teal-50 text-teal-800 border border-teal-200'
                                  : 'text-slate-400'
                            }`}
                          >
                            {consultationStateOf(p.id)}
                          </span>
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => {
                              openDocumentViewer(
                                `Consultation Receipt - ${p.name} (${p.id})`,
                                `<div style="font-family: Arial, sans-serif; padding: 20px; max-width: 620px; margin: auto; border: 1px solid #cbd5e1; background:#fff;">
                                  <h2 style="text-align: center; color: #0f766e; margin:0 0 4px 0;">${CLINIC_INFO.name}</h2>
                                  <p style="text-align: center; font-size: 11px; color:#475569; margin:0;">${CLINIC_INFO.address} | Ph: ${CLINIC_INFO.phone}</p>
                                  <hr style="margin: 12px 0;"/>
                                  <h3>Consultation Fee Receipt</h3>
                                  <p><strong>Patient ID:</strong> ${p.id} | <strong>Name:</strong> ${p.name}</p>
                                  <p><strong>Age/Gender:</strong> ${p.age} yrs / ${p.gender} | <strong>Doctor:</strong> ${p.doctor}</p>
                                  <p><strong>Date/Time:</strong> ${p.registrationDate}</p>
                                  <table style="width:100%; margin-top:16px; border-collapse: collapse;">
                                    <tr style="background: #f0fdfa;"><th style="border:1px solid #cbd5e1; padding:8px; text-align:left;">Description</th><th style="border:1px solid #cbd5e1; padding:8px; text-align:right;">Amount (₹)</th></tr>
                                    <tr><td style="border:1px solid #cbd5e1; padding:8px;">Initial Consultation Fee</td><td style="border:1px solid #cbd5e1; padding:8px; text-align:right;">₹${p.consultationFee}.00</td></tr>
                                    <tr><td style="border:1px solid #cbd5e1; padding:8px; font-weight:bold;">Total Paid</td><td style="border:1px solid #cbd5e1; padding:8px; text-align:right; font-weight:bold;">₹${p.consultationFee}.00 (Cash / UPI)</td></tr>
                                  </table>
                                  <p style="margin-top: 24px; text-align: center; font-size: 12px; color: #64748b;">Thank you for visiting ${CLINIC_INFO.name}.</p>
                                </div>`
                              );
                            }}
                            className="px-3 py-1 bg-teal-50 text-teal-800 hover:bg-teal-100 rounded text-xs font-semibold"
                          >
                            Print Receipt
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* APPOINTMENTS VIEW */}
        {activeTab === 'appointments' && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <h2 className="text-lg font-bold text-slate-900 mb-4">Manage Appointments &amp; Reminders</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.target as HTMLFormElement;
                  const newApt: Appointment = {
                    id: `APT-${appointments.length + 1}`,
                    patientId: (form.elements.namedItem('pid') as HTMLInputElement).value.trim(),
                    patientName: (form.elements.namedItem('pname') as HTMLInputElement).value.trim(),
                    doctor: (form.elements.namedItem('doctor') as HTMLSelectElement).value,
                    date: (form.elements.namedItem('date') as HTMLInputElement).value,
                    time: (form.elements.namedItem('time') as HTMLInputElement).value.trim(),
                    status: 'Confirmed',
                  };
                  setAppointments([newApt, ...appointments]);
                  logAction(currentUser.name, `Scheduled appointment for ${newApt.patientName} with ${newApt.doctor}`);
                  form.reset();
                  showToast(
                    'success',
                    'Appointment Booked',
                    `${newApt.patientName} scheduled on ${formatDateDDMMYYYY(newApt.date)} at ${newApt.time}.`
                  );
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-4"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Patient ID</label>
                  <input name="pid" defaultValue="P-1001" required className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Patient Name</label>
                  <input name="pname" defaultValue="Rajesh Kumar" required className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Doctor</label>
                  <select name="doctor" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white">
                    <option>Dr. Somanath M.D.</option>
                    <option>Dr. Priya Somanath</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                  <input name="date" type="date" defaultValue={getTodayISO()} required className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Time Slot</label>
                  <input name="time" defaultValue="11:00 AM" required className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                </div>
                <div className="flex items-end">
                  <button type="submit" className="w-full py-2 bg-teal-700 text-white rounded-lg font-semibold text-sm hover:bg-teal-800">
                    Book Appointment
                  </button>
                </div>
              </form>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <h3 className="text-base font-bold text-slate-900 mb-4">
                Upcoming Appointments &amp; Automated Reminders
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-600">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-700 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="p-3">Appointment ID</th>
                      <th className="p-3">Patient</th>
                      <th className="p-3">Doctor</th>
                      <th className="p-3">Date &amp; Time</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Reminder Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {appointments.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50">
                        <td className="p-3 font-semibold text-teal-700 tabular-nums">{a.id}</td>
                        <td className="p-3 font-medium text-slate-900">
                          {a.patientName} ({a.patientId})
                        </td>
                        <td className="p-3">{a.doctor}</td>
                        <td className="p-3 tabular-nums">
                          {formatDateDDMMYYYY(a.date)} at {a.time}
                        </td>
                        <td className="p-3">
                          <span className="px-2.5 py-0.5 bg-teal-50 text-teal-800 rounded text-xs font-semibold">
                            {a.status}
                          </span>
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => handleNotifyAppointment(a)}
                            className="px-3 py-1.5 bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <Phone className="w-3.5 h-3.5" /> Notify Patient
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* QUEUE VIEW */}
        {activeTab === 'queue' && (
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-4">Live Patient Queue</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-xs uppercase text-slate-700 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Token</th>
                    <th className="p-3">Patient</th>
                    <th className="p-3">Doctor</th>
                    <th className="p-3">Arrival</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Reception Draft</th>
                    <th className="p-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {queue.map((q) => (
                    <tr key={q.id} className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-teal-700 text-lg tabular-nums">#{q.token}</td>
                      <td className="p-3 font-medium text-slate-900">
                        {q.patientName} ({q.patientId})
                      </td>
                      <td className="p-3">{q.doctor}</td>
                      <td className="p-3 tabular-nums">{q.arrivalTime}</td>
                      <td className="p-3">
                        <span
                          className={`px-2.5 py-0.5 rounded text-xs font-semibold ${
                            q.status === 'Waiting'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-teal-50 text-teal-800 border border-teal-200'
                          }`}
                        >
                          {q.status}
                        </span>
                      </td>
                      <td className="p-3">
                        {findActiveDraft(drafts, q.patientId) ? (
                          <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            Draft ready
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => {
                            setQueue(
                              queue.map((item) =>
                                item.id === q.id ? { ...item, status: 'In Consultation' } : item
                              )
                            );
                            const pat = patients.find((p) => p.id === q.patientId) || patients[0];
                            if (pat) openConsultation(pat);
                            setActiveTab('consultation');
                          }}
                          className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold"
                        >
                          Start Consult
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* DOCTOR CONSULTATION & PRESCRIPTION EDITOR */}
        {activeTab === 'consultation' && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
                <h2 className="text-lg font-bold text-slate-900">
                  Doctor Consultation &amp; Prescription Workspace
                </h2>
                <select
                  aria-label="Select patient for consultation"
                  value={selectedPatientForConsult?.id ?? ''}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium"
                  onChange={(e) => {
                    const p = patients.find((item) => item.id === e.target.value) || null;
                    if (p) openConsultation(p);
                    else setSelectedPatientForConsult(null);
                  }}
                >
                  <option value="">Select Patient from Queue...</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.id})
                    </option>
                  ))}
                </select>
              </div>

              {openDrafts.length > 0 && (
                <div className="mb-5 bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <p className="text-xs font-bold text-amber-900 uppercase tracking-wider mb-2">
                    Drafts from reception ({openDrafts.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {openDrafts.map((d) => {
                      const dp = patients.find((item) => item.id === d.patientId);
                      if (!dp) return null;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => openConsultation(dp)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                            selectedPatientForConsult?.id === dp.id
                              ? 'bg-amber-600 text-white border-amber-700'
                              : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100'
                          }`}
                        >
                          {dp.name} ({dp.id}) · {d.id} · registered {d.createdAt} by {d.createdBy}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedPatientForConsult ? (
                <div className="space-y-6">
                  {/* Patient Banner */}
                  <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 flex flex-wrap justify-between items-center gap-4">
                    <div>
                      <h3 className="text-base font-bold text-teal-950">
                        {selectedPatientForConsult.name} ({selectedPatientForConsult.id})
                      </h3>
                      <p className="text-xs text-teal-800 mt-0.5">
                        Age: {selectedPatientForConsult.age} yrs | Gender:{' '}
                        {selectedPatientForConsult.gender} | Phone: {selectedPatientForConsult.phone}
                      </p>
                      <p className="text-xs text-teal-800 mt-0.5">
                        Address: {selectedPatientForConsult.address || '—'} | Fee paid: ₹
                        {selectedPatientForConsult.consultationFee}
                      </p>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="text-xs font-semibold text-teal-900">
                        Consulting: {selectedPatientForConsult.doctor}
                      </p>
                      <p className="text-xs text-teal-700 tabular-nums">
                        Registered: {selectedPatientForConsult.registrationDate}
                      </p>
                      {findActiveDraft(drafts, selectedPatientForConsult.id) ? (
                        <p className="text-xs font-semibold text-amber-800 mt-1">
                          Editing draft {findActiveDraft(drafts, selectedPatientForConsult.id)?.id} from reception
                        </p>
                      ) : (
                        <p className="text-xs text-slate-500 mt-1">No reception draft for this patient</p>
                      )}
                    </div>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (currentRxItems.length === 0) {
                        showToast('error', 'Add at least one medicine', 'Please add one or more medicines before finalizing the prescription.');
                        return;
                      }

                      const newRx: Prescription = {
                        id: `RX-${500 + prescriptions.length + 1}`,
                        patientId: selectedPatientForConsult.id,
                        patientName: selectedPatientForConsult.name,
                        age: selectedPatientForConsult.age,
                        gender: selectedPatientForConsult.gender,
                        doctor: currentUser.name,
                        date: formatDateDDMMYYYY(getTodayISO()),
                        vitals: {
                          bp: consultVitals.bp,
                          temp: `${consultVitals.temp}°F`,
                          grbs: `${consultVitals.grbs} mg/dL`,
                          weight: `${consultVitals.weight} kg`,
                          bmi: consultVitals.bmi,
                        },
                        symptoms: [...consultSymptoms],
                        notes: consultNotes,
                        items: [...currentRxItems],
                        status: 'Pending',
                      };

                      setPrescriptions([newRx, ...prescriptions]);
                      const finishingDraft = findActiveDraft(drafts, selectedPatientForConsult.id);
                      if (finishingDraft) {
                        setDrafts(
                          drafts.map((d) =>
                            d.id === finishingDraft.id
                              ? {
                                  ...d,
                                  ...formAsDraftFields(),
                                  status: 'Finalized',
                                  prescriptionId: newRx.id,
                                  updatedAt: nowStamp(),
                                }
                              : d
                          )
                        );
                      }
                      setQueue((prev) =>
                        prev.map((q) =>
                          q.patientId === selectedPatientForConsult.id
                            ? { ...q, status: 'Completed' }
                            : q
                        )
                      );
                      logAction(
                        currentUser.name,
                        `Finalized prescription ${newRx.id} (${newRx.items.length} medicines) for ${newRx.patientName}`
                      );
                      showToast(
                        'success',
                        `Prescription ${newRx.id} Sent to Pharmacy`,
                        `${newRx.items.length} medicine(s) queued for dispensing to ${newRx.patientName}.`
                      );
                    }}
                    className="space-y-6"
                  >
                    {/* Vitals */}
                    <div>
                      <h4 className="text-sm font-bold text-slate-800 mb-3 uppercase tracking-wider">
                        Vital Signs &amp; Biometrics
                      </h4>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">BP (mmHg)</label>
                          <input
                            value={consultVitals.bp}
                            placeholder="e.g. 120/80"
                            onChange={(e) => setConsultVitals({ ...consultVitals, bp: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Temp (°F)</label>
                          <input
                            value={consultVitals.temp}
                            onChange={(e) => setConsultVitals({ ...consultVitals, temp: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">GRBS (mg/dL)</label>
                          <input
                            value={consultVitals.grbs}
                            onChange={(e) => setConsultVitals({ ...consultVitals, grbs: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Weight (kg)</label>
                          <input
                            value={consultVitals.weight}
                            onChange={(e) => setConsultVitals({ ...consultVitals, weight: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">BMI</label>
                          <input
                            value={consultVitals.bmi}
                            onChange={(e) => setConsultVitals({ ...consultVitals, bmi: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Symptoms & Notes */}
                    <div>
                      <h4 className="text-sm font-bold text-slate-800 mb-3 uppercase tracking-wider">
                        Symptoms &amp; Clinical Notes
                      </h4>
                      <div className="space-y-3">
                        <div className="flex flex-wrap gap-2">
                          {SYMPTOM_OPTIONS.map((sym) => {
                            const checked = consultSymptoms.includes(sym);
                            return (
                              <label
                                key={sym}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 border rounded-lg text-xs font-medium cursor-pointer transition ${
                                  checked
                                    ? 'bg-teal-50 border-teal-300 text-teal-900'
                                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleSymptom(sym)}
                                  className="rounded text-teal-600"
                                />
                                {sym}
                              </label>
                            );
                          })}
                        </div>
                        <textarea
                          rows={3}
                          value={consultNotes}
                          onChange={(e) => setConsultNotes(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                          placeholder="Enter diagnosis, clinical observations, and patient advice..."
                        />
                      </div>
                    </div>

                    {/* Full Prescription Builder */}
                    <PrescriptionBuilder
                      medicines={medicines}
                      items={currentRxItems}
                      onChange={setCurrentRxItems}
                    />

                    <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() => {
                          openDocumentViewer(
                            `Prescription - ${selectedPatientForConsult.name}`,
                            buildPrescriptionHtml(
                              selectedPatientForConsult,
                              currentUser.name,
                              formatDateDDMMYYYY(getTodayISO()),
                              consultVitals,
                              consultSymptoms,
                              consultNotes,
                              currentRxItems
                            )
                          );
                        }}
                        className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-semibold text-sm"
                      >
                        Preview &amp; Print Prescription PDF
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveConsultDraft}
                        className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg font-semibold text-sm"
                      >
                        Save Draft
                      </button>
                      <button
                        type="submit"
                        className="px-6 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-semibold text-sm shadow-xs"
                      >
                        Finalize &amp; Send to Pharmacy
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                <div className="text-center py-12 text-slate-500">
                  <Stethoscope className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                  <p className="text-base font-medium text-slate-700">
                    Select a patient from the dropdown above to begin consultation.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {patients.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => openConsultation(p)}
                        className="px-4 py-2 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-lg text-xs font-semibold"
                      >
                        Start Consultation: {p.name} ({p.id})
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* PHARMACY INVENTORY VIEW */}
        {activeTab === 'inventory' && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Pharmacy Medicine Catalogue &amp; Batches
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Scan barcodes via camera or add stock manually. Dates shown in DD-MM-YYYY.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setScannerMode('inventory');
                      setShowScannerModal(true);
                    }}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
                  >
                    <ScanBarcode className="w-4 h-4" /> Scan Barcode
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenAddMedicineFresh}
                    className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
                  >
                    <Plus className="w-4 h-4" /> Add Medicine
                  </button>
                </div>
              </div>

              {/* Low Stock Alert Banner */}
              {lowStockMedicines.length > 0 && (
                <div className="mb-5 p-4 bg-red-50 border border-red-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-red-100 rounded-lg text-red-700 shrink-0">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-red-950">
                        Inventory Reorder Alert — {lowStockMedicines.length}{' '}
                        {lowStockMedicines.length === 1 ? 'Item' : 'Items'} Low
                      </h4>
                      <p className="text-xs text-red-800 mt-0.5">
                        {lowStockMedicines.map((m) => `${m.name} (${m.stock}/${m.reorderLevel})`).join(', ')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInventoryFilter('lowStock')}
                    className="px-3 py-1.5 bg-red-700 hover:bg-red-800 text-white rounded-lg text-xs font-semibold"
                  >
                    Review Low Stock
                  </button>
                </div>
              )}

              {/* Filter & Search Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-4 border-b border-slate-200">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setInventoryFilter('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      inventoryFilter === 'all'
                        ? 'bg-teal-700 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    All Medicines ({medicines.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setInventoryFilter('lowStock')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      inventoryFilter === 'lowStock'
                        ? 'bg-red-700 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Low Stock ({lowStockMedicines.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setInventoryFilter('nearExpiry')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      inventoryFilter === 'nearExpiry'
                        ? 'bg-amber-700 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Expiring in &lt; 6 Months ({nearExpiryMedicines.length})
                  </button>
                </div>
                <input
                  type="search"
                  value={inventorySearch}
                  onChange={(e) => setInventorySearch(e.target.value)}
                  placeholder="Search name, barcode, batch, form..."
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs sm:w-64"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-600">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-700 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="p-3">ID &amp; Barcode</th>
                      <th className="p-3">Medicine &amp; Supplier</th>
                      <th className="p-3">Form</th>
                      <th className="p-3">Pricing (₹)</th>
                      <th className="p-3">Available Stock</th>
                      <th className="p-3">Batches &amp; Expiry (FEFO)</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 tabular-nums">
                    {filteredMedicines.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-sm text-slate-500">
                          No medicines match the selected filter or search term.
                        </td>
                      </tr>
                    ) : (
                      filteredMedicines.map((m) => {
                        const low = isLowStock(m);
                        const sortedBatches = getSortedBatchesByExpiry(m.batches);
                        return (
                          <tr key={m.id} className={`hover:bg-slate-50 ${low ? 'bg-red-50/40' : ''}`}>
                            <td className="p-3">
                              <span className="font-semibold text-teal-700 block">{m.id}</span>
                              <span className="font-mono text-[11px] text-slate-500">{m.barcode}</span>
                            </td>
                            <td className="p-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-slate-900">{m.name}</span>
                                {low && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-red-100 text-red-800 rounded text-[10px] font-bold">
                                    Low Stock
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500">
                                {m.brand} • {m.supplier}
                              </p>
                            </td>
                            <td className="p-3 text-xs font-medium text-slate-700">{m.dosageForm}</td>
                            <td className="p-3 text-xs">
                              <div className="font-bold text-slate-900">Sell: ₹{m.sellingPrice.toFixed(2)}</div>
                              <div className="text-slate-500">
                                MRP: ₹{m.mrp.toFixed(2)} • Buy: ₹{m.purchasePrice.toFixed(2)}
                              </div>
                            </td>
                            <td className="p-3">
                              <span
                                className={`inline-block px-2.5 py-1 rounded-md text-xs font-bold ${
                                  low ? 'bg-red-700 text-white' : 'bg-teal-50 text-teal-800'
                                }`}
                              >
                                {m.stock} units
                              </span>
                              <span className="block text-[11px] text-slate-500 mt-0.5">
                                Reorder: {m.reorderLevel}
                              </span>
                            </td>
                            <td className="p-3 text-xs space-y-1">
                              {sortedBatches.map((b) => {
                                const status = getExpiryStatus(b.expiry);
                                return (
                                  <div
                                    key={b.batchId}
                                    className={`flex items-center justify-between gap-3 px-2 py-1 rounded ${
                                      status === 'expired'
                                        ? 'bg-red-100 text-red-900 font-semibold'
                                        : status === 'near-expiry'
                                        ? 'bg-amber-50 text-amber-900 font-semibold border border-amber-200'
                                        : 'bg-slate-50 text-slate-700'
                                    }`}
                                  >
                                    <span className="font-mono">
                                      #{b.batchNumber} ({b.qty})
                                    </span>
                                    <span>
                                      Exp: {formatDateDDMMYYYY(b.expiry)}
                                      {status === 'expired'
                                        ? ' [Expired]'
                                        : status === 'near-expiry'
                                        ? ' [<6m]'
                                        : ''}
                                    </span>
                                  </div>
                                );
                              })}
                            </td>
                            <td className="p-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleOpenRestockMedicine(m)}
                                className="px-2.5 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-lg text-xs font-semibold"
                              >
                                + Restock
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* DISPENSING & INVOICES VIEW */}
        {activeTab === 'dispensing' && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
                <h2 className="text-lg font-bold text-slate-900">
                  Pharmacy Dispensing &amp; Invoice Generation
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setScannerMode('dispensing');
                    setShowScannerModal(true);
                  }}
                  className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold shadow-xs inline-flex items-center gap-1.5"
                >
                  <ScanBarcode className="w-4 h-4" /> Scan Batch Barcode
                </button>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-700 uppercase tracking-wider">
                  Prescriptions Queue
                </h3>
                <div className="grid grid-cols-1 gap-4">
                  {prescriptions.map((rx) => (
                    <div
                      key={rx.id}
                      className="border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-slate-50/70"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-teal-800 tabular-nums">{rx.id}</span>
                          <span
                            className={`text-xs px-2 py-0.5 font-semibold rounded ${
                              rx.status === 'Pending'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-teal-100 text-teal-900'
                            }`}
                          >
                            {rx.status}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900">
                          Patient: {rx.patientName} ({rx.patientId}) — Doctor: {rx.doctor}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          Date: {formatDateDDMMYYYY(rx.date)} | Vitals: BP {rx.vitals.bp}, Temp {rx.vitals.temp}
                        </p>
                        <div className="pt-1 text-xs text-slate-700">
                          <strong>Prescribed Items:</strong>
                          <ul className="list-disc list-inside mt-1 space-y-0.5">
                            {rx.items.map((it, idx) => (
                              <li key={idx}>
                                <strong>{it.medicineName}</strong> ({it.dosageForm}) — {it.dosage},{' '}
                                {it.timingSchedule}, {it.foodTiming} for {it.duration} (Qty: {it.quantity})
                                {it.instructions ? ` — ${it.instructions}` : ''}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={rx.status === 'Dispensed'}
                        onClick={() => {
                          let workingMedicines = medicines;
                          const invoiceItems = rx.items.map((it) => {
                            const deduction = deductMedicineStockFEFO(
                              workingMedicines,
                              it.medicineName,
                              it.quantity
                            );
                            workingMedicines = deduction.medicines;
                            const rate = deduction.rate || 50;
                            return {
                              name: `${it.medicineName} (${it.dosageForm})`,
                              batch: deduction.usedBatch,
                              expiry: formatDateDDMMYYYY(deduction.usedExpiry),
                              qty: it.quantity,
                              rate,
                              total: it.quantity * rate,
                            };
                          });

                          setMedicines(workingMedicines);

                          const subtotal = invoiceItems.reduce((acc, curr) => acc + curr.total, 0);
                          const discount = 0;
                          const tax = Math.round(subtotal * 0.05 * 100) / 100;
                          const total = subtotal - discount + tax;

                          const newInv: Invoice = {
                            id: `INV-${3000 + invoices.length + 1}`,
                            prescriptionId: rx.id,
                            patientName: rx.patientName,
                            patientId: rx.patientId,
                            date: formatDateDDMMYYYY(getTodayISO()),
                            items: invoiceItems,
                            subtotal,
                            discount,
                            tax,
                            total,
                            paymentMethod: 'Cash / UPI',
                            pharmacist: currentUser.name,
                          };

                          setInvoices([newInv, ...invoices]);
                          setPrescriptions(
                            prescriptions.map((item) =>
                              item.id === rx.id ? { ...item, status: 'Dispensed' } : item
                            )
                          );
                          logAction(
                            currentUser.name,
                            `Dispensed ${rx.id} (FEFO stock deducted) & generated invoice ${newInv.id}`
                          );
                          showToast(
                            'success',
                            `Invoice ${newInv.id} Generated`,
                            `FEFO stock deducted for ${rx.patientName}. Grand Total: ₹${newInv.total.toFixed(2)}.`
                          );

                          openDocumentViewer(
                            `Pharmacy Invoice - ${newInv.id} (${rx.patientName})`,
                            `<div style="font-family: Arial, sans-serif; padding: 24px; max-width: 720px; margin: auto; border: 1px solid #cbd5e1; background:#fff;">
                              <h2 style="text-align: center; color: #0f766e; margin: 0 0 4px 0;">${CLINIC_INFO.name} Pharmacy</h2>
                              <p style="text-align: center; font-size: 11px; color: #475569; margin: 0;">${CLINIC_INFO.address} | Ph: ${CLINIC_INFO.phone}</p>
                              <hr style="margin: 14px 0;"/>
                              <div style="display: flex; justify-content: space-between; font-size: 13px;">
                                <div><strong>Invoice ID:</strong> ${newInv.id}<br/><strong>Prescription Ref:</strong> ${rx.id}<br/><strong>Patient:</strong> ${rx.patientName} (${rx.patientId})</div>
                                <div style="text-align:right;"><strong>Date:</strong> ${newInv.date}<br/><strong>Pharmacist:</strong> ${newInv.pharmacist}</div>
                              </div>
                              <table style="width:100%; margin-top:18px; border-collapse: collapse; font-size: 12px;">
                                <tr style="background: #f0fdfa;">
                                  <th style="border:1px solid #cbd5e1; padding:8px; text-align:left;">Medicine</th>
                                  <th style="border:1px solid #cbd5e1; padding:8px;">Batch</th>
                                  <th style="border:1px solid #cbd5e1; padding:8px;">Expiry</th>
                                  <th style="border:1px solid #cbd5e1; padding:8px;">Qty</th>
                                  <th style="border:1px solid #cbd5e1; padding:8px; text-align:right;">Rate (₹)</th>
                                  <th style="border:1px solid #cbd5e1; padding:8px; text-align:right;">Total (₹)</th>
                                </tr>
                                ${newInv.items
                                  .map(
                                    (item) => `
                                  <tr>
                                    <td style="border:1px solid #cbd5e1; padding:8px;">${item.name}</td>
                                    <td style="border:1px solid #cbd5e1; padding:8px; text-align:center;">${item.batch}</td>
                                    <td style="border:1px solid #cbd5e1; padding:8px; text-align:center;">${item.expiry}</td>
                                    <td style="border:1px solid #cbd5e1; padding:8px; text-align:center;">${item.qty}</td>
                                    <td style="border:1px solid #cbd5e1; padding:8px; text-align:right;">₹${item.rate.toFixed(2)}</td>
                                    <td style="border:1px solid #cbd5e1; padding:8px; text-align:right;">₹${item.total.toFixed(2)}</td>
                                  </tr>`
                                  )
                                  .join('')}
                              </table>
                              <div style="margin-top: 14px; text-align: right; font-size: 13px;">
                                <p style="margin:4px 0;">Subtotal: ₹${newInv.subtotal.toFixed(2)}</p>
                                <p style="margin:4px 0;">GST (5%): ₹${newInv.tax.toFixed(2)}</p>
                                <p style="font-size: 16px; font-weight: bold; color: #0f766e; margin-top: 6px;">Grand Total: ₹${newInv.total.toFixed(2)}</p>
                              </div>
                              <p style="margin-top: 30px; text-align: center; font-size: 12px; color: #64748b;">Thank you for choosing ${CLINIC_INFO.systemName}.</p>
                            </div>`
                          );
                        }}
                        className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:text-slate-600 text-white rounded-lg text-xs font-semibold shadow-xs shrink-0"
                      >
                        {rx.status === 'Dispensed' ? 'Already Dispensed' : 'Dispense & Generate Invoice'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* REPORTS & ANALYTICS VIEW */}
        {activeTab === 'reports' && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <h2 className="text-lg font-bold text-slate-900 mb-4">
                Clinic &amp; Pharmacy Financial Reports
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6 tabular-nums">
                <div className="p-4 bg-teal-50 rounded-xl border border-teal-200">
                  <p className="text-xs font-semibold text-teal-800 uppercase">Consultation Revenue</p>
                  <p className="text-2xl font-bold text-teal-950 mt-1">
                    ₹{patients.reduce((sum, p) => sum + p.consultationFee, 0).toFixed(2)}
                  </p>
                </div>
                <div className="p-4 bg-blue-50 rounded-xl border border-blue-200">
                  <p className="text-xs font-semibold text-blue-800 uppercase">Pharmacy Sales Revenue</p>
                  <p className="text-2xl font-bold text-blue-950 mt-1">
                    ₹{invoices.reduce((acc, inv) => acc + inv.total, 0).toFixed(2)}
                  </p>
                </div>
                <div className="p-4 bg-purple-50 rounded-xl border border-purple-200">
                  <p className="text-xs font-semibold text-purple-800 uppercase">Total Invoices Issued</p>
                  <p className="text-2xl font-bold text-purple-950 mt-1">{invoices.length}</p>
                </div>
              </div>

              <div className="flex justify-between items-center mb-3">
                <h3 className="text-sm font-bold text-slate-800">Generated Invoices History</h3>
                <button
                  type="button"
                  onClick={() => {
                    const csv = [
                      'Invoice ID,Patient Name,Date,Total (INR)',
                      ...invoices.map((i) => `${i.id},"${i.patientName}",${i.date},${i.total.toFixed(2)}`),
                    ].join('\n');
                    const blob = new Blob([csv], { type: 'text/csv' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'somanath_medicore_sales_report.csv';
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" /> Export CSV
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-600 tabular-nums">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-700 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="p-3">Invoice ID</th>
                      <th className="p-3">Patient</th>
                      <th className="p-3">Date</th>
                      <th className="p-3">Pharmacist</th>
                      <th className="p-3">Total Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {invoices.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-xs text-slate-500">
                          No pharmacy invoices generated yet. Dispense a prescription to record sales.
                        </td>
                      </tr>
                    ) : (
                      invoices.map((inv) => (
                        <tr key={inv.id} className="hover:bg-slate-50">
                          <td className="p-3 font-semibold text-teal-700">{inv.id}</td>
                          <td className="p-3 font-medium text-slate-900">
                            {inv.patientName} ({inv.patientId})
                          </td>
                          <td className="p-3">{inv.date}</td>
                          <td className="p-3">{inv.pharmacist}</td>
                          <td className="p-3 font-bold text-slate-900">₹{inv.total.toFixed(2)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* USER AUDIT VIEW */}
        {activeTab === 'users' && (
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-4">
              System Audit Logs &amp; Security Events
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 text-xs uppercase text-slate-700 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Log ID</th>
                    <th className="p-3">Time (IST)</th>
                    <th className="p-3">User / Actor</th>
                    <th className="p-3">Action Recorded</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="p-3 font-mono text-slate-500 text-xs">{log.id}</td>
                      <td className="p-3 tabular-nums">{log.time}</td>
                      <td className="p-3 font-medium text-teal-700">{log.user}</td>
                      <td className="p-3 text-slate-900">{log.action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* MODALS */}
      <AddMedicineModal
        isOpen={showAddMedicineModal}
        onClose={() => setShowAddMedicineModal(false)}
        medicines={medicines}
        initialBarcode={addMedInitialBarcode}
        prefillMedicine={addMedPrefill}
        onOpenScanner={() => {
          setShowAddMedicineModal(false);
          setScannerMode('inventory');
          setShowScannerModal(true);
        }}
        onSaveMedicine={handleSaveMedicineStock}
      />

      <CameraBarcodeScannerModal
        isOpen={showScannerModal}
        onClose={() => setShowScannerModal(false)}
        medicines={medicines}
        mode={scannerMode}
        onProceedToAddStock={handleScannerProceedToStock}
        onSelectForDispensing={(res) => {
          setShowScannerModal(false);
          showToast(
            'success',
            `Verified ${res.medicine.name}`,
            `Batch #${res.batch?.batchNumber ?? 'N/A'} (Exp: ${
              res.batch ? formatDateDDMMYYYY(res.batch.expiry) : 'Verify Pack'
            }) ready for dispensing.`
          );
        }}
      />

      <AiAssistantModal
        isOpen={showAiModal}
        onClose={() => setShowAiModal(false)}
        clinicContext={clinicAiContext}
      />

      {/* DOCUMENT VIEWER & PRINT MODAL */}
      {showDocModal && documentContent && (
        <div
          className="fixed inset-0 bg-slate-950/70 flex items-center justify-center z-50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-center pb-4 border-b border-slate-200 gap-2">
              <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {documentContent.title}
              </h3>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 bg-teal-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-teal-800"
                >
                  <Printer className="w-4 h-4" /> Print / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setShowDocModal(false)}
                  aria-label="Close document preview"
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div
              className="flex-1 overflow-y-auto p-4 my-2 bg-slate-50 rounded-xl"
              dangerouslySetInnerHTML={{ __html: documentContent.html }}
            />
          </div>
        </div>
      )}

      {/* MOBILE APP / APK MODAL */}
      {showApkModal && (
        <div
          className="fixed inset-0 bg-slate-950/70 flex items-center justify-center z-50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-teal-700" /> Install Android App / PWA
              </h3>
              <button
                type="button"
                onClick={() => setShowApkModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4 text-sm text-slate-600">
              <p>
                {CLINIC_INFO.systemName} is configured as a Progressive Web App (PWA) for Android and iOS.
              </p>
              <div className="bg-teal-50 p-4 rounded-xl border border-teal-100 space-y-2">
                <p className="font-semibold text-teal-900 text-xs">Installation Steps:</p>
                <ol className="list-decimal list-inside space-y-1 text-teal-800 text-xs">
                  <li>Open this URL in Chrome on your Android phone or tablet.</li>
                  <li>Tap the 3-dot browser menu and select &ldquo;Install App&rdquo;.</li>
                  <li>Use the standalone icon for full-screen clinic and camera scanner access.</li>
                </ol>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowApkModal(false);
                  showToast('info', 'PWA Install Guide', 'Use Chrome menu → "Install App" on your mobile device.');
                }}
                className="w-full py-2.5 bg-teal-700 text-white rounded-lg font-semibold hover:bg-teal-800"
              >
                Close Guide
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
