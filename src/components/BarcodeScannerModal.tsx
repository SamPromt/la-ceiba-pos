import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, X, Keyboard, CheckCircle2 } from 'lucide-react';

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}

const BARCODE_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.QR_CODE,
];

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  open,
  onClose,
  onDetected,
}) => {
  const [manualCode, setManualCode] = useState('');
  const [camError, setCamError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('Iniciando cámara...');
  const hostRef = useRef<HTMLDivElement | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handledRef = useRef(false);
  const onDetectedRef = useRef(onDetected);

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  const safeStopScanner = async () => {
    const sc = scannerRef.current;
    scannerRef.current = null;
    if (!sc) return;
    try {
      const state = sc.getState?.();
      // 2 = SCANNING, 3 = PAUSED
      if (state === 2 || state === 3) {
        await sc.stop();
      }
    } catch {
      // ignore if already stopped
    }
    try {
      sc.clear();
    } catch {
      // ignore DOM clear errors
    }
  };

  useEffect(() => {
    if (!open) return;

    handledRef.current = false;
    setCamError(null);
    setStatusMsg('Iniciando cámara...');

    let cancelled = false;
    const host = hostRef.current;
    if (!host) return;

    // Create an isolated unmanaged DOM node for html5-qrcode so React never conflicts on unmount
    host.innerHTML = '';
    const readerEl = document.createElement('div');
    const readerId = `ceiba-qr-${Date.now()}`;
    readerEl.id = readerId;
    readerEl.style.width = '100%';
    host.appendChild(readerEl);

    const startCamera = async () => {
      try {
        if (cancelled) return;
        const scanner = new Html5Qrcode(readerId, {
          formatsToSupport: BARCODE_FORMATS,
          verbose: false,
        });
        scannerRef.current = scanner;

        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 250, height: 130 },
            aspectRatio: 1.5,
          },
          async (decodedText) => {
            if (handledRef.current || cancelled) return;
            const cleanCode = decodedText.trim();
            if (!cleanCode) return;

            handledRef.current = true;
            setStatusMsg(`¡Código detectado: ${cleanCode}!`);

            // CRITICAL: Fully stop camera & release DOM BEFORE notifying parent to close modal
            await safeStopScanner();
            if (!cancelled) {
              onDetectedRef.current(cleanCode);
            }
          },
          () => {
            // frame without barcode — normal
          }
        );

        if (!cancelled) {
          setStatusMsg('Apunta la cámara al código de barras...');
        }
      } catch {
        if (!cancelled) {
          setStatusMsg('');
          setCamError(
            'No se pudo abrir la cámara aquí (en celular requiere enlace HTTPS del Acceso Remoto o permisos de cámara). Puedes escribir o escanear el código abajo.'
          );
        }
      }
    };

    const timer = setTimeout(startCamera, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      void safeStopScanner().finally(() => {
        if (host) {
          try {
            host.innerHTML = '';
          } catch {
            // ignore
          }
        }
      });
    };
  }, [open]);

  if (!open) return null;

  const handleClose = async () => {
    handledRef.current = true;
    await safeStopScanner();
    onClose();
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = manualCode.trim();
    if (!code) return;
    handledRef.current = true;
    setManualCode('');
    await safeStopScanner();
    onDetectedRef.current(code);
  };

  return (
    <div className="fixed inset-0 z-50 bg-emerald-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="glass-panel bg-white/95 rounded-3xl p-5 w-full max-w-md space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-extrabold text-emerald-950 flex items-center gap-2">
            <Camera className="w-5 h-5 text-emerald-600" />
            Escáner de Código de Barras
          </h3>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-xl hover:bg-emerald-900/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Unmanaged container for html5-qrcode */}
        <div className="relative rounded-2xl overflow-hidden bg-emerald-950/90 min-h-[210px] flex items-center justify-center">
          <div ref={hostRef} className="w-full" />
        </div>

        {statusMsg && !camError && (
          <p className="text-xs font-bold text-emerald-800 flex items-center justify-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            {statusMsg}
          </p>
        )}

        {camError && (
          <p className="text-xs font-semibold text-amber-900 bg-amber-500/15 border border-amber-400/40 rounded-xl p-2.5">
            {camError}
          </p>
        )}

        <form onSubmit={handleManualSubmit} className="space-y-2 pt-2 border-t border-emerald-900/10">
          <label className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
            <Keyboard className="w-3.5 h-3.5" />
            O ingresa / prueba un código de barras manualmente:
          </label>
          <div className="flex gap-2">
            <input
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Ej. 7702535010012 o código nuevo"
              className="flex-1 glass-input rounded-xl px-3 py-2 text-sm font-mono"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl glass-emerald text-white text-xs font-bold cursor-pointer"
            >
              Registrar / Buscar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
