import express from 'express';
import cors from 'cors';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { WebSocketServer, WebSocket } from 'ws';
import QRCode from 'qrcode';
import { getDb, getDbPath, syncStockAlerts } from '../src/core/database/connection.ts';
import { seedDatabase } from '../src/core/database/seed.ts';
import { processCarlaCommand } from '../src/modules/ai-carla/carlaNlp.ts';
import { remoteTunnel } from './remoteTunnel.ts';
import type { AlertaStock, Producto, ReporteDiario } from '../src/core/types/index.ts';

const PORT = Number(process.env.PORT || 3001);
const app = express();

app.use(cors());
app.use(express.json({ limit: '5mb' }));

const db = getDb();
seedDatabase(db);

// Ensure a default 4-digit remote security PIN exists
db.prepare(`INSERT OR IGNORE INTO configuracion (clave, valor) VALUES ('remote_pin', '2026')`).run();

function getRemotePin(): string {
  const row = db.prepare(`SELECT valor FROM configuracion WHERE clave = 'remote_pin'`).get() as
    | { valor: string }
    | undefined;
  return row?.valor || '2026';
}

function isRemoteTunnelRequest(req: express.Request | http.IncomingMessage): boolean {
  const headers = req.headers;
  return Boolean(headers['cf-ray'] || headers['cf-connecting-ip'] || headers['x-forwarded-host']);
}

// Protect API when accessed from outside the store (Cloudflare Tunnel) using the PIN
app.use('/api', (req, res, next) => {
  const publicPaths = ['/health', '/auth/verify-pin', '/sync/download-apk'];
  if (publicPaths.includes(req.path)) return next();

  if (isRemoteTunnelRequest(req)) {
    const providedPin = String(req.headers['x-ceiba-pin'] || req.query.pin || '').trim();
    if (providedPin !== getRemotePin()) {
      return res.status(401).json({
        error: 'PIN de acceso remoto requerido o incorrecto',
        requiresPin: true,
      });
    }
  }
  next();
});

// Helper: Detect local Wi-Fi IPv4 address for PC <-> Mobile sync
function getLocalIPv4(): string {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    const list = interfaces[name];
    if (!list) continue;
    for (const iface of list) {
      if (iface.family === 'IPv4' && !iface.internal) {
        if (iface.address.startsWith('192.168.') || iface.address.startsWith('10.') || iface.address.startsWith('172.')) {
          return iface.address;
        }
      }
    }
  }
  return '127.0.0.1';
}

// Create HTTP + WebSocket Server
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcast(event: string, payload: unknown = {}) {
  const msg = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  }
}

wss.on('connection', (ws, req) => {
  if (isRemoteTunnelRequest(req)) {
    const urlObj = new URL(req.url || '/ws', 'http://localhost');
    const pin = urlObj.searchParams.get('pin') || '';
    if (pin !== getRemotePin()) {
      ws.close(4001, 'PIN requerido');
      return;
    }
  }
  ws.send(JSON.stringify({ event: 'connected', payload: { clients: wss.clients.size } }));
  broadcast('clients_updated', { clients: wss.clients.size });
  ws.on('close', () => {
    broadcast('clients_updated', { clients: wss.clients.size });
  });
});

// Helper: Build alerts with rotation & message
function getActiveAlerts(): AlertaStock[] {
  syncStockAlerts(db);
  const rows = db
    .prepare(
      `SELECT a.id, a.producto_id, p.nombre AS producto_nombre, p.codigo_barras,
              a.tipo, a.stock_actual, p.stock_minimo, p.precio_compra, a.sugerencia_pedido, a.estado,
              COALESCE((
                SELECT SUM(dv.cantidad)
                FROM detalle_ventas dv
                JOIN ventas v ON v.id = dv.venta_id
                WHERE dv.producto_id = p.id
                  AND v.created_at >= datetime('now', 'localtime', '-7 days')
              ), 0) AS rotacion_7d
       FROM alertas_stock a
       JOIN productos p ON p.id = a.producto_id
       WHERE a.estado = 'activa' AND p.activo = 1
       ORDER BY CASE WHEN a.tipo = 'agotado' THEN 0 ELSE 1 END, a.stock_actual ASC`
    )
    .all() as Array<Omit<AlertaStock, 'mensaje'>>;

  return rows.map((r) => ({
    ...r,
    mensaje:
      r.tipo === 'agotado'
        ? `${r.producto_nombre} agotado — sugerencia: pedir ${r.sugerencia_pedido} unidades`
        : `Falta ${r.producto_nombre} (quedan ${r.stock_actual}) — sugerencia: pedir ${r.sugerencia_pedido} und`,
  }));
}

// Helper: Daily Report
function getDailyReport(fecha?: string): ReporteDiario {
  const targetDate = fecha || new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD local

  const salesSummary = db
    .prepare(
      `SELECT COALESCE(SUM(total), 0) as total_ventas, COUNT(*) as cantidad_ventas
       FROM ventas
       WHERE date(created_at) = date(?)`
    )
    .get(targetDate) as { total_ventas: number; cantidad_ventas: number };

  const expenseSummary = db
    .prepare(
      `SELECT COALESCE(SUM(monto), 0) as total_gastos
       FROM gastos
       WHERE date(created_at) = date(?)`
    )
    .get(targetDate) as { total_gastos: number };

  const profitRow = db
    .prepare(
      `SELECT COALESCE(SUM((dv.precio_unitario - p.precio_compra) * dv.cantidad), 0) as utilidad
       FROM detalle_ventas dv
       JOIN ventas v ON v.id = dv.venta_id
       JOIN productos p ON p.id = dv.producto_id
       WHERE date(v.created_at) = date(?)`
    )
    .get(targetDate) as { utilidad: number };

  const metodos = db
    .prepare(`SELECT id, codigo, nombre FROM metodos_pago WHERE activo = 1 ORDER BY id`)
    .all() as Array<{ id: number; codigo: string; nombre: string }>;

  const por_metodo_pago = metodos.map((m) => {
    // Non-mixed sales directly on this method + split payments from mixed sales
    const directSales = db
      .prepare(
        `SELECT COALESCE(SUM(v.total), 0) as total
         FROM ventas v
         JOIN metodos_pago mp ON mp.id = v.metodo_pago_id
         WHERE date(v.created_at) = date(?) AND v.metodo_pago_id = ? AND mp.codigo != 'mixto'`
      )
      .get(targetDate, m.id) as { total: number };

    const mixedSales = db
      .prepare(
        `SELECT COALESCE(SUM(pv.monto), 0) as total
         FROM pagos_venta pv
         JOIN ventas v ON v.id = pv.venta_id
         WHERE date(v.created_at) = date(?) AND pv.metodo_pago_id = ?`
      )
      .get(targetDate, m.id) as { total: number };

    const expenses = db
      .prepare(
        `SELECT COALESCE(SUM(monto), 0) as total
         FROM gastos
         WHERE date(created_at) = date(?) AND metodo_pago_id = ?`
      )
      .get(targetDate, m.id) as { total: number };

    const totalVentasMetodo = directSales.total + mixedSales.total;
    return {
      metodo_id: m.id,
      codigo: m.codigo,
      nombre: m.nombre,
      total_ventas: totalVentasMetodo,
      total_gastos: expenses.total,
      neto: totalVentasMetodo - expenses.total,
    };
  });

  const top_productos = db
    .prepare(
      `SELECT p.id as producto_id, p.nombre,
              SUM(dv.cantidad) as cantidad_vendida,
              SUM(dv.subtotal) as total_vendido
       FROM detalle_ventas dv
       JOIN ventas v ON v.id = dv.venta_id
       JOIN productos p ON p.id = dv.producto_id
       WHERE date(v.created_at) = date(?)
       GROUP BY p.id
       ORDER BY cantidad_vendida DESC
       LIMIT 8`
    )
    .all(targetDate) as ReporteDiario['top_productos'];

  const alertasActivas = (
    db.prepare(`SELECT COUNT(*) as c FROM alertas_stock WHERE estado = 'activa'`).get() as { c: number }
  ).c;

  return {
    fecha: targetDate,
    total_ventas: salesSummary.total_ventas,
    cantidad_ventas: salesSummary.cantidad_ventas,
    total_gastos: expenseSummary.total_gastos,
    utilidad_estimada: profitRow.utilidad,
    flujo_neto: salesSummary.total_ventas - expenseSummary.total_gastos,
    por_metodo_pago,
    top_productos,
    alertas_activas: alertasActivas,
  };
}

// ==================== API ROUTES ====================

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    app: 'La Ceiba POS',
    offline: true,
    clients: wss.clients.size,
    remoteActive: remoteTunnel.getState().status === 'active',
  });
});

app.post('/api/auth/verify-pin', (req, res) => {
  const pin = String(req.body?.pin || '').trim();
  if (pin && pin === getRemotePin()) {
    return res.json({ ok: true });
  }
  res.status(401).json({ ok: false, error: 'PIN incorrecto. Verifica el código en el PC de la tienda.' });
});

// Categorías & Métodos de pago
app.get('/api/categorias', (_req, res) => {
  const rows = db.prepare('SELECT * FROM categorias ORDER BY nombre').all();
  res.json(rows);
});

app.get('/api/metodos-pago', (_req, res) => {
  const rows = db.prepare('SELECT * FROM metodos_pago WHERE activo = 1 ORDER BY id').all();
  res.json(rows);
});

// ==================== PRODUCTOS ====================
app.get('/api/productos', (req, res) => {
  const q = String(req.query.q || '').trim();
  let rows;
  if (q) {
    rows = db
      .prepare(
        `SELECT p.*, c.nombre as categoria_nombre
         FROM productos p
         LEFT JOIN categorias c ON c.id = p.categoria_id
         WHERE p.activo = 1 AND (p.nombre LIKE ? OR p.codigo_barras LIKE ?)
         ORDER BY p.nombre`
      )
      .all(`%${q}%`, `%${q}%`);
  } else {
    rows = db
      .prepare(
        `SELECT p.*, c.nombre as categoria_nombre
         FROM productos p
         LEFT JOIN categorias c ON c.id = p.categoria_id
         WHERE p.activo = 1
         ORDER BY p.nombre`
      )
      .all();
  }
  res.json(rows);
});

app.get('/api/productos/barcode/:code', (req, res) => {
  const code = req.params.code.trim();
  const product = db
    .prepare(
      `SELECT p.*, c.nombre as categoria_nombre
       FROM productos p
       LEFT JOIN categorias c ON c.id = p.categoria_id
       WHERE p.codigo_barras = ? AND p.activo = 1`
    )
    .get(code);
  if (!product) {
    return res.status(404).json({ found: false, codigo_barras: code });
  }
  res.json({ found: true, producto: product });
});

app.post('/api/productos', (req, res) => {
  try {
    const {
      codigo_barras = null,
      nombre,
      categoria_id = null,
      precio_compra = 0,
      precio_venta,
      stock_actual = 1,
      stock_minimo = 5,
      unidad = 'und',
    } = req.body;

    if (!nombre || precio_venta === undefined || Number(precio_venta) < 0) {
      return res.status(400).json({ error: 'Nombre y precio de venta válidos son obligatorios' });
    }

    const cleanCode = codigo_barras ? String(codigo_barras).trim() : null;
    const stmt = db.prepare(
      `INSERT INTO productos (codigo_barras, nombre, categoria_id, precio_compra, precio_venta, stock_actual, stock_minimo, unidad)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const info = stmt.run(
      cleanCode || null,
      String(nombre).trim(),
      categoria_id || null,
      Number(precio_compra) || 0,
      Number(precio_venta),
      Number(stock_actual) || 0,
      Number(stock_minimo) || 5,
      unidad
    );

    syncStockAlerts(db);
    const created = db
      .prepare(
        `SELECT p.*, c.nombre as categoria_nombre
         FROM productos p LEFT JOIN categorias c ON c.id = p.categoria_id
         WHERE p.id = ?`
      )
      .get(info.lastInsertRowid);

    broadcast('inventory_updated', { action: 'created', producto: created });
    res.status(201).json(created);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Error creando producto';
    res.status(400).json({ error: msg.includes('UNIQUE') ? 'Ya existe un producto con ese código de barras' : msg });
  }
});

app.put('/api/productos/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const { codigo_barras, nombre, categoria_id, precio_compra, precio_venta, stock_actual, stock_minimo, unidad } =
      req.body;
    db.prepare(
      `UPDATE productos
       SET codigo_barras = ?, nombre = ?, categoria_id = ?, precio_compra = ?, precio_venta = ?,
           stock_actual = ?, stock_minimo = ?, unidad = ?, updated_at = datetime('now', 'localtime')
       WHERE id = ?`
    ).run(
      codigo_barras ? String(codigo_barras).trim() : null,
      String(nombre).trim(),
      categoria_id || null,
      Number(precio_compra) || 0,
      Number(precio_venta),
      Number(stock_actual),
      Number(stock_minimo) || 5,
      unidad || 'und',
      id
    );

    syncStockAlerts(db);
    const updated = db
      .prepare(
        `SELECT p.*, c.nombre as categoria_nombre
         FROM productos p LEFT JOIN categorias c ON c.id = p.categoria_id
         WHERE p.id = ?`
      )
      .get(id);
    broadcast('inventory_updated', { action: 'updated', producto: updated });
    res.json(updated);
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Error actualizando producto' });
  }
});

app.patch('/api/productos/:id/stock', (req, res) => {
  const id = Number(req.params.id);
  const delta = Number(req.body.delta || 0);
  db.prepare(
    `UPDATE productos SET stock_actual = MAX(0, stock_actual + ?), updated_at = datetime('now', 'localtime') WHERE id = ?`
  ).run(delta, id);
  syncStockAlerts(db);
  const updated = db.prepare('SELECT * FROM productos WHERE id = ?').get(id);
  broadcast('inventory_updated', { action: 'stock', producto: updated });
  res.json(updated);
});

app.delete('/api/productos/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare(
    `UPDATE productos SET activo = 0, codigo_barras = NULL, updated_at = datetime('now', 'localtime') WHERE id = ?`
  ).run(id);
  syncStockAlerts(db);
  broadcast('inventory_updated', { action: 'deleted', id });
  res.json({ ok: true });
});

// ==================== ALERTAS DE STOCK ====================
app.get('/api/alertas', (_req, res) => {
  res.json(getActiveAlerts());
});

// ==================== VENTAS ====================
app.get('/api/ventas', (req, res) => {
  const limit = Math.min(Number(req.query.limit || 40), 200);
  const ventas = db
    .prepare(
      `SELECT v.*, mp.nombre as metodo_pago_nombre, mp.codigo as metodo_pago_codigo,
              cf.nombre as cliente_fiado_nombre
       FROM ventas v
       JOIN metodos_pago mp ON mp.id = v.metodo_pago_id
       LEFT JOIN clientes_fiados cf ON cf.id = v.cliente_fiado_id
       ORDER BY v.created_at DESC, v.id DESC
       LIMIT ?`
    )
    .all(limit) as Array<Record<string, unknown>>;

  const getItems = db.prepare(
    `SELECT dv.*, p.nombre as producto_nombre
     FROM detalle_ventas dv
     JOIN productos p ON p.id = dv.producto_id
     WHERE dv.venta_id = ?`
  );

  const enriched = ventas.map((v) => ({
    ...v,
    items: getItems.all(v.id as number),
  }));
  res.json(enriched);
});

app.post('/api/ventas', (req, res) => {
  try {
    const {
      items,
      metodo_pago_id,
      metodo_pago_codigo,
      descuento = 0,
      efectivo_recibido = null,
      pagos_mixtos = [],
      cliente_fiado_id = null,
      origen = 'pc',
      notas = '',
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'El carrito está vacío' });
    }

    let resolvedMetodoId = metodo_pago_id;
    let resolvedCodigo = metodo_pago_codigo;
    if (!resolvedMetodoId && metodo_pago_codigo) {
      const mp = db.prepare('SELECT id, codigo FROM metodos_pago WHERE codigo = ?').get(metodo_pago_codigo) as
        | { id: number; codigo: string }
        | undefined;
      if (mp) {
        resolvedMetodoId = mp.id;
        resolvedCodigo = mp.codigo;
      }
    } else if (resolvedMetodoId && !resolvedCodigo) {
      const mp = db.prepare('SELECT codigo FROM metodos_pago WHERE id = ?').get(resolvedMetodoId) as
        | { codigo: string }
        | undefined;
      resolvedCodigo = mp?.codigo;
    }

    if (!resolvedMetodoId) {
      return res.status(400).json({ error: 'Método de pago inválido' });
    }

    let subtotal = 0;
    const verifiedItems: Array<{ producto_id: number; cantidad: number; precio_unitario: number; subtotal: number }> = [];

    for (const item of items) {
      const prod = db
        .prepare('SELECT id, precio_venta, stock_actual FROM productos WHERE id = ?')
        .get(item.producto_id) as { id: number; precio_venta: number; stock_actual: number } | undefined;
      if (!prod) {
        return res.status(404).json({ error: `Producto ${item.producto_id} no encontrado` });
      }
      const cantidad = Math.max(1, Number(item.cantidad) || 1);
      const precioUnit = item.precio_unitario !== undefined ? Number(item.precio_unitario) : prod.precio_venta;
      const lineSub = precioUnit * cantidad;
      subtotal += lineSub;
      verifiedItems.push({ producto_id: prod.id, cantidad, precio_unitario: precioUnit, subtotal: lineSub });
    }

    const total = Math.max(0, subtotal - (Number(descuento) || 0));
    const cambio =
      efectivo_recibido !== null && Number(efectivo_recibido) > total
        ? Number(efectivo_recibido) - total
        : 0;
    const esFiado = resolvedCodigo === 'fiado' ? 1 : 0;

    if (esFiado && !cliente_fiado_id) {
      return res.status(400).json({ error: 'Selecciona un cliente para registrar el fiado' });
    }

    db.exec('BEGIN');
    try {
      const insertVenta = db.prepare(
        `INSERT INTO ventas (subtotal, descuento, total, metodo_pago_id, efectivo_recibido, cambio, cliente_fiado_id, es_fiado, origen, notas)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const ventaInfo = insertVenta.run(
        subtotal,
        Number(descuento) || 0,
        total,
        resolvedMetodoId,
        efectivo_recibido !== null ? Number(efectivo_recibido) : null,
        cambio,
        cliente_fiado_id || null,
        esFiado,
        origen,
        notas
      );
      const ventaId = Number(ventaInfo.lastInsertRowid);

      const insertDetalle = db.prepare(
        `INSERT INTO detalle_ventas (venta_id, producto_id, cantidad, precio_unitario, subtotal)
         VALUES (?, ?, ?, ?, ?)`
      );
      const updateStock = db.prepare(
        `UPDATE productos SET stock_actual = MAX(0, stock_actual - ?), updated_at = datetime('now', 'localtime') WHERE id = ?`
      );

      for (const vi of verifiedItems) {
        insertDetalle.run(ventaId, vi.producto_id, vi.cantidad, vi.precio_unitario, vi.subtotal);
        updateStock.run(vi.cantidad, vi.producto_id);
      }

      if (resolvedCodigo === 'mixto' && Array.isArray(pagos_mixtos) && pagos_mixtos.length > 0) {
        const insertPago = db.prepare(
          `INSERT INTO pagos_venta (venta_id, metodo_pago_id, monto) VALUES (?, ?, ?)`
        );
        for (const p of pagos_mixtos) {
          if (Number(p.monto) > 0) {
            insertPago.run(ventaId, Number(p.metodo_pago_id), Number(p.monto));
          }
        }
      }

      if (esFiado && cliente_fiado_id) {
        db.prepare(
          `UPDATE clientes_fiados SET saldo_pendiente = saldo_pendiente + ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
        ).run(total, cliente_fiado_id);
        db.prepare(
          `INSERT INTO movimientos_fiados (cliente_id, tipo, monto, venta_id, notas)
           VALUES (?, 'fiado', ?, ?, ?)`
        ).run(cliente_fiado_id, total, ventaId, notas || `Venta #${ventaId}`);
      }

      syncStockAlerts(db);
      db.exec('COMMIT');

      const mpName =
        (db.prepare('SELECT nombre FROM metodos_pago WHERE id = ?').get(resolvedMetodoId) as { nombre: string } | undefined)
          ?.nombre || resolvedCodigo || 'Efectivo';

      broadcast('sale_created', { ventaId, total, metodo: mpName, origen });
      res.status(201).json({ id: ventaId, total, cambio, ok: true });
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Error registrando venta' });
  }
});

// ==================== GASTOS ====================
app.get('/api/gastos', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT g.*, mp.nombre as metodo_pago_nombre
       FROM gastos g
       JOIN metodos_pago mp ON mp.id = g.metodo_pago_id
       ORDER BY g.created_at DESC, g.id DESC
       LIMIT 100`
    )
    .all();
  res.json(rows);
});

app.post('/api/gastos', (req, res) => {
  try {
    const { concepto, categoria = 'Operativo', monto, metodo_pago_id, metodo_pago_codigo, origen = 'pc', notas = '' } =
      req.body;
    if (!concepto || !monto || Number(monto) <= 0) {
      return res.status(400).json({ error: 'Concepto y monto válido son obligatorios' });
    }

    let resolvedMetodoId = metodo_pago_id;
    if (!resolvedMetodoId && metodo_pago_codigo) {
      const mp = db.prepare('SELECT id FROM metodos_pago WHERE codigo = ?').get(metodo_pago_codigo) as
        | { id: number }
        | undefined;
      resolvedMetodoId = mp?.id;
    }
    if (!resolvedMetodoId) {
      const ef = db.prepare(`SELECT id FROM metodos_pago WHERE codigo = 'efectivo'`).get() as { id: number };
      resolvedMetodoId = ef.id;
    }

    const info = db
      .prepare(
        `INSERT INTO gastos (concepto, categoria, monto, metodo_pago_id, origen, notas)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(String(concepto).trim(), categoria, Number(monto), resolvedMetodoId, origen, notas);

    const created = db
      .prepare(
        `SELECT g.*, mp.nombre as metodo_pago_nombre
         FROM gastos g JOIN metodos_pago mp ON mp.id = g.metodo_pago_id
         WHERE g.id = ?`
      )
      .get(info.lastInsertRowid);

    broadcast('expense_created', { gasto: created });
    res.status(201).json(created);
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Error registrando gasto' });
  }
});

// ==================== FIADOS (LIBRETA DIGITAL) ====================
app.get('/api/fiados', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM clientes_fiados ORDER BY saldo_pendiente DESC, nombre ASC')
    .all();
  res.json(rows);
});

app.post('/api/fiados', (req, res) => {
  const { nombre, telefono = '', notas = '' } = req.body;
  if (!nombre) return res.status(400).json({ error: 'Nombre requerido' });
  const info = db
    .prepare('INSERT INTO clientes_fiados (nombre, telefono, notas) VALUES (?, ?, ?)')
    .run(String(nombre).trim(), String(telefono).trim(), String(notas).trim());
  const created = db.prepare('SELECT * FROM clientes_fiados WHERE id = ?').get(info.lastInsertRowid);
  broadcast('fiados_updated', { cliente: created });
  res.status(201).json(created);
});

app.post('/api/fiados/:id/abono', (req, res) => {
  const id = Number(req.params.id);
  const { monto, metodo_pago_id, notas = 'Abono en caja' } = req.body;
  if (!monto || Number(monto) <= 0) return res.status(400).json({ error: 'Monto inválido' });

  db.prepare(
    `UPDATE clientes_fiados
     SET saldo_pendiente = MAX(0, saldo_pendiente - ?), updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(Number(monto), id);

  db.prepare(
    `INSERT INTO movimientos_fiados (cliente_id, tipo, monto, metodo_pago_id, notas)
     VALUES (?, 'abono', ?, ?, ?)`
  ).run(id, Number(monto), metodo_pago_id || null, notas);

  const updated = db.prepare('SELECT * FROM clientes_fiados WHERE id = ?').get(id);
  broadcast('fiados_updated', { cliente: updated });
  res.json(updated);
});

// ==================== CARLA AI LOCAL NLP ====================
app.post('/api/carla/interpret', (req, res) => {
  const text = String(req.body.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Texto vacío' });

  const productos = db.prepare('SELECT * FROM productos WHERE activo = 1').all() as unknown as Producto[];
  const alertas = getActiveAlerts();
  const reporteHoy = getDailyReport();

  const result = processCarlaCommand(text, { productos, alertas, reporteHoy });
  res.json(result);
});

// ==================== REPORTES Y RESPALDO ====================
app.get('/api/reportes/diario', (req, res) => {
  const fecha = req.query.fecha ? String(req.query.fecha) : undefined;
  res.json(getDailyReport(fecha));
});

app.get('/api/backup/sqlite', (_req, res) => {
  const dbPath = getDbPath();
  const filename = `la-ceiba-respaldo-${new Date().toLocaleDateString('en-CA')}.sqlite`;
  res.download(dbPath, filename);
});

// ==================== SYNC MÓVIL, ACCESO REMOTO & APK ====================
app.get('/api/sync/info', async (_req, res) => {
  const ip = getLocalIPv4();
  const webPort = fs.existsSync(path.resolve(process.cwd(), 'dist/index.html')) ? PORT : 5173;
  const pin = getRemotePin();
  const webUrl = `http://${ip}:${webPort}`;
  const apiUrl = `http://${ip}:${PORT}`;
  const wsUrl = `ws://${ip}:${PORT}/ws`;

  const apkPath = path.resolve(process.cwd(), 'public/downloads/la-ceiba-pos.apk');
  const apkAvailable = fs.existsSync(apkPath);
  const apkDownloadUrl = `${apiUrl}/api/sync/download-apk`;

  const localPairingUrl = `${webUrl}/?server=${encodeURIComponent(apiUrl)}&pin=${encodeURIComponent(pin)}`;

  const qrDataUrl = await QRCode.toDataURL(localPairingUrl, {
    width: 260,
    margin: 2,
    color: { dark: '#064e3b', light: '#ecfdf5' },
  });

  const apkQrDataUrl = await QRCode.toDataURL(apkDownloadUrl, {
    width: 220,
    margin: 2,
    color: { dark: '#064e3b', light: '#ecfdf5' },
  });

  const tunnelState = remoteTunnel.getState();
  let remoteMagicUrl: string | null = null;
  let remoteQrDataUrl: string | null = null;
  if (tunnelState.status === 'active' && tunnelState.url) {
    remoteMagicUrl = `${tunnelState.url}/?server=${encodeURIComponent(tunnelState.url)}&pin=${encodeURIComponent(pin)}`;
    remoteQrDataUrl = await QRCode.toDataURL(remoteMagicUrl, {
      width: 260,
      margin: 2,
      color: { dark: '#064e3b', light: '#ecfdf5' },
    });
  }

  res.json({
    ip,
    port: PORT,
    webUrl,
    apiUrl,
    wsUrl,
    apkAvailable,
    apkDownloadUrl,
    apkQrDataUrl,
    qrDataUrl,
    connectedClients: wss.clients.size,
    remotePin: pin,
    remote: {
      status: tunnelState.status,
      url: tunnelState.url,
      magicUrl: remoteMagicUrl,
      qrDataUrl: remoteQrDataUrl,
      error: tunnelState.error,
      startedAt: tunnelState.startedAt,
    },
  });
});

app.post('/api/sync/remote/start', async (_req, res) => {
  const state = await remoteTunnel.start(PORT);
  broadcast('remote_updated', state);
  res.json(state);
});

app.post('/api/sync/remote/stop', (_req, res) => {
  const state = remoteTunnel.stop();
  broadcast('remote_updated', state);
  res.json(state);
});

app.put('/api/sync/pin', (req, res) => {
  const pin = String(req.body?.pin || '').trim();
  if (!/^\d{4,6}$/.test(pin)) {
    return res.status(400).json({ error: 'El PIN debe tener entre 4 y 6 dígitos numéricos' });
  }
  db.prepare(
    `INSERT INTO configuracion (clave, valor, updated_at) VALUES ('remote_pin', ?, datetime('now', 'localtime'))
     ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, updated_at = datetime('now', 'localtime')`
  ).run(pin);
  broadcast('remote_updated', { pinUpdated: true });
  res.json({ ok: true, remotePin: pin });
});

app.get('/api/sync/download-apk', (_req, res) => {
  const apkPath = path.resolve(process.cwd(), 'public/downloads/la-ceiba-pos.apk');
  if (fs.existsSync(apkPath)) {
    return res.download(apkPath, 'La-Ceiba-POS.apk');
  }
  res.status(404).json({
    error: 'APK aún no compilado en public/downloads/la-ceiba-pos.apk',
    hint: 'Compila con Capacitor (npx cap sync android && ./gradlew assembleRelease) y copia el .apk en public/downloads/la-ceiba-pos.apk, o instala la PWA directamente desde el navegador del celular.',
  });
});

// Serve built frontend in production / standalone Windows mode
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

server.listen(PORT, '0.0.0.0', () => {
  const ip = getLocalIPv4();
  console.log(`\n🌳 La Ceiba POS — Servidor Local Offline activo`);
  console.log(`   PC Local:   http://localhost:${PORT}`);
  console.log(`   Red Wi-Fi:  http://${ip}:${PORT}`);
  console.log(`   SQLite DB:  ${getDbPath()}\n`);
});

process.on('SIGINT', () => {
  remoteTunnel.stop();
  process.exit(0);
});
process.on('SIGTERM', () => {
  remoteTunnel.stop();
  process.exit(0);
});
