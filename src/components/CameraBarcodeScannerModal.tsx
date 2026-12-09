import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  AlertTriangle,
  ScanBarcode,
  X,
  Plus,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import type { Medicine } from '../types/clinic';
import {
  findMedicineByCode,
  formatDateDDMMYYYY,
  getExpiryStatus,
  type BarcodeLookupResult,
} from '../utils/clinicLogic';

interface CameraBarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  medicines: Medicine[];
  mode: 'inventory' | 'dispensing';
  onProceedToAddStock: (scannedCode: string, matched?: BarcodeLookupResult | null) => void;
  onSelectForDispensing?: (result: BarcodeLookupResult) => void;
}

const SAMPLE_CODES = [
  { label: 'Paracetamol Barcode', code: '8901234560011' },
  { label: 'Paracetamol Batch', code: 'PCM2401' },
  { label: 'Amoxicillin Batch', code: 'AMX991' },
  { label: 'Cough Syrup Batch', code: 'ASC551' },
  { label: 'New Barcode (Demo)', code: '8901234567890' },
];

export const CameraBarcodeScannerModal: React.FC<CameraBarcodeScannerModalProps> = ({
  isOpen,
  onClose,
  medicines,
  mode,
  onProceedToAddStock,
  onSelectForDispensing,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const zxingControlsRef = useRef<{ stop: () => void } | null>(null);
  const isMountedRef = useRef<boolean>(false);

  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'active' | 'unavailable'>('idle');
  const [cameraMessage, setCameraMessage] = useState<string>('');
  const [manualCode, setManualCode] = useState<string>('');
  const [scannedCode, setScannedCode] = useState<string>('');
  const [lookupResult, setLookupResult] = useState<BarcodeLookupResult | null>(null);
  const [hasSearched, setHasSearched] = useState<boolean>(false);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (zxingControlsRef.current) {
      try {
        zxingControlsRef.current.stop();
      } catch {
        // ignore stop errors
      }
      zxingControlsRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      } catch {
        // ignore
      }
    }
  }, []);

  const handleCodeDetected = useCallback(
    (code: string) => {
      const cleaned = code.trim();
      if (!cleaned) return;
      setScannedCode(cleaned);
      setManualCode(cleaned);
      const match = findMedicineByCode(medicines, cleaned);
      setLookupResult(match);
      setHasSearched(true);
      stopCamera();
      setCameraState('idle');
    },
    [medicines, stopCamera]
  );

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraState('starting');
    setCameraMessage('');

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraState('unavailable');
      setCameraMessage(
        'Live camera API is unavailable in this browser or preview frame. Enter or paste the barcode/batch code below.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      if (!isMountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((t) => t.stop());
        setCameraState('unavailable');
        return;
      }

      video.srcObject = stream;
      video.setAttribute('playsinline', 'true');
      await video.play();
      setCameraState('active');

      // Prefer native BarcodeDetector when available
      const NativeBarcodeDetector = (window as unknown as { BarcodeDetector?: any }).BarcodeDetector;
      if (typeof NativeBarcodeDetector === 'function') {
        try {
          const detector = new NativeBarcodeDetector({
            formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'qr_code', 'data_matrix'],
          });
          setCameraMessage('Camera active (Native Barcode Detector). Align medicine barcode inside the frame.');

          const tick = async () => {
            if (!isMountedRef.current || !streamRef.current || !videoRef.current) return;
            try {
              if (videoRef.current.readyState >= 2) {
                const detected = await detector.detect(videoRef.current);
                if (detected && detected.length > 0 && detected[0].rawValue) {
                  handleCodeDetected(String(detected[0].rawValue));
                  return;
                }
              }
            } catch {
              // ignore transient frame decode errors
            }
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
          return;
        } catch {
          // Fall through to ZXing
        }
      }

      // ZXing fallback decoder over live stream
      setCameraMessage('Camera active (ZXing Barcode Scanner). Hold medicine pack steady in frame.');
      const reader = new BrowserMultiFormatReader();
      const controls = await reader.decodeFromStream(stream, video, (result) => {
        if (result && result.getText()) {
          handleCodeDetected(result.getText());
        }
      });
      zxingControlsRef.current = controls;
    } catch (err: any) {
      stopCamera();
      setCameraState('unavailable');
      const reason =
        err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
          ? 'Camera permission was denied.'
          : err?.name === 'NotFoundError'
          ? 'No camera hardware was detected on this device.'
          : 'Camera could not be opened in this preview/iframe environment.';
      setCameraMessage(`${reason} You can enter or scan with a USB/manual barcode code below.`);
    }
  }, [handleCodeDetected, stopCamera]);

  useEffect(() => {
    isMountedRef.current = true;
    if (isOpen) {
      setScannedCode('');
      setManualCode('');
      setLookupResult(null);
      setHasSearched(false);
      setCameraState('idle');
      setCameraMessage('');
    } else {
      stopCamera();
    }
    return () => {
      isMountedRef.current = false;
      stopCamera();
    };
  }, [isOpen, stopCamera]);

  if (!isOpen) return null;

  const handleManualLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    handleCodeDetected(manualCode);
  };

  const handleClose = () => {
    stopCamera();
    onClose();
  };

  const matchedExpiryStatus = lookupResult?.batch
    ? getExpiryStatus(lookupResult.batch.expiry)
    : null;

  return (
    <div
      className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center z-50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-modal-title"
    >
      <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 bg-teal-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-white/10 rounded-lg">
              <ScanBarcode className="w-5 h-5 text-teal-200" />
            </div>
            <div>
              <h3 id="scanner-modal-title" className="text-base font-bold leading-tight">
                {mode === 'inventory'
                  ? 'Camera Barcode Scanner — Stock Entry'
                  : 'Camera Barcode & Batch Scanner'}
              </h3>
              <p className="text-xs text-teal-200">
                Live camera scan with manual barcode/batch fallback
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close barcode scanner"
            className="p-1.5 rounded-lg text-teal-100 hover:bg-white/10 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto">
          {/* Safety Verification Banner */}
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs text-amber-900">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p>
              <strong>Batch Verification Notice:</strong> A barcode identifies the product or batch code.
              Always verify the printed <strong>Batch Number</strong> and{' '}
              <strong>Expiry Date (DD-MM-YYYY)</strong> on the physical strip/box before saving stock or dispensing.
            </p>
          </div>

          {/* Camera Viewport */}
          <div className="rounded-xl border border-slate-200 bg-slate-900 overflow-hidden relative">
            <video
              ref={videoRef}
              muted
              playsInline
              className={`w-full h-52 object-cover ${cameraState === 'active' ? 'block' : 'hidden'}`}
            />

            {cameraState === 'active' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-56 h-28 border-2 border-teal-400 rounded-lg shadow-[0_0_0_9999px_rgba(15,23,42,0.45)] flex items-end justify-center pb-1.5">
                  <span className="text-[11px] font-semibold text-teal-200 bg-slate-950/70 px-2 py-0.5 rounded">
                    Align barcode inside box
                  </span>
                </div>
              </div>
            )}

            {cameraState !== 'active' && (
              <div className="h-44 flex flex-col items-center justify-center text-center px-6 text-slate-300">
                {cameraState === 'unavailable' ? (
                  <CameraOff className="w-9 h-9 text-amber-400 mb-2" />
                ) : (
                  <Camera className="w-9 h-9 text-teal-400 mb-2" />
                )}
                <p className="text-sm font-semibold text-white">
                  {cameraState === 'starting'
                    ? 'Requesting camera permission...'
                    : cameraState === 'unavailable'
                    ? 'Camera Unavailable — Manual Fallback Ready'
                    : 'Live Camera Barcode Scanner'}
                </p>
                <p className="text-xs text-slate-300 mt-1 max-w-md">
                  {cameraMessage ||
                    'Click "Start Live Camera" to scan EAN-13, Code 128, or QR medicine barcodes, or enter a barcode manually below.'}
                </p>
              </div>
            )}

            <div className="bg-slate-950 px-4 py-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-300 truncate">
                {cameraState === 'active'
                  ? cameraMessage || 'Scanning live video stream...'
                  : 'Camera stream stops automatically on close'}
              </span>
              {cameraState === 'active' ? (
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    setCameraState('idle');
                  }}
                  className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0"
                >
                  <CameraOff className="w-3.5 h-3.5" /> Stop Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startCamera}
                  disabled={cameraState === 'starting'}
                  className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0"
                >
                  <Camera className="w-3.5 h-3.5" />
                  {cameraState === 'starting' ? 'Starting...' : 'Start Live Camera'}
                </button>
              )}
            </div>
          </div>

          {/* Manual Barcode / Batch Code Entry */}
          <form onSubmit={handleManualLookup} className="space-y-2">
            <label
              htmlFor="manual-barcode-input"
              className="block text-xs font-semibold text-slate-700"
            >
              Manual Barcode / Batch Code Input (Fallback or USB Scanner)
            </label>
            <div className="flex gap-2">
              <input
                id="manual-barcode-input"
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Scan or type barcode (e.g. 8901234560011 or PCM2401)"
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5"
              >
                <Search className="w-3.5 h-3.5" /> Lookup
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] text-slate-500 font-medium">Quick demo codes:</span>
              {SAMPLE_CODES.map((sample) => (
                <button
                  key={sample.code}
                  type="button"
                  onClick={() => handleCodeDetected(sample.code)}
                  className="px-2 py-0.5 bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 rounded text-[11px] font-mono text-slate-700 transition"
                >
                  {sample.code}
                </button>
              ))}
            </div>
          </form>

          {/* Lookup Result */}
          {hasSearched && (
            <div className="pt-1">
              {lookupResult ? (
                <div className="p-4 rounded-xl border border-teal-200 bg-teal-50/70 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 text-teal-900">
                      <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0" />
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
                          Matched via {lookupResult.matchedBy} ({scannedCode})
                        </p>
                        <h4 className="text-base font-bold text-slate-900">
                          {lookupResult.medicine.name}
                        </h4>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 bg-white border border-teal-200 rounded-md text-xs font-semibold text-teal-800">
                      {lookupResult.medicine.dosageForm}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs bg-white p-3 rounded-lg border border-teal-100 tabular-nums">
                    <div>
                      <span className="text-slate-500 block">Barcode</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {lookupResult.medicine.barcode}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Total Stock</span>
                      <span className="font-bold text-slate-900">
                        {lookupResult.medicine.stock} units
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">MRP / Selling</span>
                      <span className="font-semibold text-slate-900">
                        ₹{lookupResult.medicine.mrp.toFixed(2)} / ₹
                        {lookupResult.medicine.sellingPrice.toFixed(2)}
                      </span>
                    </div>
                    {lookupResult.batch && (
                      <>
                        <div>
                          <span className="text-slate-500 block">Batch #</span>
                          <span className="font-mono font-semibold text-slate-900">
                            {lookupResult.batch.batchNumber}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Batch Qty</span>
                          <span className="font-semibold text-slate-900">
                            {lookupResult.batch.qty} units
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 block">Batch Expiry</span>
                          <span
                            className={`font-semibold ${
                              matchedExpiryStatus === 'expired'
                                ? 'text-red-700'
                                : matchedExpiryStatus === 'near-expiry'
                                ? 'text-amber-700'
                                : 'text-slate-900'
                            }`}
                          >
                            {formatDateDDMMYYYY(lookupResult.batch.expiry)}
                            {matchedExpiryStatus === 'expired'
                              ? ' (Expired)'
                              : matchedExpiryStatus === 'near-expiry'
                              ? ' (<6m)'
                              : ''}
                          </span>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        stopCamera();
                        onProceedToAddStock(scannedCode, lookupResult);
                      }}
                      className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs"
                    >
                      <Plus className="w-4 h-4" /> Auto-Fill & Add Stock Batch
                    </button>
                    {mode === 'dispensing' && onSelectForDispensing && (
                      <button
                        type="button"
                        onClick={() => {
                          stopCamera();
                          onSelectForDispensing(lookupResult);
                        }}
                        className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold"
                      >
                        Confirm Batch for Dispensing
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-bold text-amber-950">
                        Barcode <span className="font-mono">{scannedCode}</span> not yet in inventory
                      </h4>
                      <p className="text-xs text-amber-800 mt-0.5">
                        You can add this as a new medicine directly with batch number, expiry date,
                        pricing, and opening stock.
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        stopCamera();
                        onProceedToAddStock(scannedCode, null);
                      }}
                      className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" /> Register New Medicine with Barcode
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
