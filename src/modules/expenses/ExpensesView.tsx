import React, { useState } from 'react';
import { Receipt, PlusCircle, Wallet } from 'lucide-react';
import type { Gasto, MetodoPago } from '../../core/types/index.ts';
import { formatCOP } from '../ai-carla/carlaNlp.ts';
import { api } from '../../core/api/apiClient.ts';

interface ExpensesViewProps {
  gastos: Gasto[];
  metodosPago: MetodoPago[];
  onRefresh: () => void;
}

const CATEGORIAS_GASTO = ['Proveedores', 'Insumos', 'Servicios', 'Transporte', 'Operativo', 'Otros'];

export const ExpensesView: React.FC<ExpensesViewProps> = ({ gastos, metodosPago, onRefresh }) => {
  const [concepto, setConcepto] = useState('');
  const [monto, setMonto] = useState('');
  const [categoria, setCategoria] = useState('Proveedores');
  const [metodoCodigo, setMetodoCodigo] = useState('efectivo');
  const [notas, setNotas] = useState('');
  const [saving, setSaving] = useState(false);

  const validMethods = metodosPago.filter((m) => !['mixto', 'fiado'].includes(m.codigo));

  const totalHoy = gastos
    .filter((g) => g.created_at.slice(0, 10) === new Date().toLocaleDateString('en-CA'))
    .reduce((acc, g) => acc + g.monto, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!concepto.trim() || !monto || Number(monto) <= 0) return;
    setSaving(true);
    try {
      await api.createGasto({
        concepto: concepto.trim(),
        categoria,
        monto: Number(monto),
        metodo_pago_codigo: metodoCodigo,
        origen: window.innerWidth < 1024 ? 'movil' : 'pc',
        notas: notas.trim(),
      });
      setConcepto('');
      setMonto('');
      setNotas('');
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Form */}
      <form onSubmit={handleSubmit} className="lg:col-span-5 glass-panel rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl glass-emerald text-white flex items-center justify-center">
            <PlusCircle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-emerald-950">Registrar Gasto / Salida</h2>
            <p className="text-xs text-emerald-800/75">Controla si salió de Caja, Nequi o Transferencia</p>
          </div>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="font-bold text-emerald-900 block mb-1">Concepto *</label>
            <input
              required
              value={concepto}
              onChange={(e) => setConcepto(e.target.value)}
              placeholder="Ej. Bolsas plásticas, hielo, pedido Postobón..."
              className="w-full glass-input rounded-xl px-3.5 py-2.5 text-sm font-medium"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-emerald-900 block mb-1">Valor (COP) *</label>
              <input
                required
                type="number"
                min="1"
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
                placeholder="15000"
                className="w-full glass-input rounded-xl px-3.5 py-2.5 text-sm font-extrabold"
              />
            </div>
            <div>
              <label className="font-bold text-emerald-900 block mb-1">Categoría</label>
              <select
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                className="w-full glass-input rounded-xl px-3 py-2.5 text-sm font-semibold"
              >
                {CATEGORIAS_GASTO.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="font-bold text-emerald-900 block mb-1.5">¿De dónde salió el dinero?</label>
            <div className="grid grid-cols-2 gap-1.5">
              {validMethods.map((m) => (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => setMetodoCodigo(m.codigo)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    metodoCodigo === m.codigo
                      ? 'glass-emerald text-white'
                      : 'bg-white/70 text-emerald-900 hover:bg-white border border-emerald-900/10'
                  }`}
                >
                  {m.nombre}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="font-bold text-emerald-900 block mb-1">Notas (opcional)</label>
            <input
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Proveedor, factura..."
              className="w-full glass-input rounded-xl px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <button
          disabled={saving}
          type="submit"
          className="w-full py-3 rounded-2xl glass-emerald text-white font-extrabold text-sm cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Guardando...' : 'Registrar Gasto'}
        </button>
      </form>

      {/* History */}
      <div className="lg:col-span-7 space-y-4">
        <div className="glass-panel rounded-3xl p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-700 flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-emerald-800/70">Gastos registrados hoy</p>
              <p className="text-2xl font-black text-rose-700">{formatCOP(totalHoy)}</p>
            </div>
          </div>
          <span className="text-xs font-semibold text-emerald-800/70">{gastos.length} movimientos</span>
        </div>

        <div className="glass-panel rounded-3xl p-4 space-y-2.5">
          <h3 className="text-sm font-extrabold text-emerald-950 flex items-center gap-2">
            <Receipt className="w-4 h-4 text-emerald-600" />
            Historial de Gastos
          </h3>
          {gastos.length === 0 ? (
            <p className="text-sm text-emerald-800/60 py-8 text-center">
              Aún no hay gastos registrados. También puedes decirle a <strong>Carla</strong>: "Registra un gasto de 15.000 en bolsas".
            </p>
          ) : (
            <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
              {gastos.map((g) => (
                <div
                  key={g.id}
                  className="bg-white/70 rounded-2xl p-3 flex items-center justify-between gap-3 border border-white/80"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-emerald-950 truncate">{g.concepto}</p>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-800 text-[10px] font-bold">
                        {g.categoria}
                      </span>
                    </div>
                    <p className="text-xs text-emerald-800/70 mt-0.5">
                      {g.metodo_pago_nombre} · {g.created_at} · origen: {g.origen}
                    </p>
                  </div>
                  <span className="text-sm font-black text-rose-700 shrink-0">-{formatCOP(g.monto)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
