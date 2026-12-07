import { SALE_STATUS } from '@/config/app.config';
import type { Client, Sale } from '@/types';
import {
  MONTH_NAMES_ES,
  formatCurrency,
  formatDate,
  getBogotaYearMonth,
  parseDateValue,
} from '@/lib/utils';

export type IncomeTrend = { value: number; isPositive: boolean } | null;

export interface RawActivityCandidate {
  id: string;
  type: 'sale' | 'payment' | 'client';
  timestamp: number;
  date: Date | null;
  saleNumber?: string;
  displayName: string;
  amount?: number;
}

export interface FormattedActivityItem {
  id: string;
  type: 'sale' | 'payment' | 'client';
  title: string;
  desc: string;
  date: Date | null;
  amount?: string;
}

export interface DashboardMetrics {
  currentYear: number;
  currentMonthIndex: number;
  monthSalesCount: number;
  pendingTotal: number;
  monthTotal: number;
  prevMonthTotal: number;
  yearTotal: number;
  incomeTrend: IncomeTrend;
  recentActivity: FormattedActivityItem[];
  last4MonthsSummary: {
    data: Array<{ month: string; total: number }>;
    averageIncome: number;
    maxBarValue: number;
  };
  monthlySummary: Array<{ month: string; total: number; count: number }>;
}

export function resolveClientDisplayName(
  sale: Pick<Sale, 'clientId' | 'clientName' | 'clientSnapshot'>,
  clientMap: Map<string, Client>
): string {
  const live = clientMap.get(sale.clientId);
  return (
    live?.commercialName ||
    live?.name ||
    sale.clientSnapshot?.commercialName ||
    sale.clientSnapshot?.name ||
    sale.clientName ||
    'Cliente'
  );
}

export function computeDashboardMetrics(
  sales: Sale[],
  clients: Client[],
  clientMap: Map<string, Client>,
  referenceDate: Date = new Date()
): DashboardMetrics {
  const refParts = getBogotaYearMonth(referenceDate) ?? {
    year: referenceDate.getFullYear(),
    monthIndex: referenceDate.getMonth(),
    monthKey: '1970-01',
  };

  const currentYear = refParts.year;
  const currentMonthIndex = refParts.monthIndex;
  const prevMonthIndex = currentMonthIndex === 0 ? 11 : currentMonthIndex - 1;
  const prevYear = currentMonthIndex === 0 ? currentYear - 1 : currentYear;

  const activeSales = sales.filter((s) => s.status !== SALE_STATUS.CANCELADO);

  let monthSalesCount = 0;
  let pendingTotal = 0;
  let monthTotal = 0;
  let prevMonthTotal = 0;
  let yearTotal = 0;

  const paidByYearMonth = new Map<string, { total: number; count: number }>();

  for (const sale of activeSales) {
    const amount = Number(sale.grandTotal) || 0;
    const saleYm = getBogotaYearMonth(sale.date);
    if (saleYm && saleYm.year === currentYear && saleYm.monthIndex === currentMonthIndex) {
      monthSalesCount += 1;
    }

    if (!sale.paid) {
      pendingTotal += amount;
    } else if (sale.paymentDate) {
      const payYm = getBogotaYearMonth(sale.paymentDate);
      if (payYm) {
        if (payYm.year === currentYear && payYm.monthIndex === currentMonthIndex) {
          monthTotal += amount;
        }
        if (payYm.year === prevYear && payYm.monthIndex === prevMonthIndex) {
          prevMonthTotal += amount;
        }
        if (payYm.year === currentYear) {
          yearTotal += amount;
        }

        const bucket = paidByYearMonth.get(payYm.monthKey) ?? { total: 0, count: 0 };
        bucket.total += amount;
        bucket.count += 1;
        paidByYearMonth.set(payYm.monthKey, bucket);
      }
    }
  }

  let incomeTrend: IncomeTrend = null;
  if (prevMonthTotal > 0) {
    const diff = monthTotal - prevMonthTotal;
    incomeTrend = {
      value: Math.abs(Math.round((diff / prevMonthTotal) * 100)),
      isPositive: diff >= 0,
    };
  } else if (monthTotal > 0) {
    incomeTrend = { value: 100, isPositive: true };
  }

  const candidates: RawActivityCandidate[] = [];

  for (const sale of activeSales) {
    const saleDate = parseDateValue(sale.date);
    const displayName = resolveClientDisplayName(sale, clientMap);
    candidates.push({
      id: `${sale.id}-sale`,
      type: 'sale',
      timestamp: saleDate?.getTime() ?? 0,
      date: saleDate,
      saleNumber: sale.saleNumber,
      displayName,
      amount: Number(sale.grandTotal) || 0,
    });

    if (sale.paid && sale.paymentDate) {
      const payDate = parseDateValue(sale.paymentDate);
      candidates.push({
        id: `${sale.id}-payment`,
        type: 'payment',
        timestamp: payDate?.getTime() ?? 0,
        date: payDate,
        saleNumber: sale.saleNumber,
        displayName,
        amount: Number(sale.grandTotal) || 0,
      });
    }
  }

  for (const client of clients) {
    const createdDate = parseDateValue(client.createdAt);
    candidates.push({
      id: client.id,
      type: 'client',
      timestamp: createdDate?.getTime() ?? 0,
      date: createdDate,
      displayName: client.commercialName || client.name || 'Cliente',
    });
  }

  candidates.sort((a, b) => b.timestamp - a.timestamp);

  const recentActivity: FormattedActivityItem[] = candidates.slice(0, 5).map((item) => {
    const formattedDate = item.date ? formatDate(item.date) : 'Sin fecha';
    if (item.type === 'sale') {
      return {
        id: item.id,
        type: 'sale',
        title: `Venta registrada: ${item.saleNumber || 'S/N'}`,
        desc: `Cliente: ${item.displayName} • ${formattedDate}`,
        date: item.date,
        amount: formatCurrency(item.amount ?? 0),
      };
    }
    if (item.type === 'payment') {
      return {
        id: item.id,
        type: 'payment',
        title: `Pago recibido: ${item.saleNumber || 'S/N'}`,
        desc: `Cliente: ${item.displayName} • ${formattedDate}`,
        date: item.date,
        amount: formatCurrency(item.amount ?? 0),
      };
    }
    return {
      id: item.id,
      type: 'client',
      title: 'Nuevo Cliente Registrado',
      desc: `${item.displayName} • ${formattedDate}`,
      date: item.date,
    };
  });

  const last4Data = [0, 1, 2, 3].map((offset) => {
    let mIndex = currentMonthIndex - offset;
    let yIndex = currentYear;
    if (mIndex < 0) {
      mIndex += 12;
      yIndex -= 1;
    }
    const key = `${yIndex}-${String(mIndex + 1).padStart(2, '0')}`;
    const total = paidByYearMonth.get(key)?.total ?? 0;
    return { month: MONTH_NAMES_ES[mIndex] ?? 'Mes', total };
  });

  const averageIncome = last4Data.reduce((acc, curr) => acc + curr.total, 0) / 4;
  const maxBarValue = Math.max(...last4Data.map((d) => d.total), averageIncome, 1);

  const monthlySummary = MONTH_NAMES_ES.map((monthName, idx) => {
    const key = `${currentYear}-${String(idx + 1).padStart(2, '0')}`;
    const bucket = paidByYearMonth.get(key);
    return {
      month: monthName,
      total: bucket?.total ?? 0,
      count: bucket?.count ?? 0,
    };
  });

  return {
    currentYear,
    currentMonthIndex,
    monthSalesCount,
    pendingTotal,
    monthTotal,
    prevMonthTotal,
    yearTotal,
    incomeTrend,
    recentActivity,
    last4MonthsSummary: {
      data: last4Data,
      averageIncome,
      maxBarValue,
    },
    monthlySummary,
  };
}
