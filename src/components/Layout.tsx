import React from 'react';
import {
  ShoppingCart,
  Package,
  Receipt,
  BookOpen,
  BarChart3,
  Smartphone,
  ScanBarcode,
  Wifi,
  WifiOff,
  AlertTriangle,
} from 'lucide-react';
import type { AppTab } from '../core/types/index.ts';
import { CeibaLogo } from './CeibaLogo.tsx';

interface LayoutProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  alertCount: number;
  connected: boolean;
  clientsCount: number;
  onOpenScanner: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'pos', label: 'Punto de Venta', shortLabel: 'Vender', icon: ShoppingCart },
  { id: 'inventory', label: 'Inventario', shortLabel: 'Stock', icon: Package },
  { id: 'expenses', label: 'Gastos', shortLabel: 'Gastos', icon: Receipt },
  { id: 'fiados', label: 'Libreta Fiados', shortLabel: 'Fiados', icon: BookOpen },
  { id: 'reports', label: 'Cierre y Reportes', shortLabel: 'Caja', icon: BarChart3 },
  { id: 'sync', label: 'Conectar Celular', shortLabel: 'Móvil', icon: Smartphone },
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onSelectTab,
  alertCount,
  connected,
  clientsCount,
  onOpenScanner,
  children,
}) => {
  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Glass Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 p-4 shrink-0">
        <div className="glass-panel rounded-3xl flex flex-col h-[calc(100vh-2rem)] sticky top-4 p-4">
          <div className="flex items-center gap-3 px-2 py-2 mb-5">
            <CeibaLogo size={44} className="shrink-0 drop-shadow-sm" />
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-emerald-950 leading-tight">La Ceiba</h1>
              <p className="text-xs font-medium text-emerald-700/80">POS Offline · Colombia</p>
            </div>
          </div>

          <nav className="flex-1 space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'glass-emerald text-white'
                      : 'text-emerald-900/80 hover:bg-emerald-500/10 hover:text-emerald-950'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {item.id === 'inventory' && alertCount > 0 && (
                    <span
                      className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${
                        isActive ? 'bg-white/25 text-white' : 'bg-amber-500/20 text-amber-800'
                      }`}
                    >
                      {alertCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Scanner quick trigger */}
          <button
            onClick={onOpenScanner}
            className="mt-3 w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl bg-emerald-950/90 hover:bg-emerald-950 text-emerald-50 text-sm font-semibold transition-all cursor-pointer shadow-sm"
          >
            <ScanBarcode className="w-4 h-4 text-emerald-300" />
            Escanear Código
          </button>

          {/* Offline + Wi-Fi Sync Status */}
          <div className="mt-3 p-3 rounded-2xl bg-emerald-900/5 border border-emerald-800/10 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold text-emerald-900">
                {connected ? (
                  <>
                    <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                    Sync Wi-Fi activo
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                    Reconectando...
                  </>
                )}
              </span>
              <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-800 font-bold">
                {clientsCount} disp.
              </span>
            </div>
            <p className="text-[11px] text-emerald-800/70 mt-1">100% Offline · SQLite local</p>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-4">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-30 px-3 pt-3 pb-2">
          <div className="glass-panel rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <CeibaLogo size={34} />
              <div>
                <h1 className="text-base font-extrabold text-emerald-950 leading-none">La Ceiba POS</h1>
                <span className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 mt-0.5">
                  <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                  {connected ? `Conectado (${clientsCount})` : 'Modo local'}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {alertCount > 0 && (
                <button
                  onClick={() => onSelectTab('inventory')}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/15 text-amber-900 text-xs font-bold"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                  {alertCount}
                </button>
              )}
              <button
                onClick={onOpenScanner}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-emerald text-white text-xs font-bold"
              >
                <ScanBarcode className="w-4 h-4" />
                Escanear
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-3 lg:p-5 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 px-2 pb-2 pt-1">
        <div className="glass-panel rounded-2xl grid grid-cols-6 gap-0.5 p-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-semibold transition-all ${
                  isActive ? 'glass-emerald text-white' : 'text-emerald-900/75'
                }`}
              >
                <Icon className="w-4 h-4 mb-0.5" />
                <span className="truncate max-w-full px-0.5">{item.shortLabel}</span>
                {item.id === 'inventory' && alertCount > 0 && (
                  <span className="absolute top-0.5 right-1 w-2 h-2 rounded-full bg-amber-500" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
