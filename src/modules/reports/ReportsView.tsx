import React from 'react';
import { BarChart3, Download, TrendingUp, Wallet, ShoppingBag, Calendar } from 'lucide-react';
import type { ReporteDiario, Venta } from '../../core/types/index.ts';
import { formatCOP } from '../ai-carla/carlaNlp.ts';
import { api } from '../../core/api/apiClient.ts';

interface ReportsViewProps {
  reporte: ReporteDiario | null;
  ventas: Venta[];
  selectedDate: string;
  onChangeDate: (date: string) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  reporte,
  ventas,
  selectedDate,
  onChangeDate,
}) => {
  return (
    <div className="space-y-4">
      {/* Top Controls */}
      <div className="glass-panel rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl glass-emerald text-white flex items-center justify-center">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-emerald-950">Cierre de Caja Diario</h2>
            <p className="text-xs text-emerald-800/75">Desglose automático por método de pago colombiano</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 glass-input rounded-xl px-3 py-1.5">
            <Calendar className="w-4 h-4 text-emerald-700" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => onChangeDate(e.target.value)}
              className="bg-transparent text-xs font-bold text-emerald-950 focus:outline-none"
            />
          </div>
          <a
            href={api.getBackupUrl()}
            download
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-950 text-emerald-50 text-xs font-bold hover:bg-emerald-900"
          >
            <Download className="w-4 h-4 text-emerald-300" />
            Respaldar SQLite
          </a>
        </div>
      </div>

      {/* KPI Cards */}
      {reporte && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="glass-panel rounded-2xl p-4">
              <p className="text-xs font-bold text-emerald-800/70 flex items-center gap-1">
                <ShoppingBag className="w-3.5 h-3.5 text-emerald-600" />
                Ventas ({reporte.cantidad_ventas})
              </p>
              <p className="text-2xl font-black text-emerald-700 mt-1">{formatCOP(reporte.total_ventas)}</p>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <p className="text-xs font-bold text-emerald-800/70 flex items-center gap-1">
                <Wallet className="w-3.5 h-3.5 text-rose-600" />
                Gastos del Día
              </p>
              <p className="text-2xl font-black text-rose-700 mt-1">{formatCOP(reporte.total_gastos)}</p>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <p className="text-xs font-bold text-emerald-800/70 flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                Flujo Neto en Caja
              </p>
              <p className="text-2xl font-black text-emerald-950 mt-1">{formatCOP(reporte.flujo_neto)}</p>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <p className="text-xs font-bold text-emerald-800/70">Utilidad Estimada</p>
              <p className="text-2xl font-black text-teal-700 mt-1">{formatCOP(reporte.utilidad_estimada)}</p>
            </div>
          </div>

          {/* Breakdown by payment method + Top products */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 glass-panel rounded-3xl p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-emerald-950">Desglose por Método de Pago</h3>
              <div className="space-y-2">
                {reporte.por_metodo_pago
                  .filter((m) => m.codigo !== 'mixto')
                  .map((m) => (
                    <div
                      key={m.metodo_id}
                      className="bg-white/70 rounded-2xl px-3.5 py-2.5 flex items-center justify-between border border-white/80"
                    >
                      <div>
                        <p className="text-sm font-bold text-emerald-950">{m.nombre}</p>
                        <p className="text-[11px] text-emerald-800/70">
                          Ingresos: {formatCOP(m.total_ventas)} · Salidas: {formatCOP(m.total_gastos)}
                        </p>
                      </div>
                      <span className="text-base font-black text-emerald-700">{formatCOP(m.neto)}</span>
                    </div>
                  ))}
              </div>
            </div>

            <div className="lg:col-span-5 glass-panel rounded-3xl p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-emerald-950">Productos Más Vendidos Hoy</h3>
              {reporte.top_productos.length === 0 ? (
                <p className="text-xs text-emerald-800/60 py-8 text-center">Sin ventas registradas en esta fecha.</p>
              ) : (
                <div className="space-y-2">
                  {reporte.top_productos.map((tp, idx) => (
                    <div
                      key={tp.producto_id}
                      className="bg-white/70 rounded-2xl px-3.5 py-2.5 flex items-center justify-between border border-white/80"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-800 text-xs font-black flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-emerald-950 truncate">{tp.nombre}</p>
                          <p className="text-[11px] text-emerald-800/70">{tp.cantidad_vendida} unidades</p>
                        </div>
                      </div>
                      <span className="text-xs font-extrabold text-emerald-700 shrink-0">
                        {formatCOP(tp.total_vendido)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Recent Sales */}
      <div className="glass-panel rounded-3xl p-4 space-y-3">
        <h3 className="text-sm font-extrabold text-emerald-950">Últimas Ventas Registradas</h3>
        {ventas.length === 0 ? (
          <p className="text-xs text-emerald-800/60 py-6 text-center">Aún no hay ventas registradas.</p>
        ) : (
          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
            {ventas.slice(0, 20).map((v) => (
              <div
                key={v.id}
                className="bg-white/65 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 border border-white/80"
              >
                <div>
                  <p className="text-xs font-extrabold text-emerald-950">
                    Venta #{v.id} · {v.metodo_pago_nombre}{' '}
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-800 text-[10px] uppercase">
                      {v.origen}
                    </span>
                  </p>
                  <p className="text-[11px] text-emerald-800/75 mt-0.5">
                    {v.items?.map((i) => `${i.cantidad}x ${i.producto_nombre}`).join(', ')} · {v.created_at}
                  </p>
                </div>
                <span className="text-sm font-black text-emerald-700">{formatCOP(v.total)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
