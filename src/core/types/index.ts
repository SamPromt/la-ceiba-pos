export interface Categoria {
  id: number;
  nombre: string;
  icono: string;
  color: string;
}

export interface Producto {
  id: number;
  codigo_barras: string | null;
  nombre: string;
  categoria_id: number | null;
  categoria_nombre?: string;
  precio_compra: number;
  precio_venta: number;
  stock_actual: number;
  stock_minimo: number;
  unidad: string;
  activo: number;
  created_at?: string;
  updated_at?: string;
}

export interface MetodoPago {
  id: number;
  codigo: 'efectivo' | 'nequi' | 'daviplata' | 'bancolombia' | 'tarjeta' | 'mixto' | 'fiado';
  nombre: string;
  requiere_cambio: number;
  activo: number;
}

export interface CartItem {
  producto: Producto;
  cantidad: number;
}

export interface PagoMixtoItem {
  metodo_pago_id: number;
  monto: number;
}

export interface Venta {
  id: number;
  subtotal: number;
  descuento: number;
  total: number;
  metodo_pago_id: number;
  metodo_pago_nombre?: string;
  metodo_pago_codigo?: string;
  efectivo_recibido: number | null;
  cambio: number;
  cliente_fiado_id: number | null;
  cliente_fiado_nombre?: string | null;
  es_fiado: number;
  origen: 'pc' | 'movil' | 'carla';
  notas: string;
  created_at: string;
  items?: DetalleVenta[];
  pagos?: Array<{ metodo_pago_id: number; metodo_nombre: string; monto: number }>;
}

export interface DetalleVenta {
  id: number;
  venta_id: number;
  producto_id: number;
  producto_nombre?: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
}

export interface Gasto {
  id: number;
  concepto: string;
  categoria: string;
  monto: number;
  metodo_pago_id: number;
  metodo_pago_nombre?: string;
  origen: 'pc' | 'movil' | 'carla';
  notas: string;
  created_at: string;
}

export interface AlertaStock {
  id: number;
  producto_id: number;
  producto_nombre: string;
  codigo_barras: string | null;
  tipo: 'agotado' | 'bajo';
  stock_actual: number;
  stock_minimo: number;
  precio_compra: number;
  rotacion_7d: number;
  sugerencia_pedido: number;
  mensaje: string;
  estado: 'activa' | 'resuelta';
}

export interface ClienteFiado {
  id: number;
  nombre: string;
  telefono: string;
  saldo_pendiente: number;
  notas: string;
  updated_at: string;
}

export interface MovimientoFiado {
  id: number;
  cliente_id: number;
  tipo: 'fiado' | 'abono';
  monto: number;
  metodo_pago_id: number | null;
  metodo_pago_nombre?: string | null;
  venta_id: number | null;
  notas: string;
  created_at: string;
}

export interface ReporteDiario {
  fecha: string;
  total_ventas: number;
  cantidad_ventas: number;
  total_gastos: number;
  utilidad_estimada: number;
  flujo_neto: number;
  por_metodo_pago: Array<{
    metodo_id: number;
    codigo: string;
    nombre: string;
    total_ventas: number;
    total_gastos: number;
    neto: number;
  }>;
  top_productos: Array<{
    producto_id: number;
    nombre: string;
    cantidad_vendida: number;
    total_vendido: number;
  }>;
  alertas_activas: number;
}

export interface SyncInfo {
  ip: string;
  port: number;
  webUrl: string;
  apiUrl: string;
  wsUrl: string;
  apkAvailable: boolean;
  apkDownloadUrl: string;
  apkQrDataUrl: string;
  qrDataUrl: string;
  connectedClients: number;
  remotePin: string;
  remote: {
    status: 'stopped' | 'starting' | 'active' | 'error';
    url: string | null;
    magicUrl: string | null;
    qrDataUrl: string | null;
    error: string | null;
    startedAt: string | null;
  };
}

export interface CarlaAction {
  intent: 'add_to_cart' | 'quick_sale' | 'register_expense' | 'stock_query' | 'sales_query' | 'unknown';
  reply: string;
  confidence: number;
  items?: Array<{ producto: Producto; cantidad: number }>;
  metodo_pago_codigo?: string;
  expense?: { concepto: string; monto: number; categoria: string; metodo_pago_codigo: string };
  queryData?: unknown;
}

export type AppTab = 'pos' | 'inventory' | 'expenses' | 'fiados' | 'reports' | 'sync';
