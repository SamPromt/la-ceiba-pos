import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

let dbInstance: DatabaseSync | null = null;
let currentDbPath: string = '';

export function getDbPath(): string {
  if (currentDbPath) return currentDbPath;
  const dataDir = process.env.CEIBA_DATA_DIR || path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  currentDbPath = path.join(dataDir, 'la-ceiba.sqlite');
  return currentDbPath;
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  const dbPath = getDbPath();
  dbInstance = new DatabaseSync(dbPath);
  dbInstance.exec('PRAGMA foreign_keys = ON;');
  dbInstance.exec('PRAGMA journal_mode = WAL;');
  runMigrations(dbInstance);
  return dbInstance;
}

function runMigrations(db: DatabaseSync) {
  const migrationFile = path.resolve(
    process.cwd(),
    'src/core/database/migrations/001_initial.sql'
  );
  if (fs.existsSync(migrationFile)) {
    const sql = fs.readFileSync(migrationFile, 'utf-8');
    db.exec(sql);
  }
}

export function syncStockAlerts(db: DatabaseSync) {
  // Recalculate intelligent reorder suggestions based on 7-day sales velocity + min stock
  const products = db
    .prepare(
      `SELECT p.id, p.stock_actual, p.stock_minimo,
        COALESCE((
          SELECT SUM(dv.cantidad)
          FROM detalle_ventas dv
          JOIN ventas v ON v.id = dv.venta_id
          WHERE dv.producto_id = p.id
            AND v.created_at >= datetime('now', 'localtime', '-7 days')
        ), 0) AS rotacion_7d
       FROM productos p
       WHERE p.activo = 1`
    )
    .all() as Array<{
    id: number;
    stock_actual: number;
    stock_minimo: number;
    rotacion_7d: number;
  }>;

  const upsertAlert = db.prepare(
    `INSERT INTO alertas_stock (producto_id, tipo, stock_actual, sugerencia_pedido, estado, updated_at)
     VALUES (?, ?, ?, ?, 'activa', datetime('now', 'localtime'))
     ON CONFLICT(producto_id) DO UPDATE SET
       tipo = excluded.tipo,
       stock_actual = excluded.stock_actual,
       sugerencia_pedido = excluded.sugerencia_pedido,
       estado = 'activa',
       updated_at = datetime('now', 'localtime')`
  );

  const resolveAlert = db.prepare(
    `UPDATE alertas_stock
     SET estado = 'resuelta', stock_actual = ?, updated_at = datetime('now', 'localtime')
     WHERE producto_id = ? AND estado = 'activa'`
  );

  for (const p of products) {
    if (p.stock_actual <= p.stock_minimo) {
      const tipo = p.stock_actual <= 0 ? 'agotado' : 'bajo';
      // Intelligent suggestion: max of (min*3, 14-day projected rotation), rounded up to clean pack size
      const targetStock = Math.max(p.stock_minimo * 3, Math.ceil(p.rotacion_7d * 2), 12);
      const needed = Math.max(targetStock - Math.max(p.stock_actual, 0), 6);
      const sugerencia = Math.ceil(needed / 6) * 6; // multiple of 6 (six-pack / half-dozen friendly)
      upsertAlert.run(p.id, tipo, p.stock_actual, sugerencia);
    } else {
      resolveAlert.run(p.stock_actual, p.id);
    }
  }
}
