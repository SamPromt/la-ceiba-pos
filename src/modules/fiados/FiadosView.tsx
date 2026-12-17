import React, { useState } from 'react';
import { BookOpen, UserPlus, MessageCircle, DollarSign } from 'lucide-react';
import type { ClienteFiado, MetodoPago } from '../../core/types/index.ts';
import { formatCOP } from '../ai-carla/carlaNlp.ts';
import { api } from '../../core/api/apiClient.ts';

interface FiadosViewProps {
  clientes: ClienteFiado[];
  metodosPago: MetodoPago[];
  onRefresh: () => void;
}

export const FiadosView: React.FC<FiadosViewProps> = ({ clientes, metodosPago, onRefresh }) => {
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [notas, setNotas] = useState('');
  const [abonoTarget, setAbonoTarget] = useState<ClienteFiado | null>(null);
  const [abonoMonto, setAbonoMonto] = useState('');
  const [abonoMetodoId, setAbonoMetodoId] = useState<number | ''>('');

  const totalPorCobrar = clientes.reduce((acc, c) => acc + c.saldo_pendiente, 0);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    await api.createClienteFiado({ nombre: nombre.trim(), telefono: telefono.trim(), notas: notas.trim() });
    setNombre('');
    setTelefono('');
    setNotas('');
    onRefresh();
  };

  const handleAbono = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!abonoTarget || !abonoMonto || Number(abonoMonto) <= 0) return;
    await api.registrarAbono(abonoTarget.id, {
      monto: Number(abonoMonto),
      metodo_pago_id: abonoMetodoId ? Number(abonoMetodoId) : undefined,
    });
    setAbonoTarget(null);
    setAbonoMonto('');
    onRefresh();
  };

  const sendWhatsAppReminder = (c: ClienteFiado) => {
    const cleanPhone = c.telefono.replace(/\D/g, '');
    const phone = cleanPhone.startsWith('57') ? cleanPhone : `57${cleanPhone}`;
    const msg = `Hola ${c.nombre}, te saludamos de Tienda La Ceiba 🌳. Te recordamos con cariño tu saldo pendiente de ${formatCOP(
      c.saldo_pendiente
    )}. ¡Muchas gracias por tu preferencia!`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <form onSubmit={handleCreate} className="lg:col-span-4 glass-panel rounded-3xl p-5 space-y-3.5">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl glass-emerald text-white flex items-center justify-center">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-emerald-950">Modo Tienda de Barrio</h2>
            <p className="text-xs text-emerald-800/75">Libreta digital de fiados y abonos</p>
          </div>
        </div>

        <div className="space-y-2.5 text-xs">
          <div>
            <label className="font-bold text-emerald-900 block mb-1">Nombre del cliente *</label>
            <input
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Doña Marta (Vecina)"
              className="w-full glass-input rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="font-bold text-emerald-900 block mb-1">WhatsApp / Celular</label>
            <input
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="300 123 4567"
              className="w-full glass-input rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="font-bold text-emerald-900 block mb-1">Notas</label>
            <input
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej. Paga quincenal"
              className="w-full glass-input rounded-xl px-3 py-2 text-sm"
            />
          </div>
        </div>

        <button type="submit" className="w-full py-2.5 rounded-2xl glass-emerald text-white font-bold text-sm cursor-pointer">
          Agregar a la Libreta
        </button>
      </form>

      <div className="lg:col-span-8 space-y-4">
        <div className="glass-panel rounded-3xl p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-800 flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-emerald-800/70">Total Cuentas por Cobrar</p>
              <p className="text-2xl font-black text-emerald-950">{formatCOP(totalPorCobrar)}</p>
            </div>
          </div>
          <span className="text-xs font-bold text-emerald-800/75">{clientes.length} clientes</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {clientes.map((c) => (
            <div key={c.id} className="glass-panel rounded-2xl p-4 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-emerald-950">{c.nombre}</h3>
                  <p className="text-xs text-emerald-800/70">{c.telefono || 'Sin teléfono'} {c.notas ? `· ${c.notas}` : ''}</p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-xl text-xs font-black ${
                    c.saldo_pendiente > 0 ? 'bg-amber-500/20 text-amber-900' : 'bg-emerald-500/15 text-emerald-800'
                  }`}
                >
                  {formatCOP(c.saldo_pendiente)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  disabled={c.saldo_pendiente <= 0}
                  onClick={() => {
                    setAbonoTarget(c);
                    setAbonoMonto(String(c.saldo_pendiente));
                  }}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl glass-emerald text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  <DollarSign className="w-3.5 h-3.5" />
                  Registrar Abono
                </button>
                {c.telefono && c.saldo_pendiente > 0 && (
                  <button
                    onClick={() => sendWhatsAppReminder(c)}
                    className="px-3 py-2 rounded-xl bg-white/80 hover:bg-white text-emerald-900 text-xs font-bold flex items-center gap-1.5 border border-emerald-900/10 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                    Recordar
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Abono Modal */}
      {abonoTarget && (
        <div className="fixed inset-0 z-50 bg-emerald-950/40 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleAbono} className="glass-panel bg-white/95 rounded-3xl p-5 w-full max-w-sm space-y-3.5">
            <h3 className="text-base font-extrabold text-emerald-950">Registrar Abono — {abonoTarget.nombre}</h3>
            <p className="text-xs text-emerald-800/80">Saldo actual: {formatCOP(abonoTarget.saldo_pendiente)}</p>
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="font-bold block mb-1">Monto a abonar (COP)</label>
                <input
                  required
                  type="number"
                  min="1"
                  max={abonoTarget.saldo_pendiente}
                  value={abonoMonto}
                  onChange={(e) => setAbonoMonto(e.target.value)}
                  className="w-full glass-input rounded-xl px-3 py-2 text-sm font-extrabold"
                />
              </div>
              <div>
                <label className="font-bold block mb-1">Recibido por</label>
                <select
                  value={abonoMetodoId}
                  onChange={(e) => setAbonoMetodoId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full glass-input rounded-xl px-3 py-2 text-sm"
                >
                  <option value="">Efectivo</option>
                  {metodosPago
                    .filter((m) => !['mixto', 'fiado'].includes(m.codigo))
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nombre}
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAbonoTarget(null)}
                className="px-4 py-2 rounded-xl bg-emerald-900/10 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl glass-emerald text-white text-xs font-bold cursor-pointer">
                Confirmar Abono
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
