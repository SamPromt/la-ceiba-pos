import type { DatabaseSync } from 'node:sqlite';
import { syncStockAlerts } from './connection.ts';

export function seedDatabase(db: DatabaseSync) {
  // 1. Métodos de pago colombianos
  const metodos = [
    ['efectivo', 'Efectivo', 1],
    ['nequi', 'Nequi', 0],
    ['daviplata', 'Daviplata', 0],
    ['bancolombia', 'Transferencia Bancolombia', 0],
    ['tarjeta', 'Tarjeta', 0],
    ['mixto', 'Mixto', 1],
    ['fiado', 'Fiado (Libreta)', 0],
  ] as const;

  const insertMetodo = db.prepare(
    `INSERT OR IGNORE INTO metodos_pago (codigo, nombre, requiere_cambio) VALUES (?, ?, ?)`
  );
  for (const [codigo, nombre, reqCambio] of metodos) {
    insertMetodo.run(codigo, nombre, reqCambio);
  }

  // 2. Configuración inicial
  const configs = [
    ['nombre_tienda', 'Tienda La Ceiba'],
    ['ciudad', 'Colombia'],
    ['telefono_tienda', ''],
    ['moneda', 'COP'],
    ['mensaje_whatsapp_fiado', 'Hola {nombre}, te saludamos de Tienda La Ceiba 🌳. Te recordamos con cariño tu saldo pendiente de {saldo}. ¡Gracias por tu preferencia!'],
  ] as const;

  const insertConfig = db.prepare(
    `INSERT OR IGNORE INTO configuracion (clave, valor) VALUES (?, ?)`
  );
  for (const [k, v] of configs) {
    insertConfig.run(k, v);
  }

  // 3. Seed categorías y productos típicos de tienda colombiana si está vacía
  const prodCount = db.prepare('SELECT COUNT(*) as c FROM productos').get() as { c: number };
  if (prodCount.c === 0) {
    const categorias = [
      ['Bebidas', 'cup-soda', '#059669'],
      ['Panadería', 'croissant', '#d97706'],
      ['Snacks y Mecato', 'cookie', '#ea580c'],
      ['Abarrotes', 'shopping-basket', '#0284c7'],
      ['Lácteos y Huevos', 'milk', '#7c3aed'],
      ['Aseo', 'sparkles', '#0d9488'],
    ] as const;

    const insertCat = db.prepare(
      `INSERT OR IGNORE INTO categorias (nombre, icono, color) VALUES (?, ?, ?)`
    );
    for (const [nombre, icono, color] of categorias) {
      insertCat.run(nombre, icono, color);
    }

    const getCatId = (nombre: string) =>
      (db.prepare('SELECT id FROM categorias WHERE nombre = ?').get(nombre) as { id: number }).id;

    const bebidas = getCatId('Bebidas');
    const panaderia = getCatId('Panadería');
    const snacks = getCatId('Snacks y Mecato');
    const abarrotes = getCatId('Abarrotes');
    const lacteos = getCatId('Lácteos y Huevos');
    const aseo = getCatId('Aseo');

    const productos = [
      ['7702535010012', 'Gaseosa Coca-Cola 400ml', bebidas, 2300, 3500, 18, 6, 'und'],
      ['7702090031125', 'Gaseosa Postobón Manzana 400ml', bebidas, 2000, 3000, 2, 6, 'und'],
      ['7702090031149', 'Jugo Hit Mango 500ml', bebidas, 2100, 3200, 14, 5, 'und'],
      ['7702535010098', 'Agua Cristal 600ml', bebidas, 1100, 2000, 24, 8, 'und'],
      ['7702004000108', 'Pony Malta 330ml', bebidas, 1900, 3000, 0, 6, 'und'],
      ['7701001000011', 'Pan Aliñado Fresco', panaderia, 450, 800, 30, 10, 'und'],
      ['7701001000028', 'Pan de Bono', panaderia, 1400, 2500, 12, 5, 'und'],
      ['7702189050120', 'Papas Margarita Limón', snacks, 1800, 2800, 15, 5, 'und'],
      ['7702007001102', 'Galletas Festival Fresa', snacks, 1200, 2000, 4, 6, 'und'],
      ['7702001004512', 'Arroz Diana 500g', abarrotes, 2100, 2900, 20, 6, 'und'],
      ['7702001009982', 'Aceite Girasoli 500ml', abarrotes, 4800, 6500, 8, 4, 'und'],
      ['7702001012340', 'Café Sello Rojo 125g', abarrotes, 4200, 5800, 10, 4, 'und'],
      ['7702129001118', 'Leche Alquería Entera 1L', lacteos, 3900, 5200, 3, 5, 'und'],
      ['7702129002221', 'Huevos AA (Unidad)', lacteos, 500, 700, 60, 15, 'und'],
      ['7702006008811', 'Jabón Rey Barra', aseo, 2200, 3200, 9, 4, 'und'],
    ] as const;

    const insertProd = db.prepare(
      `INSERT OR IGNORE INTO productos
        (codigo_barras, nombre, categoria_id, precio_compra, precio_venta, stock_actual, stock_minimo, unidad)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const p of productos) {
      insertProd.run(...p);
    }

    // Seed sample frequent customer for Fiados
    db.prepare(
      `INSERT INTO clientes_fiados (nombre, telefono, saldo_pendiente, notas)
       VALUES ('Doña Marta (Vecina)', '3001234567', 12500, 'Paga los sábados')`
    ).run();
    db.prepare(
      `INSERT INTO clientes_fiados (nombre, telefono, saldo_pendiente, notas)
       VALUES ('Don Carlos (Taller)', '3109876543', 0, 'Cliente frecuente')`
    ).run();
  }

  syncStockAlerts(db);
}
