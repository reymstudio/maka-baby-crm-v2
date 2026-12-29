import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  formatCurrency,
  formatDateSimple,
  formatMonthKeyLabel,
  getBogotaTodayYMD,
  getMonthKey,
} from '@/lib/utils';
import { computeDashboardMetrics, resolveClientDisplayName } from '@/lib/dashboard-metrics';
import type { Client, Sale } from '@/types';

test('Fase 2 Frontend — zona horaria America/Bogota evita salto de día/mes a las 20:30 COT (01:30 UTC)', () => {
  // 31 de diciembre de 2026 a las 20:30 en Colombia = 1 de enero de 2027 a las 01:30 UTC
  const lateNightBogota = new Date('2027-01-01T01:30:00.000Z');

  assert.equal(getBogotaTodayYMD(lateNightBogota), '2026-12-31');
  assert.equal(formatDateSimple('2027-01-01T01:30:00.000Z'), '31/12/2026');
  assert.equal(getMonthKey('2027-01-01T01:30:00.000Z'), '2026-12');
  assert.equal(formatMonthKeyLabel('2026-12'), 'Diciembre 2026');

  // Fechas vacías o corruptas van a Sin fecha, nunca a HOY
  assert.equal(getMonthKey(''), '0000-00');
  assert.equal(formatMonthKeyLabel('0000-00'), 'Sin fecha');
  assert.equal(formatDateSimple('no-es-fecha'), 'Sin fecha');
});

test('Fase 2 Frontend — computeDashboardMetrics excluye Cancelado, respeta mes local y resuelve clientMap O(1)', () => {
  const clients: Client[] = [
    {
      id: 'c1',
      name: 'Laura Gómez',
      commercialName: 'Boutique Bebé Feliz',
      phone: '(300) 1112233',
      createdAt: '2026-12-05T15:00:00.000Z',
    },
  ];
  const clientMap = new Map(clients.map((c) => [c.id, c]));

  const sales: Sale[] = [
    {
      id: 's1',
      saleNumber: '2026-001',
      clientId: 'c1',
      clientName: 'Nombre Antiguo Desactualizado',
      items: [{ id: '1', description: 'Cuna', quantity: 1, price: 100000 }],
      subtotal: 100000,
      discount: 10000,
      grandTotal: 90000,
      date: '2026-12-10T23:00:00.000Z',
      paid: true,
      paymentDate: '2026-12-31',
      status: 'Pagado',
    },
    {
      id: 's2',
      saleNumber: '2026-002',
      clientId: 'c1',
      items: [{ id: '1', description: 'Manta', quantity: 1, price: 40000 }],
      subtotal: 40000,
      discount: 0,
      grandTotal: 40000,
      date: '2026-12-15T14:00:00.000Z',
      paid: false,
      paymentDate: null,
      status: 'Pendiente',
    },
    {
      id: 's3',
      saleNumber: '2026-003',
      clientId: 'c1',
      items: [{ id: '1', description: 'Anulada', quantity: 1, price: 500000 }],
      subtotal: 500000,
      discount: 0,
      grandTotal: 500000,
      date: '2026-12-20T14:00:00.000Z',
      paid: false,
      paymentDate: null,
      status: 'Cancelado',
    },
  ];

  // Referencia: 31 de diciembre de 2026 21:00 COT (02:00 UTC del 1 ene 2027)
  const metrics = computeDashboardMetrics(
    sales,
    clients,
    clientMap,
    new Date('2027-01-01T02:00:00.000Z')
  );

  assert.equal(metrics.currentYear, 2026);
  assert.equal(metrics.currentMonthIndex, 11); // Diciembre
  assert.equal(metrics.monthSalesCount, 2); // s1 y s2 (s3 Cancelado excluida)
  assert.equal(metrics.monthTotal, 90000);
  assert.equal(metrics.pendingTotal, 40000);
  assert.equal(metrics.yearTotal, 90000);

  // Actividad reciente NO incluye ventas Canceladas y usa el nombre actualizado del clientMap
  assert.equal(
    metrics.recentActivity.some((a) => a.title.includes('2026-003')),
    false
  );
  assert.equal(resolveClientDisplayName(sales[0]!, clientMap), 'Boutique Bebé Feliz');
  assert.equal(formatCurrency(90000).includes('90.000'), true);
});

function hexToLuminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [
    number,
    number,
    number,
  ];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [hexToLuminance(a), hexToLuminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

test('Fase 2 Frontend — tokens de globals.css cumplen WCAG AA y clases base viven en @layer components', () => {
  const css = fs.readFileSync(path.join(process.cwd(), 'src/app/globals.css'), 'utf8');
  const token = (name: string): string => {
    const match = css.match(new RegExp(`--color-${name}:\\s*(#[0-9A-Fa-f]{6})`));
    assert.ok(match?.[1], `token --color-${name} definido`);
    return match[1];
  };

  // Texto normal ≥ 4.5:1, límites de controles y gráficos ≥ 3:1
  assert.ok(contrastRatio(token('primary'), '#FFFFFF') >= 4.5, 'primary con texto blanco');
  assert.ok(contrastRatio(token('muted'), token('background')) >= 4.5, 'muted sobre fondo');
  assert.ok(contrastRatio(token('muted'), token('sidebar')) >= 4.5, 'muted sobre sidebar');
  assert.ok(contrastRatio(token('danger'), '#FEF2F2') >= 4.5, 'danger sobre bg-red-50');
  assert.ok(contrastRatio(token('border'), '#FFFFFF') >= 3, 'borde de controles');
  for (const chartToken of ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-avg']) {
    assert.ok(
      contrastRatio(token(chartToken), token('sidebar')) >= 3,
      `${chartToken} sobre track sidebar >= 3:1`
    );
  }

  const componentsLayer = css.slice(css.indexOf('@layer components'));
  for (const cls of ['.glass-card', '.btn', '.btn-primary', '.btn-ghost', '.btn-icon', '.form-control']) {
    assert.ok(componentsLayer.includes(`${cls} {`), `${cls} dentro de @layer components`);
  }
  assert.match(css, /color-scheme:\s*light/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /cursor:\s*pointer/);
  assert.match(css, /text-base\s+sm:text-sm/);
});
