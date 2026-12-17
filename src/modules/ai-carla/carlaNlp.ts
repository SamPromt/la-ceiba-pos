import type { Producto, CarlaAction, AlertaStock, ReporteDiario } from '../../core/types/index.ts';

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!.,;:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const SPANISH_NUMBERS: Record<string, number> = {
  un: 1,
  una: 1,
  uno: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  docena: 12,
  quince: 15,
  veinte: 20,
  treinta: 30,
  cincuenta: 50,
};

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (b.includes(a) || a.includes(b)) {
    return 0.85;
  }
  const dist = levenshtein(a, b);
  return 1 - dist / Math.max(a.length, b.length);
}

function parseMoney(text: string): number | null {
  // Handle "20 mil", "15.000", "$15,000", "20000", "quince mil"
  const norm = normalizeText(text);

  // Check "<word> mil"
  const wordMil = norm.match(/\b(un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|quince|veinte|treinta|cincuenta)\s+mil\b/);
  if (wordMil) {
    const base = SPANISH_NUMBERS[wordMil[1]] || 1;
    return base * 1000;
  }

  // Check "<number> mil"
  const numMil = norm.match(/\b(\d+(?:[.,]\d+)?)\s*mil\b/);
  if (numMil) {
    const val = parseFloat(numMil[1].replace(',', '.'));
    if (!Number.isNaN(val)) return Math.round(val * 1000);
  }

  // Check Colombian formatted numbers like 15.000 or 25000
  const formatted = text.match(/\$?\s*(\d{1,3}(?:[.,]\d{3})+|\d{3,7})\b/);
  if (formatted) {
    const digits = formatted[1].replace(/[.,]/g, '');
    const val = parseInt(digits, 10);
    if (!Number.isNaN(val) && val > 0) return val;
  }

  return null;
}

function detectPaymentMethod(norm: string): string | undefined {
  if (norm.includes('nequi')) return 'nequi';
  if (norm.includes('daviplata') || norm.includes('davi')) return 'daviplata';
  if (norm.includes('bancolombia') || norm.includes('transferencia')) return 'bancolombia';
  if (norm.includes('tarjeta') || norm.includes('datafono')) return 'tarjeta';
  if (norm.includes('fiado') || norm.includes('fiao') || norm.includes('libreta')) return 'fiado';
  if (norm.includes('efectivo') || norm.includes('caja')) return 'efectivo';
  return undefined;
}

function findBestProduct(query: string, productos: Producto[]): { producto: Producto; score: number } | null {
  const qNorm = normalizeText(query)
    .replace(/\b(de|del|la|el|los|las|a|al|por|en|con|venta|carrito|cuenta|nequi|daviplata|efectivo|bancolombia|tarjeta|transferencia)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!qNorm || qNorm.length < 2) return null;
  const qTokens = qNorm.split(' ').filter((t) => t.length >= 2);
  if (qTokens.length === 0) return null;

  let best: { producto: Producto; score: number } | null = null;

  for (const prod of productos) {
    if (!prod.activo) continue;
    const pNorm = normalizeText(prod.nombre);
    const pTokens = pNorm.split(' ');

    // Exact substring boost
    if (pNorm.includes(qNorm)) {
      const score = 0.92 + Math.min(0.08, qNorm.length / Math.max(pNorm.length, 1) * 0.08);
      if (!best || score > best.score) best = { producto: prod, score };
      continue;
    }

    // Token-by-token fuzzy match (handles plurals like "gaseosas" -> "gaseosa")
    let matchedWeight = 0;
    for (const qt of qTokens) {
      const qtSingular = qt.endsWith('s') && qt.length > 3 ? qt.slice(0, -1) : qt;
      let bestTokenSim = 0;
      for (const pt of pTokens) {
        const ptSingular = pt.endsWith('s') && pt.length > 3 ? pt.slice(0, -1) : pt;
        const sim = Math.max(similarity(qt, pt), similarity(qtSingular, ptSingular));
        if (sim > bestTokenSim) bestTokenSim = sim;
      }
      if (bestTokenSim >= 0.72) {
        matchedWeight += bestTokenSim;
      }
    }

    const score = matchedWeight / qTokens.length;
    if (score >= 0.65 && (!best || score > best.score)) {
      best = { producto: prod, score };
    }
  }

  return best;
}

function extractItemsFromPhrase(phrase: string, productos: Producto[]): Array<{ producto: Producto; cantidad: number }> {
  // Remove payment method suffix and trailing sale phrases
  const cleaned = normalizeText(phrase)
    .replace(/^(oye\s+|hola\s+)?carla\b/i, '')
    .replace(/\b(anota|agrega|agregar|añade|pon|ponme|vende|vender|venta de|registra venta de|cobra|cobrar|quiero|dame)\b/g, '')
    .replace(/\b(a la venta|al carrito|en la venta|por favor|porfa)\b/g, '')
    .replace(/\b(por|con|en)\s+(nequi|daviplata|efectivo|bancolombia|transferencia|tarjeta|fiado)\b/g, '')
    .trim();

  // Split by " y ", " + ", ","
  const segments = cleaned
    .split(/\s+y\s+|\s*\+\s*|,\s*/g)
    .map((s) => s.trim())
    .filter(Boolean);

  const items: Array<{ producto: Producto; cantidad: number }> = [];

  for (const seg of segments) {
    let cantidad = 1;
    let productQuery = seg;

    // Leading integer: "2 gaseosas coca cola"
    const numMatch = seg.match(/^(\d+)\s+(.+)$/);
    if (numMatch) {
      cantidad = Math.max(1, parseInt(numMatch[1], 10));
      productQuery = numMatch[2];
    } else {
      // Leading Spanish number word: "dos gaseosas coca cola"
      const wordMatch = seg.match(/^([a-z]+)\s+(.+)$/);
      if (wordMatch && SPANISH_NUMBERS[wordMatch[1]] !== undefined) {
        cantidad = SPANISH_NUMBERS[wordMatch[1]];
        productQuery = wordMatch[2];
      }
    }

    const match = findBestProduct(productQuery, productos);
    if (match) {
      const existing = items.find((i) => i.producto.id === match.producto.id);
      if (existing) {
        existing.cantidad += cantidad;
      } else {
        items.push({ producto: match.producto, cantidad });
      }
    }
  }

  return items;
}

export function formatCOP(value: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value);
}

export function processCarlaCommand(
  rawText: string,
  context: {
    productos: Producto[];
    alertas: AlertaStock[];
    reporteHoy?: ReporteDiario;
  }
): CarlaAction {
  const norm = normalizeText(rawText);
  const paymentCode = detectPaymentMethod(norm);

  // 1. Intent: Stock / agotados query
  if (
    /\b(agotad\w*|agotars\w*|falta\w*|stock bajo|por acabars\w*|reponer|pedido|inventario bajo)\b/.test(norm)
  ) {
    const active = context.alertas.filter((a) => a.estado === 'activa');
    if (active.length === 0) {
      return {
        intent: 'stock_query',
        confidence: 0.95,
        reply: '¡Todo el inventario está al día! No hay productos agotados ni en stock bajo en este momento.',
        queryData: [],
      };
    }
    const resumen = active
      .slice(0, 6)
      .map((a) => `• ${a.mensaje}`)
      .join('\n');
    return {
      intent: 'stock_query',
      confidence: 0.95,
      reply: `Encontré ${active.length} alerta(s) de inventario:\n${resumen}`,
      queryData: active,
    };
  }

  // 2. Intent: Sales / revenue query ("¿cuánto hemos vendido hoy en Nequi?")
  if (
    /\b(cuanto|vendido|ventas|caja|resumen|total hoy|ganancia)\b/.test(norm) &&
    !/\b(vende|vender|anota|agrega|gasto)\b/.test(norm)
  ) {
    const rep = context.reporteHoy;
    if (!rep) {
      return {
        intent: 'sales_query',
        confidence: 0.85,
        reply: 'No pude consultar el resumen de hoy todavía. Intenta nuevamente en un segundo.',
      };
    }
    if (paymentCode) {
      const m = rep.por_metodo_pago.find((p) => p.codigo === paymentCode);
      if (m) {
        return {
          intent: 'sales_query',
          confidence: 0.95,
          reply: `Hoy hemos vendido ${formatCOP(m.total_ventas)} por ${m.nombre} (gastos: ${formatCOP(m.total_gastos)}, neto: ${formatCOP(m.neto)}).`,
          queryData: m,
        };
      }
    }
    return {
      intent: 'sales_query',
      confidence: 0.92,
      reply: `Hoy llevamos ${rep.cantidad_ventas} venta(s) por un total de ${formatCOP(rep.total_ventas)}, gastos por ${formatCOP(rep.total_gastos)} y un flujo neto de ${formatCOP(rep.flujo_neto)}.`,
      queryData: rep,
    };
  }

  // 3. Intent: Register Expense ("Carla, registra un gasto de 15.000 en bolsas")
  if (/\b(gasto|gaste|pago de|pague|salida|comprar|egreso)\b/.test(norm)) {
    const monto = parseMoney(rawText);
    if (!monto) {
      return {
        intent: 'unknown',
        confidence: 0.4,
        reply: 'Entendí que quieres registrar un gasto, pero no escuché el valor. Ejemplo: "Carla, registra un gasto de 15.000 en bolsas".',
      };
    }

    // Extract concept after "en ", "de ", "para "
    let concepto = 'Gasto general';
    const conceptMatch = rawText.match(/\b(?:en|para)\s+([^.,;]+?)(?:\s+(?:por|con|desde)\s+(?:nequi|daviplata|efectivo|bancolombia|tarjeta|caja))?$/i);
    if (conceptMatch && conceptMatch[1].trim().length > 1) {
      concepto = conceptMatch[1].trim();
    } else {
      const afterAmount = norm
        .replace(/^(oye\s+|hola\s+)?carla\b/, '')
        .replace(/\b(registra|anota|un|gasto|de|por|pesos|mil|efectivo|nequi|daviplata|bancolombia|tarjeta|caja)\b/g, ' ')
        .replace(/\d+[.,\d]*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (afterAmount.length > 2) {
        concepto = afterAmount.charAt(0).toUpperCase() + afterAmount.slice(1);
      }
    }

    const metodo = paymentCode || 'efectivo';
    const categoria = /\b(hielo|bolsas?|insumos?|empaques?)\b/i.test(concepto)
      ? 'Insumos'
      : /\b(luz|agua|internet|arriendo|servicios?)\b/i.test(concepto)
      ? 'Servicios'
      : /\b(proveedores?|pedidos?|mercancia|surtido)\b/i.test(concepto)
      ? 'Proveedores'
      : 'Operativo';

    return {
      intent: 'register_expense',
      confidence: 0.93,
      reply: `Listo para registrar gasto: "${concepto}" por ${formatCOP(monto)} (${metodo.toUpperCase()}). ¿Confirmas?`,
      expense: {
        concepto,
        monto,
        categoria,
        metodo_pago_codigo: metodo,
      },
    };
  }

  // 4. Intent: Sale / Add to cart
  const items = extractItemsFromPhrase(rawText, context.productos);
  if (items.length > 0) {
    const isDirectSale = /\b(vende|vender|cobra|cobrar|factur)\b/.test(norm) || Boolean(paymentCode);
    const total = items.reduce((acc, it) => acc + it.producto.precio_venta * it.cantidad, 0);
    const desc = items.map((i) => `${i.cantidad}x ${i.producto.nombre}`).join(', ');

    if (isDirectSale) {
      const metodo = paymentCode || 'efectivo';
      return {
        intent: 'quick_sale',
        confidence: 0.92,
        reply: `Venta rápida lista: ${desc} — Total ${formatCOP(total)} por ${metodo.toUpperCase()}. Confirma para registrar.`,
        items,
        metodo_pago_codigo: metodo,
      };
    }

    return {
      intent: 'add_to_cart',
      confidence: 0.9,
      reply: `Encontré ${desc} (${formatCOP(total)}). Confirma para agregarlo al carrito.`,
      items,
    };
  }

  return {
    intent: 'unknown',
    confidence: 0.2,
    reply:
      'No logré identificar los productos o la acción. Prueba con: "Anota dos Coca-Cola", "Vende un pan y un jugo por Nequi", "Registra un gasto de 15.000 en bolsas" o "¿Qué productos están por agotarse?".',
  };
}
