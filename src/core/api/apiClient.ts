import type {
  AlertaStock,
  CarlaAction,
  Categoria,
  ClienteFiado,
  Gasto,
  MetodoPago,
  PagoMixtoItem,
  Producto,
  ReporteDiario,
  SyncInfo,
  Venta,
} from '../types/index.ts';

export function getApiBase(): string {
  const saved = typeof window !== 'undefined' ? localStorage.getItem('ceiba_server_url') : null;
  if (saved) return saved.replace(/\/$/, '');
  return '';
}

export function setApiBase(url: string) {
  if (!url.trim()) {
    localStorage.removeItem('ceiba_server_url');
  } else {
    localStorage.setItem('ceiba_server_url', url.trim().replace(/\/$/, ''));
  }
}

export function getRemotePinStored(): string {
  return (typeof window !== 'undefined' ? localStorage.getItem('ceiba_remote_pin') : '') || '';
}

export function setRemotePinStored(pin: string) {
  if (!pin.trim()) {
    localStorage.removeItem('ceiba_remote_pin');
  } else {
    localStorage.setItem('ceiba_remote_pin', pin.trim());
  }
}

export function bootstrapMagicLinkFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const server = params.get('server');
  const pin = params.get('pin');
  let changed = false;

  if (server && /^https?:\/\//i.test(server)) {
    // Only persist custom server if different from current origin
    if (server.replace(/\/$/, '') !== window.location.origin.replace(/\/$/, '')) {
      setApiBase(server);
    } else {
      setApiBase('');
    }
    changed = true;
  }
  if (pin && /^\d{4,6}$/.test(pin)) {
    setRemotePinStored(pin);
    changed = true;
  }

  if (changed) {
    // Clean URL so PIN is not exposed in browser history bar
    const cleanUrl = window.location.origin + window.location.pathname;
    window.history.replaceState({}, document.title, cleanUrl);
  }
  return changed;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const pin = getRemotePinStored();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (pin) {
    headers['X-Ceiba-Pin'] = pin;
  }

  const res = await fetch(`${getApiBase()}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    const err = await res.json().catch(() => ({ error: 'PIN requerido', requiresPin: true }));
    if (err.requiresPin && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ceiba:pin-required'));
    }
    throw new Error(err.error || 'PIN de acceso remoto requerido');
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `Error ${res.status}` }));
    throw new Error(err.error || `Error ${res.status}`);
  }
  return res.json();
}

export const api = {
  getCategorias: () => request<Categoria[]>('/api/categorias'),
  getMetodosPago: () => request<MetodoPago[]>('/api/metodos-pago'),

  // Productos
  getProductos: (q?: string) =>
    request<Producto[]>(q ? `/api/productos?q=${encodeURIComponent(q)}` : '/api/productos'),
  findByBarcode: async (code: string): Promise<{ found: boolean; producto?: Producto; codigo_barras: string }> => {
    const pin = getRemotePinStored();
    const res = await fetch(`${getApiBase()}/api/productos/barcode/${encodeURIComponent(code)}`, {
      headers: pin ? { 'X-Ceiba-Pin': pin } : undefined,
    });
    if (res.status === 404) {
      return { found: false, codigo_barras: code };
    }
    if (!res.ok) throw new Error('Error consultando código de barras');
    return res.json();
  },
  createProducto: (data: Partial<Producto>) =>
    request<Producto>('/api/productos', { method: 'POST', body: JSON.stringify(data) }),
  updateProducto: (id: number, data: Partial<Producto>) =>
    request<Producto>(`/api/productos/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  adjustStock: (id: number, delta: number) =>
    request<Producto>(`/api/productos/${id}/stock`, { method: 'PATCH', body: JSON.stringify({ delta }) }),
  deleteProducto: (id: number) =>
    request<{ ok: boolean }>(`/api/productos/${id}`, { method: 'DELETE' }),

  // Alertas
  getAlertas: () => request<AlertaStock[]>('/api/alertas'),

  // Ventas
  getVentas: (limit = 40) => request<Venta[]>(`/api/ventas?limit=${limit}`),
  createVenta: (payload: {
    items: Array<{ producto_id: number; cantidad: number; precio_unitario?: number }>;
    metodo_pago_id?: number;
    metodo_pago_codigo?: string;
    descuento?: number;
    efectivo_recibido?: number | null;
    pagos_mixtos?: PagoMixtoItem[];
    cliente_fiado_id?: number | null;
    origen?: 'pc' | 'movil' | 'carla';
    notas?: string;
  }) => request<{ id: number; total: number; cambio: number; ok: boolean }>('/api/ventas', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),

  // Gastos
  getGastos: () => request<Gasto[]>('/api/gastos'),
  createGasto: (payload: {
    concepto: string;
    categoria: string;
    monto: number;
    metodo_pago_id?: number;
    metodo_pago_codigo?: string;
    origen?: 'pc' | 'movil' | 'carla';
    notas?: string;
  }) => request<Gasto>('/api/gastos', { method: 'POST', body: JSON.stringify(payload) }),

  // Fiados
  getFiados: () => request<ClienteFiado[]>('/api/fiados'),
  createClienteFiado: (payload: { nombre: string; telefono?: string; notas?: string }) =>
    request<ClienteFiado>('/api/fiados', { method: 'POST', body: JSON.stringify(payload) }),
  registrarAbono: (clienteId: number, payload: { monto: number; metodo_pago_id?: number; notas?: string }) =>
    request<ClienteFiado>(`/api/fiados/${clienteId}/abono`, { method: 'POST', body: JSON.stringify(payload) }),

  // Carla IA
  interpretCarla: (text: string) =>
    request<CarlaAction>('/api/carla/interpret', { method: 'POST', body: JSON.stringify({ text }) }),

  // Reportes & Sync
  getReporteDiario: (fecha?: string) =>
    request<ReporteDiario>(fecha ? `/api/reportes/diario?fecha=${fecha}` : '/api/reportes/diario'),
  getSyncInfo: () => request<SyncInfo>('/api/sync/info'),
  startRemoteTunnel: () =>
    request<{ status: string; url: string | null; error: string | null }>('/api/sync/remote/start', {
      method: 'POST',
    }),
  stopRemoteTunnel: () =>
    request<{ status: string; url: string | null; error: string | null }>('/api/sync/remote/stop', {
      method: 'POST',
    }),
  updateRemotePin: (pin: string) =>
    request<{ ok: boolean; remotePin: string }>('/api/sync/pin', {
      method: 'PUT',
      body: JSON.stringify({ pin }),
    }),
  verifyRemotePin: (pin: string) =>
    request<{ ok: boolean }>('/api/auth/verify-pin', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),
  getBackupUrl: () => {
    const pin = getRemotePinStored();
    return `${getApiBase()}/api/backup/sqlite${pin ? `?pin=${encodeURIComponent(pin)}` : ''}`;
  },
};
