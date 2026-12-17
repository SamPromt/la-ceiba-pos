import React, { useRef, useState } from 'react';
import { Sparkles, Mic, MicOff, Send, X, Check, ShoppingCart, Receipt } from 'lucide-react';
import type { CarlaAction, Producto } from '../../core/types/index.ts';
import { api } from '../../core/api/apiClient.ts';
import { formatCOP } from './carlaNlp.ts';

interface CarlaAssistantProps {
  onAddItemsToCart: (items: Array<{ producto: Producto; cantidad: number }>) => void;
  onActionExecuted: () => void;
}

const EXAMPLE_PROMPTS = [
  'Anota dos gaseosas Coca-Cola a la venta',
  'Vende un pan y un jugo por Nequi',
  'Registra un gasto de 15.000 en bolsas',
  '¿Qué productos están por agotarse?',
  '¿Cuánto hemos vendido hoy en Nequi?',
];

export const CarlaAssistant: React.FC<CarlaAssistantProps> = ({
  onAddItemsToCart,
  onActionExecuted,
}) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [lastAction, setLastAction] = useState<CarlaAction | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const handleInterpret = async (textToRun?: string) => {
    const query = (textToRun ?? input).trim();
    if (!query) return;
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await api.interpretCarla(query);
      setLastAction(res);
      if (textToRun) setInput(textToRun);
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : 'Error consultando a Carla');
    } finally {
      setLoading(false);
    }
  };

  const toggleVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setStatusMsg('Tu navegador no soporta dictado por voz. Escribe el comando abajo.');
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = 'es-CO';
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput(transcript);
        handleInterpret(transcript);
      }
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => {
      setListening(false);
      setStatusMsg('No pude escuchar el micrófono. Verifica permisos o escribe tu comando.');
    };

    recognitionRef.current = recognition;
    setListening(true);
    setStatusMsg(null);
    recognition.start();
  };

  const handleConfirmAction = async () => {
    if (!lastAction) return;
    setExecuting(true);
    try {
      if (lastAction.intent === 'add_to_cart' && lastAction.items) {
        onAddItemsToCart(lastAction.items);
        setStatusMsg('¡Productos agregados al carrito!');
        setLastAction(null);
        setInput('');
      } else if (lastAction.intent === 'quick_sale' && lastAction.items) {
        const res = await api.createVenta({
          items: lastAction.items.map((i) => ({ producto_id: i.producto.id, cantidad: i.cantidad })),
          metodo_pago_codigo: lastAction.metodo_pago_codigo || 'efectivo',
          origen: 'carla',
          notas: `Registrado por Carla: "${input}"`,
        });
        setStatusMsg(`¡Venta #${res.id} registrada por ${formatCOP(res.total)}!`);
        setLastAction(null);
        setInput('');
        onActionExecuted();
      } else if (lastAction.intent === 'register_expense' && lastAction.expense) {
        await api.createGasto({
          concepto: lastAction.expense.concepto,
          categoria: lastAction.expense.categoria,
          monto: lastAction.expense.monto,
          metodo_pago_codigo: lastAction.expense.metodo_pago_codigo,
          origen: 'carla',
          notas: `Registrado por Carla: "${input}"`,
        });
        setStatusMsg(`¡Gasto de ${formatCOP(lastAction.expense.monto)} registrado!`);
        setLastAction(null);
        setInput('');
        onActionExecuted();
      }
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : 'Error ejecutando acción');
    } finally {
      setExecuting(false);
    }
  };

  return (
    <>
      {/* Floating Glassmorphism Button */}
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label="Abrir asistente Carla"
        className="fixed bottom-20 right-4 lg:bottom-6 lg:right-6 z-40 flex items-center gap-2.5 px-4 py-3 rounded-full glass-emerald text-white font-extrabold text-sm shadow-xl hover:scale-105 active:scale-95 transition-all cursor-pointer"
      >
        <Sparkles className="w-5 h-5 animate-pulse" />
        <span>Carla IA</span>
      </button>

      {/* Glass Panel Drawer */}
      {open && (
        <div className="fixed bottom-36 right-3 left-3 sm:left-auto sm:w-[410px] lg:bottom-22 lg:right-6 z-50 glass-panel bg-white/88 rounded-3xl p-4 shadow-2xl border border-emerald-300/60 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl glass-emerald text-white flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-emerald-950">Carla · Asistente IA Offline</h3>
                <p className="text-[11px] text-emerald-700 font-medium">Habla o escribe · 100% local sin internet</p>
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-xl hover:bg-emerald-900/10 text-emerald-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Examples */}
          <div className="flex flex-wrap gap-1.5">
            {EXAMPLE_PROMPTS.map((ex) => (
              <button
                key={ex}
                onClick={() => handleInterpret(ex)}
                className="text-[11px] px-2.5 py-1 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-900 font-semibold transition-colors cursor-pointer text-left"
              >
                “{ex}”
              </button>
            ))}
          </div>

          {/* Carla Response Card */}
          {lastAction && (
            <div className="bg-emerald-50/90 border border-emerald-400/40 rounded-2xl p-3 space-y-2.5">
              <p className="text-xs font-semibold text-emerald-950 whitespace-pre-line leading-relaxed">
                {lastAction.reply}
              </p>

              {(lastAction.intent === 'add_to_cart' ||
                lastAction.intent === 'quick_sale' ||
                lastAction.intent === 'register_expense') && (
                <div className="flex items-center gap-2">
                  <button
                    disabled={executing}
                    onClick={handleConfirmAction}
                    className="flex-1 py-2 px-3 rounded-xl glass-emerald text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {lastAction.intent === 'register_expense' ? (
                      <Receipt className="w-3.5 h-3.5" />
                    ) : lastAction.intent === 'add_to_cart' ? (
                      <ShoppingCart className="w-3.5 h-3.5" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    {executing
                      ? 'Procesando...'
                      : lastAction.intent === 'add_to_cart'
                      ? 'Agregar al carrito'
                      : lastAction.intent === 'quick_sale'
                      ? 'Confirmar Venta'
                      : 'Confirmar Gasto'}
                  </button>
                  <button
                    onClick={() => setLastAction(null)}
                    className="px-3 py-2 rounded-xl bg-white/80 text-emerald-900 text-xs font-bold cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>
          )}

          {statusMsg && (
            <p className="text-xs font-bold text-emerald-800 bg-emerald-500/15 rounded-xl px-3 py-2">{statusMsg}</p>
          )}

          {/* Voice + Text Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleInterpret();
            }}
            className="flex items-center gap-2"
          >
            <button
              type="button"
              onClick={toggleVoice}
              title={listening ? 'Detener micrófono' : 'Hablar con Carla'}
              className={`p-2.5 rounded-2xl transition-all cursor-pointer shrink-0 ${
                listening
                  ? 'bg-rose-500 text-white animate-pulse'
                  : 'bg-emerald-950/90 text-emerald-200 hover:bg-emerald-950'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? 'Escuchando...' : 'Ej. Carla, vende 2 Coca-Cola por Nequi'}
              className="flex-1 glass-input rounded-2xl px-3 py-2.5 text-xs font-medium text-emerald-950"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="p-2.5 rounded-2xl glass-emerald text-white disabled:opacity-45 cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
