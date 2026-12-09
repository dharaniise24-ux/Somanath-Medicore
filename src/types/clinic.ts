export type Role = 'receptionist' | 'doctor' | 'pharmacist' | 'admin';

export interface User {
  id: string;
  name: string;
  role: Role;
  username: string;
}

export interface Patient {
  id: string;
  name: string;
  age: number;
  gender: string;
  phone: string;
  address: string;
  doctor: string;
  consultationFee: number;
  paid: boolean;
  registrationDate: string;
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  doctor: string;
  date: string; // YYYY-MM-DD
  time: string;
  status: 'Scheduled' | 'Confirmed' | 'Completed' | 'Cancelled';
}

export interface QueueEntry {
  id: string;
  token: number;
  patientId: string;
  patientName: string;
  doctor: string;
  status: 'Waiting' | 'In Consultation' | 'Completed' | 'Cancelled';
  arrivalTime: string;
}

export type DosageForm =
  | 'Tablet'
  | 'Capsule'
  | 'Syrup'
  | 'Liquid'
  | 'Drops'
  | 'Ointment/Cream'
  | 'Inhaler'
  | 'Injection';

export type TimingSchedule =
  | 'Morning'
  | 'Afternoon'
  | 'Night'
  | 'Morning – Afternoon (M-A)'
  | 'Afternoon – Night (A-N)'
  | 'Night – Morning (N-M)'
  | 'Morning – Afternoon – Night (M-A-N)'
  | 'As Needed / SOS';

export type FoodTiming =
  | 'Before Food'
  | 'After Food'
  | 'With Food'
  | 'Any Time';

export interface MedicineBatch {
  batchId: string;
  batchNumber: string;
  expiry: string; // YYYY-MM-DD
  qty: number;
  purchasePrice?: number;
  mrp?: number;
  sellingPrice?: number;
  supplier?: string;
}

export interface Medicine {
  id: string;
  barcode: string;
  name: string;
  genericName: string;
  brand: string;
  strength: string;
  dosageForm: DosageForm;
  purchasePrice: number;
  mrp: number;
  sellingPrice: number;
  stock: number;
  reorderLevel: number;
  supplier: string;
  batches: MedicineBatch[];
}

export interface AddMedicineInput {
  existingMedicineId?: string;
  barcode: string;
  name: string;
  genericName: string;
  brand: string;
  strength: string;
  dosageForm: DosageForm;
  batchNumber: string;
  expiry: string; // YYYY-MM-DD
  purchasePrice: number;
  mrp: number;
  sellingPrice: number;
  stockQuantity: number;
  reorderLevel: number;
  supplier: string;
}

export interface PrescriptionItem {
  medicineName: string;
  dosageForm: DosageForm;
  dosage: string;
  timingSchedule: TimingSchedule;
  foodTiming: FoodTiming;
  duration: string;
  quantity: number;
  instructions?: string;
}

export interface Prescription {
  id: string;
  patientId: string;
  patientName: string;
  age: number;
  gender: string;
  doctor: string;
  date: string; // YYYY-MM-DD or DD-MM-YYYY
  vitals: {
    bp: string;
    temp: string;
    grbs: string;
    weight: string;
    bmi: string;
  };
  symptoms: string[];
  notes: string;
  items: PrescriptionItem[];
  status: 'Pending' | 'Dispensed';
}

export interface ConsultVitals {
  bp: string;
  temp: string;
  grbs: string;
  weight: string;
  bmi: string;
}

/**
 * A consultation draft. The receptionist creates one when registering a patient;
 * the doctor opens it, edits vitals / symptoms / notes / medicines, saves it as a
 * draft again or finalises it into a Prescription (status becomes 'Finalized').
 */
export interface ConsultationDraft {
  id: string; // DR-501, DR-502, ...
  patientId: string;
  createdBy: string; // receptionist who registered the patient
  createdAt: string; // DD-MM-YYYY HH:MM
  updatedAt: string; // DD-MM-YYYY HH:MM
  status: 'Draft' | 'Finalized';
  vitals: ConsultVitals;
  symptoms: string[];
  notes: string;
  items: PrescriptionItem[];
  prescriptionId?: string; // set once finalised
}

export interface InvoiceItem {
  name: string;
  batch: string;
  expiry: string;
  qty: number;
  rate: number;
  total: number;
}

export interface Invoice {
  id: string;
  prescriptionId: string;
  patientName: string;
  patientId: string;
  date: string;
  items: InvoiceItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paymentMethod: string;
  pharmacist: string;
}

export interface AuditLog {
  id: string;
  time: string;
  user: string;
  action: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  source?: 'gemini' | 'fallback';
  notice?: string;
  timestamp: string;
}

export interface ClinicAiContext {
  role: Role;
  userName: string;
  patientCount: number;
  queueCount: number;
  pendingPrescriptionsCount: number;
  totalMedicinesCount: number;
  lowStockMedicines: Array<{
    name: string;
    stock: number;
    reorderLevel: number;
    supplier: string;
  }>;
  expiringBatches: Array<{
    medicineName: string;
    batchNumber: string;
    expiry: string;
    qty: number;
    status: 'expired' | 'near-expiry';
  }>;
  pendingPrescriptions: Array<{
    id: string;
    patientName: string;
    doctor: string;
    itemCount: number;
  }>;
}
