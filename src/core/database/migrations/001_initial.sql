-- La Ceiba POS — Esquema Inicial SQLite (Normalizado y 100% Offline)
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS categorias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE,
  icono TEXT NOT NULL DEFAULT 'package',
  color TEXT NOT NULL DEFAULT '#059669',
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS productos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo_barras TEXT UNIQUE,
  nombre TEXT NOT NULL,
  categoria_id INTEGER REFERENCES categorias(id) ON DELETE SET NULL,
  precio_compra REAL NOT NULL DEFAULT 0 CHECK (precio_compra >= 0),
  precio_venta REAL NOT NULL CHECK (precio_venta >= 0),
  stock_actual INTEGER NOT NULL DEFAULT 0,
  stock_minimo INTEGER NOT NULL DEFAULT 5 CHECK (stock_minimo >= 0),
  unidad TEXT NOT NULL DEFAULT 'und',
  activo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_productos_codigo ON productos(codigo_barras);
CREATE INDEX IF NOT EXISTS idx_productos_nombre ON productos(nombre);

CREATE TABLE IF NOT EXISTS metodos_pago (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL UNIQUE,
  requiere_cambio INTEGER NOT NULL DEFAULT 0,
  activo INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS clientes_fiados (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  telefono TEXT DEFAULT '',
  saldo_pendiente REAL NOT NULL DEFAULT 0 CHECK (saldo_pendiente >= 0),
  notas TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS ventas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subtotal REAL NOT NULL CHECK (subtotal >= 0),
  descuento REAL NOT NULL DEFAULT 0 CHECK (descuento >= 0),
  total REAL NOT NULL CHECK (total >= 0),
  metodo_pago_id INTEGER NOT NULL REFERENCES metodos_pago(id),
  efectivo_recibido REAL DEFAULT NULL,
  cambio REAL DEFAULT 0,
  cliente_fiado_id INTEGER REFERENCES clientes_fiados(id) ON DELETE SET NULL,
  es_fiado INTEGER NOT NULL DEFAULT 0,
  origen TEXT NOT NULL DEFAULT 'pc' CHECK (origen IN ('pc', 'movil', 'carla')),
  notas TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_ventas_fecha ON ventas(created_at);

CREATE TABLE IF NOT EXISTS detalle_ventas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  venta_id INTEGER NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
  producto_id INTEGER NOT NULL REFERENCES productos(id),
  cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  precio_unitario REAL NOT NULL CHECK (precio_unitario >= 0),
  subtotal REAL NOT NULL CHECK (subtotal >= 0)
);

CREATE INDEX IF NOT EXISTS idx_detalle_venta_id ON detalle_ventas(venta_id);
CREATE INDEX IF NOT EXISTS idx_detalle_producto_id ON detalle_ventas(producto_id);

-- Pagos mixtos (cuando metodo_pago = 'mixto')
CREATE TABLE IF NOT EXISTS pagos_venta (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  venta_id INTEGER NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
  metodo_pago_id INTEGER NOT NULL REFERENCES metodos_pago(id),
  monto REAL NOT NULL CHECK (monto > 0)
);

CREATE TABLE IF NOT EXISTS movimientos_fiados (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id INTEGER NOT NULL REFERENCES clientes_fiados(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('fiado', 'abono')),
  monto REAL NOT NULL CHECK (monto > 0),
  metodo_pago_id INTEGER REFERENCES metodos_pago(id),
  venta_id INTEGER REFERENCES ventas(id) ON DELETE SET NULL,
  notas TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS gastos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  concepto TEXT NOT NULL,
  categoria TEXT NOT NULL DEFAULT 'General',
  monto REAL NOT NULL CHECK (monto > 0),
  metodo_pago_id INTEGER NOT NULL REFERENCES metodos_pago(id),
  origen TEXT NOT NULL DEFAULT 'pc' CHECK (origen IN ('pc', 'movil', 'carla')),
  notas TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_gastos_fecha ON gastos(created_at);

CREATE TABLE IF NOT EXISTS alertas_stock (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  producto_id INTEGER NOT NULL UNIQUE REFERENCES productos(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('agotado', 'bajo')),
  stock_actual INTEGER NOT NULL,
  sugerencia_pedido INTEGER NOT NULL DEFAULT 12,
  estado TEXT NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'resuelta')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS configuracion (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
