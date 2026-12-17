import React, { useEffect, useState } from 'react';
import { PackagePlus, Sparkles, X, Barcode } from 'lucide-react';
import type { Categoria, Producto } from '../core/types/index.ts';
import { api } from '../core/api/apiClient.ts';
import { formatCOP } from '../modules/ai-carla/carlaNlp.ts';

interface QuickNewProductModalProps {
  barcode: string | null;
  categorias: Categoria[];
  onClose: () => void;
  onCreated: (producto: Producto, addToCart: boolean) => void;
}

const QUICK_PRICES = [500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 5000, 10000];

export const QuickNewProductModal: React.FC<QuickNewProductModalProps> = ({
  barcode,
  categorias,
  onClose,
  onCreated,
}) => {
  const [nombre, setNombre] = useState('');
  const [precioVenta, setPrecioVenta] = useState('');
  const [precioCompra, setPrecioCompra] = useState('');
  const [stockInicial, setStockInicial] = useState('12');
  const [categoriaId, setCategoriaId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (barcode) {
      setNombre('');
      setPrecioVenta('');
      setPrecioCompra('');
      setStockInicial('12');
      setCategoriaId(categorias[0] ? String(categorias[0].id) : '');
      setError(null);
    }
  }, [barcode, categorias]);

  if (!barcode) return null;

  const handleSubmit = async (addToCart: boolean) => {
    if (!nombre.trim() || !precioVenta || Number(precioVenta) <= 0) {
      setError('Ingresa el nombre y elige o escribe el precio de venta.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await api.createProducto({
        codigo_barras: barcode,
        nombre: nombre.trim(),
        precio_venta: Number(precioVenta),
        precio_compra: Number(precioCompra) || Math.round(Number(precioVenta) * 0.72),
        stock_actual: Number(stockInicial) || 12,
        stock_minimo: 5,
        categoria_id: categoriaId ? Number(categoriaId) : categorias[0]?.id || null,
      });
      onCreated(created, addToCart);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error registrando producto');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-emerald-950/55 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="glass-panel bg-white/95 rounded-3xl p-5 w-full max-w-md space-y-3.5 border-emerald-400/50 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl glass-emerald text-white flex items-center justify-center shrink-0">
              <PackagePlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-emerald-950">Registrar Código de Barras</h3>
              <p className="text-xs font-mono text-emerald-700 font-bold flex items-center gap-1">
                <Barcode className="w-3.5 h-3.5" />
                {barcode}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-emerald-900/10 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-2xl p-3 flex items-center gap-2 text-xs font-bold text-emerald-900">
          <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>El código quedó capturado. Escribe el nombre y selecciona o digita el precio que deseas colocarle:</span>
        </div>

        {error && <p className="text-xs font-bold text-rose-700 bg-rose-500/10 rounded-xl p-2.5">{error}</p>}

        <div className="space-y-3 text-xs">
          <div>
            <label className="font-bold text-emerald-900 block mb-1">Nombre del producto *</label>
            <input
              autoFocus
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Chocoramo, Gaseosa 1.5L, Detodito..."
              className="w-full glass-input rounded-xl px-3.5 py-2.5 text-sm font-semibold"
            />
          </div>

          <div className="space-y-2">
            <label className="font-bold text-emerald-900 block">
              ¿Qué precio quieres colocarle? (Venta COP) *
            </label>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              value={precioVenta}
              onChange={(e) => setPrecioVenta(e.target.value)}
              placeholder="Escribe el precio (ej. 2500)"
              className="w-full glass-input rounded-xl px-3.5 py-2.5 text-lg font-black text-emerald-800"
            />
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PRICES.map((price) => (
                <button
                  type="button"
                  key={price}
                  onClick={() => setPrecioVenta(String(price))}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer ${
                    Number(precioVenta) === price
                      ? 'glass-emerald text-white'
                      : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-900'
                  }`}
                >
                  {formatCOP(price)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="font-bold text-emerald-900 block mb-1">Costo (opc.)</label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                value={precioCompra}
                onChange={(e) => setPrecioCompra(e.target.value)}
                placeholder="Auto"
                className="w-full glass-input rounded-xl px-2.5 py-2 text-xs font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-emerald-900 block mb-1">Stock inicial</label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                value={stockInicial}
                onChange={(e) => setStockInicial(e.target.value)}
                className="w-full glass-input rounded-xl px-2.5 py-2 text-xs font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-emerald-900 block mb-1">Categoría</label>
              <select
                value={categoriaId}
                onChange={(e) => setCategoriaId(e.target.value)}
                className="w-full glass-input rounded-xl px-2 py-2 text-xs font-semibold"
              >
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSubmit(true)}
            className="flex-1 py-2.5 px-4 rounded-2xl glass-emerald text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Guardando...' : 'Guardar Código y Agregar a Venta'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSubmit(false)}
            className="py-2.5 px-4 rounded-2xl bg-emerald-900/10 hover:bg-emerald-900/15 text-emerald-950 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            Solo Guardar Código
          </button>
        </div>
      </div>
    </div>
  );
};
