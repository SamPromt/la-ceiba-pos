import React, { useCallback, useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import type {
  AlertaStock,
  AppTab,
  CartItem,
  Categoria,
  ClienteFiado,
  Gasto,
  MetodoPago,
  Producto,
  ReporteDiario,
  Venta,
} from './core/types/index.ts';
import { api, bootstrapMagicLinkFromUrl } from './core/api/apiClient.ts';
import { useSync } from './core/api/useSync.ts';
import { formatCOP } from './modules/ai-carla/carlaNlp.ts';
import { Layout } from './components/Layout.tsx';
import { PosView } from './modules/pos/PosView.tsx';
import { InventoryView } from './modules/inventory/InventoryView.tsx';
import { ExpensesView } from './modules/expenses/ExpensesView.tsx';
import { FiadosView } from './modules/fiados/FiadosView.tsx';
import { ReportsView } from './modules/reports/ReportsView.tsx';
import { SyncMobileView } from './modules/sync-mobile/SyncMobileView.tsx';
import { CarlaAssistant } from './modules/ai-carla/CarlaAssistant.tsx';
import { BarcodeScannerModal } from './components/BarcodeScannerModal.tsx';
import { QuickNewProductModal } from './components/QuickNewProductModal.tsx';
import { RemotePinModal } from './components/RemotePinModal.tsx';

// Parse ?server=...&pin=... immediately before first API call
bootstrapMagicLinkFromUrl();

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('pos');
  const [productos, setProductos] = useState<Producto[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [metodosPago, setMetodosPago] = useState<MetodoPago[]>([]);
  const [alertas, setAlertas] = useState<AlertaStock[]>([]);
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [clientesFiados, setClientesFiados] = useState<ClienteFiado[]>([]);
  const [reporte, setReporte] = useState<ReporteDiario | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() => new Date().toLocaleDateString('en-CA'));

  const [cart, setCart] = useState<CartItem[]>([]);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [unknownBarcode, setUnknownBarcode] = useState<string | null>(null);
  const [scanBanner, setScanBanner] = useState<string | null>(null);
  const [liveFeedMsg, setLiveFeedMsg] = useState<string | null>(null);
  const [pinRequired, setPinRequired] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [prods, cats, metodos, alerts, exps, sales, fiados, rep] = await Promise.all([
        api.getProductos(),
        api.getCategorias(),
        api.getMetodosPago(),
        api.getAlertas(),
        api.getGastos(),
        api.getVentas(40),
        api.getFiados(),
        api.getReporteDiario(selectedDate),
      ]);
      setProductos(prods);
      setCategorias(cats);
      setMetodosPago(metodos);
      setAlertas(alerts);
      setGastos(exps);
      setVentas(sales);
      setClientesFiados(fiados);
      setReporte(rep);
      setPinRequired(false);
    } catch (err) {
      console.error('Error cargando datos locales:', err);
    }
  }, [selectedDate]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Listen for remote 401 PIN lock & PWA beforeinstallprompt
  useEffect(() => {
    const onPinReq = () => setPinRequired(true);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('ceiba:pin-required', onPinReq);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => {
      window.removeEventListener('ceiba:pin-required', onPinReq);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  const handleWsEvent = useCallback(
    (event: string, payload: unknown) => {
      loadAll();
      const data = payload as Record<string, unknown> | undefined;
      if (event === 'sale_created' && data?.total) {
        setLiveFeedMsg(
          `En vivo · Venta #${data.ventaId} por ${formatCOP(Number(data.total))} (${data.metodo || 'Caja'})`
        );
        setTimeout(() => setLiveFeedMsg(null), 5000);
      } else if (event === 'expense_created' && data?.gasto) {
        const g = data.gasto as { concepto?: string; monto?: number };
        setLiveFeedMsg(`En vivo · Gasto registrado: ${g.concepto || 'Salida'} (${formatCOP(Number(g.monto || 0))})`);
        setTimeout(() => setLiveFeedMsg(null), 5000);
      }
    },
    [loadAll]
  );

  const { connected, clientsCount } = useSync(handleWsEvent);

  // Cart handlers
  const handleAddToCart = useCallback((producto: Producto, qty = 1) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.producto.id === producto.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], cantidad: next[idx].cantidad + qty };
        return next;
      }
      return [...prev, { producto, cantidad: qty }];
    });
  }, []);

  const handleAddItemsToCart = useCallback(
    (items: Array<{ producto: Producto; cantidad: number }>) => {
      for (const it of items) {
        handleAddToCart(it.producto, it.cantidad);
      }
      setActiveTab('pos');
    },
    [handleAddToCart]
  );

  const handleUpdateQty = (productoId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.producto.id === productoId ? { ...item, cantidad: item.cantidad + delta } : item
        )
        .filter((item) => item.cantidad > 0)
    );
  };

  const handleRemoveFromCart = (productoId: number) => {
    setCart((prev) => prev.filter((item) => item.producto.id !== productoId));
  };

  // Barcode scan handler (camera or USB/manual)
  const handleBarcodeDetected = useCallback(
    async (code: string) => {
      setScannerOpen(false);
      try {
        const res = await api.findByBarcode(code);
        if (res.found && res.producto) {
          handleAddToCart(res.producto, 1);
          setActiveTab('pos');
          setScanBanner(`Escaneado: ${res.producto.nombre} agregado a la venta.`);
          setTimeout(() => setScanBanner(null), 3500);
        } else {
          setUnknownBarcode(code);
        }
      } catch {
        setUnknownBarcode(code);
      }
    },
    [handleAddToCart]
  );

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      alertCount={alertas.length}
      connected={connected}
      clientsCount={clientsCount}
      onOpenScanner={() => setScannerOpen(true)}
    >
      {/* Real-time live event banner (great for Mom watching from outside the store) */}
      {liveFeedMsg && (
        <div className="mb-3 glass-panel bg-emerald-950/90 text-emerald-50 border-emerald-400/40 px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center justify-between shadow-lg">
          <span className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-emerald-300 animate-bounce" />
            {liveFeedMsg}
          </span>
          <button onClick={() => setLiveFeedMsg(null)} className="text-emerald-300 underline ml-3 cursor-pointer">
            OK
          </button>
        </div>
      )}

      {scanBanner && (
        <div className="mb-3 glass-emerald text-white px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center justify-between">
          <span>{scanBanner}</span>
          <button onClick={() => setScanBanner(null)} className="underline ml-3 cursor-pointer">
            OK
          </button>
        </div>
      )}

      {activeTab === 'pos' && (
        <PosView
          productos={productos}
          categorias={categorias}
          metodosPago={metodosPago}
          clientesFiados={clientesFiados}
          cart={cart}
          onAddToCart={handleAddToCart}
          onUpdateQty={handleUpdateQty}
          onRemoveFromCart={handleRemoveFromCart}
          onClearCart={() => setCart([])}
          onSaleCompleted={loadAll}
          onOpenScanner={() => setScannerOpen(true)}
          onBarcodeEntered={handleBarcodeDetected}
        />
      )}

      {activeTab === 'inventory' && (
        <InventoryView
          productos={productos}
          categorias={categorias}
          alertas={alertas}
          onRefresh={loadAll}
        />
      )}

      {activeTab === 'expenses' && (
        <ExpensesView gastos={gastos} metodosPago={metodosPago} onRefresh={loadAll} />
      )}

      {activeTab === 'fiados' && (
        <FiadosView clientes={clientesFiados} metodosPago={metodosPago} onRefresh={loadAll} />
      )}

      {activeTab === 'reports' && (
        <ReportsView
          reporte={reporte}
          ventas={ventas}
          selectedDate={selectedDate}
          onChangeDate={setSelectedDate}
        />
      )}

      {activeTab === 'sync' && (
        <SyncMobileView
          connected={connected}
          clientsCount={clientsCount}
          canInstallPwa={Boolean(installPrompt)}
          onInstallPwa={handleInstallPwa}
        />
      )}

      {/* Floating Carla AI Assistant */}
      <CarlaAssistant onAddItemsToCart={handleAddItemsToCart} onActionExecuted={loadAll} />

      {/* Camera / Manual Barcode Scanner */}
      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleBarcodeDetected}
      />

      {/* Instant Quick Register Modal when barcode is unknown */}
      <QuickNewProductModal
        barcode={unknownBarcode}
        categorias={categorias}
        onClose={() => setUnknownBarcode(null)}
        onCreated={(prod, addToCart) => {
          setUnknownBarcode(null);
          loadAll();
          setScanBanner(
            `¡Código ${prod.codigo_barras || ''} guardado como "${prod.nombre}" (${formatCOP(prod.precio_venta)})!`
          );
          setTimeout(() => setScanBanner(null), 4500);
          if (addToCart) {
            handleAddToCart(prod, 1);
            setActiveTab('pos');
          }
        }}
      />

      {/* PIN Lock Modal when accessed remotely without Magic Link */}
      <RemotePinModal
        open={pinRequired}
        onUnlocked={() => {
          setPinRequired(false);
          window.location.reload();
        }}
      />
    </Layout>
  );
}
