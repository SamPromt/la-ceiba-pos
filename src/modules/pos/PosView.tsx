import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  CreditCard,
  Banknote,
  Smartphone,
  CheckCircle2,
  ScanBarcode,
  ShoppingBag,
  Split,
  BookOpen,
} from 'lucide-react';
import type { CartItem, Categoria, ClienteFiado, MetodoPago, Producto } from '../../core/types/index.ts';
import { formatCOP } from '../ai-carla/carlaNlp.ts';
import { api } from '../../core/api/apiClient.ts';

interface PosViewProps {
  productos: Producto[];
  categorias: Categoria[];
  metodosPago: MetodoPago[];
  clientesFiados: ClienteFiado[];
  cart: CartItem[];
  onAddToCart: (producto: Producto, qty?: number) => void;
  onUpdateQty: (productoId: number, delta: number) => void;
  onRemoveFromCart: (productoId: number) => void;
  onClearCart: () => void;
  onSaleCompleted: () => void;
  onOpenScanner: () => void;
  onBarcodeEntered: (code: string) => void;
}

export const PosView: React.FC<PosViewProps> = ({
  productos,
  categorias,
  metodosPago,
  clientesFiados,
  cart,
  onAddToCart,
  onUpdateQty,
  onRemoveFromCart,
  onClearCart,
  onSaleCompleted,
  onOpenScanner,
  onBarcodeEntered,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<number | null>(null);
  const [selectedMetodo, setSelectedMetodo] = useState<string>('efectivo');
  const [efectivoRecibido, setEfectivoRecibido] = useState<string>('');
  const [descuento, setDescuento] = useState<string>('');
  const [selectedClienteId, setSelectedClienteId] = useState<number | ''>('');
  const [mixEfectivo, setMixEfectivo] = useState<string>('');
  const [mixNequi, setMixNequi] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    const q = search.toLowerCase().trim();
    return productos.filter((p) => {
      if (selectedCat && p.categoria_id !== selectedCat) return false;
      if (!q) return true;
      return (
        p.nombre.toLowerCase().includes(q) ||
        (p.codigo_barras && p.codigo_barras.toLowerCase().includes(q))
      );
    });
  }, [productos, search, selectedCat]);

  const subtotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.producto.precio_venta * item.cantidad, 0),
    [cart]
  );
  const discountVal = Math.max(0, Number(descuento) || 0);
  const total = Math.max(0, subtotal - discountVal);
  const recibidoNum = Number(efectivoRecibido) || 0;
  const cambio = selectedMetodo === 'efectivo' && recibidoNum > total ? recibidoNum - total : 0;

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && search.trim()) {
      const exact = productos.find((p) => p.codigo_barras === search.trim());
      if (exact) {
        onAddToCart(exact, 1);
        setSearch('');
      } else if (/^\d{5,}$/.test(search.trim())) {
        onBarcodeEntered(search.trim());
        setSearch('');
      } else if (filteredProducts.length === 1) {
        onAddToCart(filteredProducts[0], 1);
        setSearch('');
      }
    }
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (selectedMetodo === 'fiado' && !selectedClienteId) {
      setToast('Selecciona un cliente para registrar el fiado.');
      return;
    }

    setSubmitting(true);
    try {
      const metodoObj = metodosPago.find((m) => m.codigo === selectedMetodo);
      const pagosMixtos: Array<{ metodo_pago_id: number; monto: number }> = [];
      if (selectedMetodo === 'mixto') {
        const efId = metodosPago.find((m) => m.codigo === 'efectivo')?.id;
        const nqId = metodosPago.find((m) => m.codigo === 'nequi')?.id;
        if (efId && Number(mixEfectivo) > 0) pagosMixtos.push({ metodo_pago_id: efId, monto: Number(mixEfectivo) });
        if (nqId && Number(mixNequi) > 0) pagosMixtos.push({ metodo_pago_id: nqId, monto: Number(mixNequi) });
      }

      const res = await api.createVenta({
        items: cart.map((i) => ({ producto_id: i.producto.id, cantidad: i.cantidad })),
        metodo_pago_id: metodoObj?.id,
        metodo_pago_codigo: selectedMetodo,
        descuento: discountVal,
        efectivo_recibido: selectedMetodo === 'efectivo' && recibidoNum > 0 ? recibidoNum : null,
        pagos_mixtos: pagosMixtos,
        cliente_fiado_id: selectedMetodo === 'fiado' ? Number(selectedClienteId) : null,
        origen: window.innerWidth < 1024 ? 'movil' : 'pc',
      });

      onClearCart();
      setEfectivoRecibido('');
      setDescuento('');
      setMixEfectivo('');
      setMixNequi('');
      setToast(
        `¡Venta #${res.id} registrada por ${formatCOP(res.total)}!${
          res.cambio > 0 ? ` Vueltas: ${formatCOP(res.cambio)}` : ''
        }`
      );
      onSaleCompleted();
      setTimeout(() => setToast(null), 4500);
    } catch (err: unknown) {
      setToast(err instanceof Error ? err.message : 'Error al registrar la venta');
    } finally {
      setSubmitting(false);
    }
  };

  const getMethodIcon = (codigo: string) => {
    switch (codigo) {
      case 'efectivo':
        return <Banknote className="w-3.5 h-3.5" />;
      case 'nequi':
      case 'daviplata':
      case 'bancolombia':
        return <Smartphone className="w-3.5 h-3.5" />;
      case 'mixto':
        return <Split className="w-3.5 h-3.5" />;
      case 'fiado':
        return <BookOpen className="w-3.5 h-3.5" />;
      default:
        return <CreditCard className="w-3.5 h-3.5" />;
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left: Catalog & Instant Search */}
      <div className="lg:col-span-7 xl:col-span-8 space-y-4">
        {toast && (
          <div className="glass-emerald text-white px-4 py-3 rounded-2xl flex items-center gap-2.5 text-sm font-semibold animate-pulse">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {/* Search + Barcode bar */}
        <div className="glass-panel rounded-3xl p-3.5 space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-emerald-700/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Buscar producto o escanear código de barras + Enter..."
                className="w-full glass-input rounded-2xl pl-10 pr-4 py-2.5 text-sm text-emerald-950 placeholder:text-emerald-800/50 font-medium"
              />
            </div>
            <button
              onClick={onOpenScanner}
              title="Escanear con cámara"
              className="px-3.5 py-2.5 rounded-2xl bg-emerald-950/90 hover:bg-emerald-950 text-emerald-50 flex items-center gap-2 text-sm font-semibold cursor-pointer shrink-0"
            >
              <ScanBarcode className="w-4 h-4 text-emerald-300" />
              <span className="hidden sm:inline">Cámara</span>
            </button>
          </div>

          {/* Category pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              onClick={() => setSelectedCat(null)}
              className={`px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                selectedCat === null
                  ? 'glass-emerald text-white'
                  : 'bg-white/60 text-emerald-900 hover:bg-white/90'
              }`}
            >
              Todos ({productos.length})
            </button>
            {categorias.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedCat(c.id)}
                className={`px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  selectedCat === c.id
                    ? 'glass-emerald text-white'
                    : 'bg-white/60 text-emerald-900 hover:bg-white/90'
                }`}
              >
                {c.nombre}
              </button>
            ))}
          </div>
        </div>

        {/* Product Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
          {filteredProducts.map((p) => {
            const isOut = p.stock_actual <= 0;
            const isLow = p.stock_actual > 0 && p.stock_actual <= p.stock_minimo;
            const inCart = cart.find((c) => c.producto.id === p.id)?.cantidad || 0;
            return (
              <button
                key={p.id}
                onClick={() => onAddToCart(p, 1)}
                className={`glass-card rounded-2xl p-3.5 text-left transition-all hover:-translate-y-0.5 hover:bg-white/80 active:scale-[0.98] cursor-pointer relative flex flex-col justify-between min-h-[118px] ${
                  isOut ? 'opacity-65 border-rose-300/70' : ''
                }`}
              >
                {inCart > 0 && (
                  <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full glass-emerald text-white text-xs font-extrabold flex items-center justify-center shadow">
                    {inCart}
                  </span>
                )}
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700/75 truncate">
                      {p.categoria_nombre || 'General'}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                        isOut
                          ? 'bg-rose-500/15 text-rose-700'
                          : isLow
                          ? 'bg-amber-500/20 text-amber-800'
                          : 'bg-emerald-500/15 text-emerald-800'
                      }`}
                    >
                      {isOut ? 'Agotado' : `${p.stock_actual} ${p.unidad}`}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-emerald-950 leading-snug line-clamp-2">{p.nombre}</h3>
                </div>
                <div className="mt-2.5 flex items-end justify-between">
                  <span className="text-base font-extrabold text-emerald-700">{formatCOP(p.precio_venta)}</span>
                  <span className="w-7 h-7 rounded-xl bg-emerald-500/15 text-emerald-800 flex items-center justify-center">
                    <Plus className="w-4 h-4" />
                  </span>
                </div>
              </button>
            );
          })}
          {filteredProducts.length === 0 && (
            <div className="col-span-full glass-card rounded-3xl p-8 text-center text-emerald-800/70">
              No se encontraron productos para "{search}".
            </div>
          )}
        </div>
      </div>

      {/* Right: Cart & Checkout */}
      <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-5">
        <div className="glass-panel rounded-3xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-emerald-950 flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-emerald-600" />
              Carrito de Venta
            </h2>
            {cart.length > 0 && (
              <button
                onClick={onClearCart}
                className="text-xs font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
              >
                Vaciar
              </button>
            )}
          </div>

          {/* Cart Items */}
          <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
            {cart.length === 0 ? (
              <div className="py-8 text-center text-sm text-emerald-800/60 border border-dashed border-emerald-700/20 rounded-2xl">
                Toca productos, escanea o pídele a <strong>Carla</strong> que los agregue.
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.producto.id}
                  className="bg-white/70 rounded-2xl p-2.5 flex items-center justify-between gap-2 border border-white/80"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-emerald-950 truncate">{item.producto.nombre}</p>
                    <p className="text-xs font-semibold text-emerald-700">
                      {formatCOP(item.producto.precio_venta)} × {item.cantidad} ={' '}
                      <span className="font-extrabold">{formatCOP(item.producto.precio_venta * item.cantidad)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => onUpdateQty(item.producto.id, -1)}
                      className="w-7 h-7 rounded-xl bg-emerald-900/5 hover:bg-emerald-900/10 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center text-xs font-extrabold">{item.cantidad}</span>
                    <button
                      onClick={() => onUpdateQty(item.producto.id, 1)}
                      className="w-7 h-7 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-900 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onRemoveFromCart(item.producto.id)}
                      className="w-7 h-7 rounded-xl text-rose-500 hover:bg-rose-500/10 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Payment Method Selector */}
          <div className="space-y-2 pt-2 border-t border-emerald-900/10">
            <label className="text-xs font-bold uppercase tracking-wider text-emerald-800/75">
              Método de Pago
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-1.5">
              {metodosPago.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setSelectedMetodo(m.codigo)}
                  className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    selectedMetodo === m.codigo
                      ? 'glass-emerald text-white'
                      : 'bg-white/65 text-emerald-900 hover:bg-white/95 border border-emerald-900/10'
                  }`}
                >
                  {getMethodIcon(m.codigo)}
                  <span className="truncate">{m.nombre}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Cash change calculator */}
          {selectedMetodo === 'efectivo' && cart.length > 0 && (
            <div className="bg-emerald-500/10 rounded-2xl p-3 space-y-2 border border-emerald-500/20">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-900">Paga con:</span>
                <input
                  type="number"
                  value={efectivoRecibido}
                  onChange={(e) => setEfectivoRecibido(e.target.value)}
                  placeholder={String(total)}
                  className="w-32 glass-input rounded-xl px-2.5 py-1.5 text-right text-sm font-extrabold text-emerald-950"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {[2000, 5000, 10000, 20000, 50000].map((billete) => (
                  <button
                    key={billete}
                    onClick={() => setEfectivoRecibido(String(billete))}
                    className="px-2 py-1 rounded-lg bg-white/80 hover:bg-white text-[11px] font-bold text-emerald-900 cursor-pointer"
                  >
                    ${(billete / 1000).toFixed(0)}k
                  </button>
                ))}
              </div>
              {recibidoNum >= total && recibidoNum > 0 && (
                <div className="flex justify-between items-center pt-1 border-t border-emerald-700/15">
                  <span className="text-xs font-bold text-emerald-800">Vueltas a entregar:</span>
                  <span className="text-base font-black text-emerald-700">{formatCOP(cambio)}</span>
                </div>
              )}
            </div>
          )}

          {/* Mixed Payment Split */}
          {selectedMetodo === 'mixto' && cart.length > 0 && (
            <div className="bg-emerald-500/10 rounded-2xl p-3 space-y-2 border border-emerald-500/20 text-xs">
              <p className="font-bold text-emerald-900">Dividir pago (Total: {formatCOP(total)})</p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Efectivo</label>
                  <input
                    type="number"
                    value={mixEfectivo}
                    onChange={(e) => {
                      setMixEfectivo(e.target.value);
                      const rem = Math.max(0, total - (Number(e.target.value) || 0));
                      setMixNequi(String(rem));
                    }}
                    placeholder="0"
                    className="w-full glass-input rounded-xl px-2.5 py-1.5 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Nequi / Transfer</label>
                  <input
                    type="number"
                    value={mixNequi}
                    onChange={(e) => setMixNequi(e.target.value)}
                    placeholder="0"
                    className="w-full glass-input rounded-xl px-2.5 py-1.5 font-bold"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Fiado Customer Picker */}
          {selectedMetodo === 'fiado' && (
            <div className="bg-amber-500/10 rounded-2xl p-3 space-y-1.5 border border-amber-500/25">
              <label className="text-xs font-bold text-amber-950">Cliente de la libreta:</label>
              <select
                value={selectedClienteId}
                onChange={(e) => setSelectedClienteId(e.target.value ? Number(e.target.value) : '')}
                className="w-full glass-input rounded-xl px-3 py-2 text-sm font-semibold text-emerald-950"
              >
                <option value="">-- Seleccionar cliente --</option>
                {clientesFiados.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre} (Saldo: {formatCOP(c.saldo_pendiente)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Totals & Submit */}
          <div className="pt-2 border-t border-emerald-900/10 space-y-2">
            <div className="flex items-center justify-between text-xs text-emerald-800">
              <span>Descuento (opcional)</span>
              <input
                type="number"
                value={descuento}
                onChange={(e) => setDescuento(e.target.value)}
                placeholder="0"
                className="w-24 glass-input rounded-lg px-2 py-1 text-right font-bold"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-emerald-950">TOTAL A COBRAR</span>
              <span className="text-2xl font-black text-emerald-700">{formatCOP(total)}</span>
            </div>
            <button
              disabled={cart.length === 0 || submitting}
              onClick={handleCheckout}
              className="w-full py-3.5 rounded-2xl glass-emerald text-white font-extrabold text-sm tracking-wide disabled:opacity-45 disabled:cursor-not-allowed hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer"
            >
              {submitting ? 'Registrando...' : `Cobrar ${formatCOP(total)}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
