import React, { useState } from 'react';
import { Plus, Trash2, Pill } from 'lucide-react';
import type {
  DosageForm,
  FoodTiming,
  Medicine,
  PrescriptionItem,
  TimingSchedule,
} from '../types/clinic';
import {
  DOSAGE_FORMS,
  FOOD_TIMINGS,
  TIMING_SCHEDULES,
  estimatePrescriptionQuantity,
  getDefaultDosageForForm,
} from '../utils/clinicLogic';

interface PrescriptionBuilderProps {
  medicines: Medicine[];
  items: PrescriptionItem[];
  onChange: (items: PrescriptionItem[]) => void;
}

const DURATION_OPTIONS = ['3 days', '5 days', '7 days', '10 days', '14 days', '30 days'];

export const PrescriptionBuilder: React.FC<PrescriptionBuilderProps> = ({
  medicines,
  items,
  onChange,
}) => {
  const [selectedCatalogMed, setSelectedCatalogMed] = useState<string>(medicines[0]?.name || '');
  const [customMedicineName, setCustomMedicineName] = useState<string>('');
  const [dosageForm, setDosageForm] = useState<DosageForm>(medicines[0]?.dosageForm || 'Tablet');
  const [dosage, setDosage] = useState<string>(getDefaultDosageForForm(medicines[0]?.dosageForm || 'Tablet'));
  const [timingSchedule, setTimingSchedule] = useState<TimingSchedule>(
    'Morning – Afternoon – Night (M-A-N)'
  );
  const [foodTiming, setFoodTiming] = useState<FoodTiming>('After Food');
  const [duration, setDuration] = useState<string>('5 days');
  const [quantity, setQuantity] = useState<number>(
    estimatePrescriptionQuantity('Morning – Afternoon – Night (M-A-N)', '5 days', 'Tablet')
  );
  const [instructions, setInstructions] = useState<string>('');
  const [formError, setFormError] = useState<string>('');

  const handleCatalogChange = (medName: string) => {
    setSelectedCatalogMed(medName);
    if (medName === '__custom__') {
      return;
    }
    const found = medicines.find((m) => m.name === medName);
    if (found) {
      setDosageForm(found.dosageForm);
      setDosage(getDefaultDosageForForm(found.dosageForm));
      setQuantity(estimatePrescriptionQuantity(timingSchedule, duration, found.dosageForm));
    }
  };

  const handleDosageFormChange = (nextForm: DosageForm) => {
    setDosageForm(nextForm);
    setDosage(getDefaultDosageForForm(nextForm));
    setQuantity(estimatePrescriptionQuantity(timingSchedule, duration, nextForm));
  };

  const handleTimingChange = (nextSchedule: TimingSchedule) => {
    setTimingSchedule(nextSchedule);
    setQuantity(estimatePrescriptionQuantity(nextSchedule, duration, dosageForm));
  };

  const handleDurationChange = (nextDuration: string) => {
    setDuration(nextDuration);
    setQuantity(estimatePrescriptionQuantity(timingSchedule, nextDuration, dosageForm));
  };

  const handleAddItem = () => {
    const finalName =
      selectedCatalogMed === '__custom__' ? customMedicineName.trim() : selectedCatalogMed.trim();

    if (!finalName) {
      setFormError('Please select a medicine or enter a custom medicine name.');
      return;
    }
    if (!dosage.trim()) {
      setFormError('Please specify the dosage (e.g. 1 tablet or 5 mL).');
      return;
    }

    const newItem: PrescriptionItem = {
      medicineName: finalName,
      dosageForm,
      dosage: dosage.trim(),
      timingSchedule,
      foodTiming,
      duration: duration.trim() || '5 days',
      quantity: Math.max(1, Number(quantity) || 1),
      instructions: instructions.trim() || undefined,
    };

    onChange([...items, newItem]);
    setFormError('');
    setInstructions('');
    if (selectedCatalogMed === '__custom__') {
      setCustomMedicineName('');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
          <Pill className="w-4 h-4 text-teal-600" /> Prescribe Medicines to Patient
        </h4>
        <span className="text-xs text-slate-500">
          {items.length} medicine{items.length === 1 ? '' : 's'} added
        </span>
      </div>

      {/* Prescription Item Form */}
      <div className="bg-teal-50/60 p-4 rounded-xl border border-teal-200 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor="rx-med-select" className="block text-xs font-semibold text-slate-700 mb-1">
              Medicine (from Pharmacy Stock or Custom)
            </label>
            <select
              id="rx-med-select"
              value={selectedCatalogMed}
              onChange={(e) => handleCatalogChange(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            >
              {medicines.map((m) => (
                <option key={m.id} value={m.name}>
                  {m.name} ({m.dosageForm}) — Stock: {m.stock}
                </option>
              ))}
              <option value="__custom__">+ Enter Custom Medicine Name...</option>
            </select>
          </div>

          {selectedCatalogMed === '__custom__' && (
            <div className="sm:col-span-2">
              <label
                htmlFor="rx-custom-med"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Custom Medicine Name &amp; Strength
              </label>
              <input
                id="rx-custom-med"
                type="text"
                value={customMedicineName}
                onChange={(e) => setCustomMedicineName(e.target.value)}
                placeholder="e.g. Budecort Inhaler 200mcg or ORS Liquid"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              />
            </div>
          )}

          <div>
            <label htmlFor="rx-form-select" className="block text-xs font-semibold text-slate-700 mb-1">
              Dosage Form
            </label>
            <select
              id="rx-form-select"
              value={dosageForm}
              onChange={(e) => handleDosageFormChange(e.target.value as DosageForm)}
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
            <label htmlFor="rx-dosage-input" className="block text-xs font-semibold text-slate-700 mb-1">
              Dosage {dosageForm === 'Syrup' || dosageForm === 'Liquid' ? '(mL)' : ''}
            </label>
            <input
              id="rx-dosage-input"
              type="text"
              value={dosage}
              onChange={(e) => setDosage(e.target.value)}
              placeholder={getDefaultDosageForForm(dosageForm)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            />
          </div>
        </div>

        {/* Complete Timing / Schedule Selection (All 8 Combinations) */}
        <div>
          <span className="block text-xs font-semibold text-slate-700 mb-1.5">
            Timing / Daily Schedule
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {TIMING_SCHEDULES.map((schedule) => {
              const active = timingSchedule === schedule;
              return (
                <button
                  key={schedule}
                  type="button"
                  onClick={() => handleTimingChange(schedule)}
                  className={`px-2.5 py-2 rounded-lg text-xs font-semibold border text-left transition ${
                    active
                      ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-teal-400 hover:bg-teal-50'
                  }`}
                >
                  {schedule}
                </button>
              );
            })}
          </div>
        </div>

        {/* Food Timing, Duration, Quantity, Instructions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label htmlFor="rx-food-select" className="block text-xs font-semibold text-slate-700 mb-1">
              Food Timing
            </label>
            <select
              id="rx-food-select"
              value={foodTiming}
              onChange={(e) => setFoodTiming(e.target.value as FoodTiming)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            >
              {FOOD_TIMINGS.map((ft) => (
                <option key={ft} value={ft}>
                  {ft}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rx-duration-select" className="block text-xs font-semibold text-slate-700 mb-1">
              Duration
            </label>
            <select
              id="rx-duration-select"
              value={duration}
              onChange={(e) => handleDurationChange(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            >
              {DURATION_OPTIONS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rx-qty-input" className="block text-xs font-semibold text-slate-700 mb-1">
              Dispense Qty
            </label>
            <input
              id="rx-qty-input"
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="rx-instructions-input"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Special Instructions (Optional)
            </label>
            <input
              id="rx-instructions-input"
              type="text"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="e.g. Shake well before use / Rinse mouth after inhaler"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            />
          </div>
        </div>

        {formError && <p className="text-xs text-red-600 font-medium">{formError}</p>}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleAddItem}
            className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold shadow-xs inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add to Prescription
          </button>
        </div>
      </div>

      {/* Prescribed Medicines Table/List */}
      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2.5">
        {items.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-4">
            No medicines added yet. Use the form above to add tablets, syrups, liquids, drops, inhalers, or injections.
          </p>
        ) : (
          items.map((item, idx) => (
            <div
              key={`${item.medicineName}-${idx}`}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white p-3.5 rounded-lg border border-slate-200"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900 text-sm">{item.medicineName}</span>
                  <span className="px-2 py-0.5 bg-teal-50 text-teal-800 border border-teal-200 rounded text-[11px] font-semibold">
                    {item.dosageForm}
                  </span>
                  <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[11px] font-semibold tabular-nums">
                    Qty: {item.quantity}
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  <strong>{item.dosage}</strong> • {item.timingSchedule} •{' '}
                  <span className="text-teal-700 font-medium">{item.foodTiming}</span> •{' '}
                  {item.duration}
                </p>
                {item.instructions && (
                  <p className="text-xs text-slate-500 italic">Note: {item.instructions}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                className="self-end sm:self-center px-2.5 py-1.5 text-red-600 hover:bg-red-50 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
