import React, { useState } from 'react';
import {
  AlertTriangle,
  Plus,
  Copy,
  Check,
  PackagePlus,
  Edit3,
  Trash2,
  Share2,
  Search,
} from 'lucide-react';
import type { AlertaStock, Categoria, Producto } from '../../core/types/index.ts';
import { formatCOP } from '../ai-carla/carlaNlp.ts';
import { api } from '../../core/api/apiClient.ts';

interface InventoryViewProps {
  productos: Producto[];
  categorias: Categoria[];
  alertas: AlertaStock[];
  onRefresh: () => void;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  productos,
  categorias,
  alertas,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Producto | null>(null);
  const [form, setForm] = useState({
    codigo_barras: '',
    nombre: '',
    categoria_id: '',
    precio_compra: '',
    precio_venta: '',
    stock_actual: '10',
    stock_minimo: '5',
    unidad: 'und',
  });
  const [error, setError] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setForm({
      codigo_barras: '',
      nombre: '',
      categoria_id: categorias[0] ? String(categorias[0].id) : '',
      precio_compra: '',
      precio_venta: '',
      stock_actual: '12',
      stock_minimo: '5',
      unidad: 'und',
    });
    setError(null);
    setShowForm(true);
  };

  const openEdit = (p: Producto) => {
    setEditing(p);
    setForm({
      codigo_barras: p.codigo_barras || '',
      nombre: p.nombre,
      categoria_id: p.categoria_id ? String(p.categoria_id) : '',
      precio_compra: String(p.precio_compra),
      precio_venta: String(p.precio_venta),
      stock_actual: String(p.stock_actual),
      stock_minimo: String(p.stock_minimo),
      unidad: p.unidad || 'und',
    });
    setError(null);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const payload = {
        codigo_barras: form.codigo_barras.trim() || null,
        nombre: form.nombre.trim(),
        categoria_id: form.categoria_id ? Number(form.categoria_id) : null,
        precio_compra: Number(form.precio_compra) || 0,
        precio_venta: Number(form.precio_venta) || 0,
        stock_actual: Number(form.stock_actual) || 0,
        stock_minimo: Number(form.stock_minimo) || 5,
        unidad: form.unidad || 'und',
      };
      if (editing) {
        await api.updateProducto(editing.id, payload);
      } else {
        await api.createProducto(payload);
      }
      setShowForm(false);
      onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error guardando producto');
    }
  };

  const handleStockQuick = async (id: number, delta: number) => {
    await api.adjustStock(id, delta);
    onRefresh();
  };

  const handleDelete = async (p: Producto) => {
    if (!confirm(`¿Desactivar "${p.nombre}" del inventario?`)) return;
    await api.deleteProducto(p.id);
    onRefresh();
  };

  const buildOrderText = () => {
    const lines = [
      '🌳 *PEDIDO DE REPOSICIÓN — TIENDA LA CEIBA*',
      `Fecha: ${new Date().toLocaleDateString('es-CO')}`,
      '',
      ...alertas.map(
        (a) =>
          `• ${a.producto_nombre}: pedir *${a.sugerencia_pedido} und* (${
            a.tipo === 'agotado' ? 'AGOTADO' : `quedan ${a.stock_actual}`
          })`
      ),
    ];
    return lines.join('\n');
  };

  const handleCopyOrder = async () => {
    await navigator.clipboard.writeText(buildOrderText());
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleWhatsAppOrder = () => {
    const url = `https://wa.me/?text=${encodeURIComponent(buildOrderText())}`;
    window.open(url, '_blank');
  };

  const filtered = productos.filter(
    (p) =>
      p.nombre.toLowerCase().includes(search.toLowerCase()) ||
      (p.codigo_barras && p.codigo_barras.includes(search))
  );

  return (
    <div className="space-y-4">
      {/* Intelligent Stock Alerts & Reorder Suggestions */}
      {alertas.length > 0 && (
        <div className="glass-panel rounded-3xl p-4 border-amber-400/50 bg-amber-50/60">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-2xl bg-amber-500/20 text-amber-800 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-amber-950">
                  Alertas Inteligentes de Reposición ({alertas.length})
                </h2>
                <p className="text-xs text-amber-800/80">
                  Sugerencias calculadas según stock mínimo y rotación de los últimos 7 días
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleCopyOrder}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/80 hover:bg-white text-emerald-900 text-xs font-bold border border-emerald-900/10 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Lista copiada' : 'Copiar Lista de Pedido'}
              </button>
              <button
                onClick={handleWhatsAppOrder}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl glass-emerald text-white text-xs font-bold cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                Enviar a WhatsApp
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
            {alertas.map((a) => (
              <div
                key={a.id}
                className={`rounded-2xl p-3 flex items-center justify-between gap-2 border ${
                  a.tipo === 'agotado'
                    ? 'bg-rose-500/10 border-rose-400/35 text-rose-950'
                    : 'bg-amber-500/10 border-amber-400/35 text-amber-950'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold truncate">{a.producto_nombre}</p>
                  <p className="text-[11px] opacity-85">{a.mensaje}</p>
                </div>
                <button
                  onClick={() => handleStockQuick(a.producto_id, a.sugerencia_pedido)}
                  title={`Sumar +${a.sugerencia_pedido} al stock`}
                  className="px-2.5 py-1.5 rounded-xl bg-white/85 hover:bg-white text-emerald-900 text-[11px] font-extrabold shrink-0 cursor-pointer"
                >
                  +{a.sugerencia_pedido}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Header & Search */}
      <div className="glass-panel rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-emerald-700/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar inventario por nombre o código..."
            className="w-full glass-input rounded-2xl pl-10 pr-4 py-2 text-sm"
          />
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2.5 rounded-2xl glass-emerald text-white text-sm font-bold cursor-pointer"
        >
          <PackagePlus className="w-4 h-4" />
          Nuevo Producto
        </button>
      </div>

      {/* Product Table */}
      <div className="glass-panel rounded-3xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-emerald-900/10 text-xs uppercase tracking-wider text-emerald-800/75 bg-white/40">
                <th className="py-3 px-4">Producto</th>
                <th className="py-3 px-3">Código</th>
                <th className="py-3 px-3 text-right">Compra</th>
                <th className="py-3 px-3 text-right">Venta</th>
                <th className="py-3 px-3 text-center">Stock</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-emerald-900/8">
              {filtered.map((p) => {
                const isOut = p.stock_actual <= 0;
                const isLow = p.stock_actual > 0 && p.stock_actual <= p.stock_minimo;
                return (
                  <tr key={p.id} className="hover:bg-white/45 transition-colors">
                    <td className="py-3 px-4">
                      <p className="font-bold text-emerald-950">{p.nombre}</p>
                      <span className="text-[11px] text-emerald-700/75">{p.categoria_nombre || 'General'}</span>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-emerald-800/80">{p.codigo_barras || '—'}</td>
                    <td className="py-3 px-3 text-right text-xs font-semibold text-emerald-800/80">
                      {formatCOP(p.precio_compra)}
                    </td>
                    <td className="py-3 px-3 text-right font-extrabold text-emerald-700">
                      {formatCOP(p.precio_venta)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-xl text-xs font-extrabold ${
                          isOut
                            ? 'bg-rose-500/15 text-rose-700'
                            : isLow
                            ? 'bg-amber-500/20 text-amber-900'
                            : 'bg-emerald-500/15 text-emerald-800'
                        }`}
                      >
                        {p.stock_actual} / min {p.stock_minimo}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleStockQuick(p.id, 6)}
                          className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-900 text-xs font-bold cursor-pointer"
                        >
                          +6
                        </button>
                        <button
                          onClick={() => openEdit(p)}
                          className="p-1.5 rounded-lg bg-white/70 hover:bg-white text-emerald-900 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(p)}
                          className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-emerald-950/40 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="glass-panel bg-white/90 rounded-3xl p-5 w-full max-w-md space-y-3.5">
            <h3 className="text-lg font-extrabold text-emerald-950 flex items-center gap-2">
              <Plus className="w-5 h-5 text-emerald-600" />
              {editing ? 'Editar Producto' : 'Nuevo Producto'}
            </h3>
            {error && <p className="text-xs font-bold text-rose-700 bg-rose-500/10 p-2.5 rounded-xl">{error}</p>}

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="font-bold text-emerald-900 block mb-1">Nombre del producto *</label>
                <input
                  required
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  placeholder="Ej. Gaseosa Coca-Cola 400ml"
                  className="w-full glass-input rounded-xl px-3 py-2 text-sm font-medium"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-emerald-900 block mb-1">Código de barras</label>
                  <input
                    value={form.codigo_barras}
                    onChange={(e) => setForm({ ...form, codigo_barras: e.target.value })}
                    placeholder="770..."
                    className="w-full glass-input rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold text-emerald-900 block mb-1">Categoría</label>
                  <select
                    value={form.categoria_id}
                    onChange={(e) => setForm({ ...form, categoria_id: e.target.value })}
                    className="w-full glass-input rounded-xl px-3 py-2 text-sm"
                  >
                    <option value="">General</option>
                    {categorias.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-emerald-900 block mb-1">Precio Compra ($)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.precio_compra}
                    onChange={(e) => setForm({ ...form, precio_compra: e.target.value })}
                    className="w-full glass-input rounded-xl px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-emerald-900 block mb-1">Precio Venta ($) *</label>
                  <input
                    required
                    type="number"
                    min="0"
                    value={form.precio_venta}
                    onChange={(e) => setForm({ ...form, precio_venta: e.target.value })}
                    className="w-full glass-input rounded-xl px-3 py-2 text-sm font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-emerald-900 block mb-1">Stock Actual</label>
                  <input
                    type="number"
                    min="0"
                    value={form.stock_actual}
                    onChange={(e) => setForm({ ...form, stock_actual: e.target.value })}
                    className="w-full glass-input rounded-xl px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-emerald-900 block mb-1">Stock Mínimo (Alerta)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.stock_minimo}
                    onChange={(e) => setForm({ ...form, stock_minimo: e.target.value })}
                    className="w-full glass-input rounded-xl px-3 py-2 text-sm font-bold"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 rounded-xl bg-emerald-900/10 text-emerald-900 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl glass-emerald text-white text-xs font-bold cursor-pointer"
              >
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
