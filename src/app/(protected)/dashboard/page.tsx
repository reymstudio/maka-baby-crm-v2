"use client";

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ChevronRight,
  ShoppingBag,
  UserPlus,
  ClipboardList,
  Banknote,
  Calendar,
  Package,
  X,
} from 'lucide-react';
import { useStore } from '@/hooks/useStore';
import { formatCurrency, cn } from '@/lib/utils';
import { computeDashboardMetrics, type IncomeTrend } from '@/lib/dashboard-metrics';
import { Modal } from '@/components/ui/Modal';

type StatCard = {
  label: string;
  value: string;
  desc: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  color: string;
  trend?: IncomeTrend;
  href?: string;
  onClick?: () => void;
};

const ACTIVITY_STYLES = {
  sale: { icon: Package, color: 'bg-surface-item text-primary' },
  payment: { icon: Banknote, color: 'bg-surface-warm text-primary' },
  client: { icon: UserPlus, color: 'bg-surface-sage text-main' },
} as const;

const BAR_COLORS = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3', 'bg-chart-4'];

export default function DashboardPage() {
  const { sales, clients, clientMap, loading, isSalesTruncated } = useStore();
  const [showYearlyDetail, setShowYearlyDetail] = useState(false);

  const metrics = useMemo(
    () => computeDashboardMetrics(sales, clients, clientMap),
    [sales, clients, clientMap]
  );

  const stats: StatCard[] = [
    {
      label: 'VENTAS DEL MES',
      value: metrics.monthSalesCount.toString(),
      desc: 'Cantidad total',
      icon: ShoppingBag,
      color: 'bg-surface-sage text-main',
    },
    {
      label: 'POR COBRAR',
      value: formatCurrency(metrics.pendingTotal),
      desc: 'Cartera pendiente',
      icon: ClipboardList,
      color: 'bg-surface-rose text-primary',
      href: '/sales?status=Pendiente',
    },
    {
      label: 'INGRESOS DEL MES',
      value: formatCurrency(metrics.monthTotal),
      desc: 'Cobrado mes',
      icon: Banknote,
      color: 'bg-surface-warm text-primary',
      trend: metrics.incomeTrend,
    },
    {
      label: 'TOTAL AÑO',
      value: formatCurrency(metrics.yearTotal),
      desc: `Periodo ${metrics.currentYear}`,
      icon: Calendar,
      color: 'bg-surface-sage text-main',
      onClick: () => setShowYearlyDetail(true),
    },
  ];

  const chartSummaryText = metrics.last4MonthsSummary.data
    .map((d) => `${d.month}: ${formatCurrency(d.total)}`)
    .join(', ');

  const interactiveCardClasses =
    'bg-white border border-border-card rounded-2xl lg:rounded-[28px] p-5 lg:p-6 xl:p-7 flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-primary shadow-sm min-w-0 cursor-pointer active:scale-95 text-left';

  return (
    <>
      <div className="space-y-8">
        <header>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted mt-1">Resumen general de su negocio hoy.</p>
        </header>

        {isSalesTruncated && (
          <div
            role="status"
            className="p-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl text-sm"
          >
            Mostrando métricas calculadas sobre las <strong className="tabular-nums">{sales.length}</strong> ventas más
            recientes. Si superaste este límite anual, consulta el histórico completo antes de
            cerrar reportes contables.
          </div>
        )}

        <div className="relative overflow-hidden rounded-2xl lg:rounded-3xl bg-gradient-to-br from-surface-sage to-surface-sage-strong p-6 lg:p-7 xl:p-10 flex flex-col md:flex-row items-center gap-6 lg:gap-8 justify-between shadow-sm">
          <div className="flex-1 max-w-2xl z-10 relative">
            <h2 className="text-2xl lg:text-3xl xl:text-4xl font-bold font-serif text-heading-sage mb-2 lg:mb-3 leading-tight">
              ¡Bienvenido a MÄKA Baby CRM!
            </h2>
            <p className="text-body-sage text-sm lg:text-base leading-relaxed mb-4 lg:mb-6 max-w-xl font-medium">
              MÄKA Baby ha sido creado pensando en tu bienestar y en el de tu negocio. Aquí podrás
              encontrar las herramientas necesarias para gestionar tus productos y conectar con tus
              clientes de una manera más ágil.
            </p>
          </div>

          <div className="relative w-36 h-36 lg:w-44 lg:h-44 xl:w-56 xl:h-56 shrink-0 z-10 hidden md:block">
            <div className="absolute inset-0 bg-white rounded-2xl lg:rounded-3xl shadow-xl rotate-3 hover:rotate-6 transition-transform duration-500 p-3 lg:p-4">
              <Image
                src="/logo.png"
                alt="Logo MÄKA Baby"
                className="w-full h-full object-contain -rotate-3 hover:-rotate-6 transition-transform duration-500 drop-shadow-sm"
                width={224}
                height={224}
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div
            role="status"
            aria-live="polite"
            aria-label="Cargando indicadores del dashboard"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 lg:gap-5 xl:gap-6"
          >
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="bg-white border border-border-card rounded-2xl lg:rounded-[28px] p-6 h-40 animate-pulse flex flex-col justify-between"
              >
                <div className="h-6 w-28 bg-sidebar rounded-lg" />
                <div className="h-9 w-36 bg-sidebar rounded-lg" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 lg:gap-5 xl:gap-6">
            {stats.map((stat) => {
              const Icon = stat.icon;
              const cardContent = (
                <>
                  <div className="flex items-center justify-between gap-3 mb-6 lg:mb-7 w-full">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={cn('p-2.5 lg:p-3 rounded-2xl shrink-0', stat.color)}>
                        <Icon className="w-5 h-5 lg:w-6 lg:h-6" aria-hidden={true} />
                      </div>
                      <span className="text-xs font-sans font-bold text-muted uppercase tracking-wider leading-tight truncate">
                        {stat.label}
                      </span>
                    </div>
                    {(stat.onClick || stat.href) && (
                      <ChevronRight className="w-5 h-5 text-muted shrink-0" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 w-full text-left">
                    <div className="flex items-baseline justify-between gap-2 min-w-0">
                      <p
                        className="text-2xl sm:text-3xl lg:text-2xl xl:text-3xl 2xl:text-4xl font-serif font-medium text-main truncate tracking-tight tabular-nums"
                        title={stat.value}
                      >
                        {stat.value}
                      </p>
                      {stat.trend && (
                        <span
                          aria-label={`${stat.trend.isPositive ? 'Aumento' : 'Disminución'} de ${stat.trend.value}% frente al mes anterior`}
                          className={cn(
                            'text-xs font-bold px-2 py-0.5 rounded-full shrink-0 tabular-nums',
                            stat.trend.isPositive
                              ? 'bg-green-50 text-green-800 border border-green-200'
                              : 'bg-red-50 text-danger border border-red-200'
                          )}
                        >
                          {stat.trend.isPositive ? '+' : '-'}
                          {stat.trend.value}%
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted mt-2 lg:mt-3 truncate">{stat.desc}</p>
                  </div>
                </>
              );

              if (stat.href) {
                return (
                  <Link
                    key={stat.label}
                    href={stat.href}
                    className={interactiveCardClasses}
                  >
                    {cardContent}
                  </Link>
                );
              }

              if (stat.onClick) {
                return (
                  <button
                    key={stat.label}
                    type="button"
                    onClick={stat.onClick}
                    className={interactiveCardClasses}
                  >
                    {cardContent}
                  </button>
                );
              }

              return (
                <div
                  key={stat.label}
                  className="bg-white border border-border-card rounded-2xl lg:rounded-[28px] p-5 lg:p-6 xl:p-7 flex flex-col justify-between shadow-sm min-w-0"
                >
                  {cardContent}
                </div>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 xl:gap-8 mt-2 lg:mt-4">
          <div>
            <div className="flex items-center justify-between mb-4 lg:mb-6 px-1 lg:px-2">
              <h2 className="text-xl lg:text-[22px] font-serif text-main">Actividad Reciente</h2>
              <Link
                href="/sales"
                className="text-sm font-bold text-terracota hover:underline py-1 px-2 rounded-lg"
              >
                Ver todo
              </Link>
            </div>
            <div className="space-y-3 lg:space-y-4">
              {loading ? (
                [1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-20 bg-white border border-border-card rounded-2xl animate-pulse"
                  />
                ))
              ) : (
                <>
                  {metrics.recentActivity.map((activity) => {
                    const style = ACTIVITY_STYLES[activity.type];
                    const Icon = style.icon;
                    return (
                      <div
                        key={activity.id}
                        className="flex items-center gap-3.5 lg:gap-4 p-4 bg-white border border-border-card rounded-2xl lg:rounded-[24px] shadow-sm"
                      >
                        <div className={cn('p-2.5 lg:p-3 rounded-2xl shrink-0', style.color)}>
                          <Icon className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-main truncate leading-tight">
                            {activity.title}
                          </p>
                          <p className="text-xs text-muted truncate mt-1">{activity.desc}</p>
                        </div>
                        {activity.amount && (
                          <div className="text-sm font-bold text-main whitespace-nowrap pl-2 tabular-nums">
                            {activity.amount}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {metrics.recentActivity.length === 0 && (
                    <div className="text-center text-muted py-8 text-sm bg-white rounded-2xl lg:rounded-[24px] border border-border-card">
                      No hay actividad reciente.
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="h-full flex flex-col">
            <div className="mb-4 lg:mb-6 px-1 lg:px-2">
              <h2 className="text-xl lg:text-[22px] font-serif text-main">
                Distribución de Ingresos
              </h2>
            </div>
            {loading ? (
              <div
                role="status"
                aria-label="Cargando distribución de ingresos"
                className="bg-surface-subtle border border-border-card rounded-2xl lg:rounded-[32px] p-6 xl:p-8 flex-1 animate-pulse space-y-6"
              >
                {[1, 2, 3, 4].map((idx) => (
                  <div key={idx} className="space-y-2">
                    <div className="flex justify-between">
                      <div className="h-4 w-24 bg-sidebar rounded" />
                      <div className="h-4 w-20 bg-sidebar rounded" />
                    </div>
                    <div className="h-3 w-full bg-sidebar rounded-full" />
                  </div>
                ))}
              </div>
            ) : (
              <div
                role="img"
                aria-label={`Distribución de ingresos últimos 4 meses. ${chartSummaryText}. Promedio: ${formatCurrency(metrics.last4MonthsSummary.averageIncome)}`}
                className="bg-surface-subtle border border-border-card rounded-2xl lg:rounded-[32px] p-6 xl:p-8 flex-1 flex flex-col justify-between"
              >
                <div className="space-y-5 lg:space-y-6" aria-hidden="true">
                  {metrics.last4MonthsSummary.data.map((d, i) => {
                    const pct = (d.total / metrics.last4MonthsSummary.maxBarValue) * 100;
                    const width = `${Math.max(pct, 2)}%`;
                    return (
                      <div key={d.month} className="space-y-2">
                        <div className="flex justify-between items-end">
                          <span className="text-xs font-bold text-muted uppercase tracking-widest">
                            {d.month}
                          </span>
                          <span className="text-[14px] lg:text-[15px] font-bold text-main font-serif tracking-tight tabular-nums">
                            {formatCurrency(d.total)}
                          </span>
                        </div>
                        <div className="h-2.5 lg:h-3 w-full bg-sidebar rounded-full overflow-hidden">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all duration-700',
                              BAR_COLORS[i] ?? 'bg-terracota'
                            )}
                            style={{ width }}
                          />
                        </div>
                      </div>
                    );
                  })}

                  <div className="pt-5 border-t border-border-card mt-6 space-y-2">
                    <div className="flex justify-between items-end">
                      <span className="text-xs font-bold text-muted uppercase tracking-widest">
                        PROMEDIO
                      </span>
                      <span className="text-[14px] lg:text-[15px] font-bold text-muted font-serif tracking-tight tabular-nums">
                        {formatCurrency(metrics.last4MonthsSummary.averageIncome)}
                      </span>
                    </div>
                    <div className="h-2.5 lg:h-3 w-full bg-sidebar rounded-full overflow-hidden">
                      <div
                        className="h-full bg-chart-avg rounded-full transition-all duration-700"
                        style={{
                          width: `${Math.max(
                            (metrics.last4MonthsSummary.averageIncome /
                              metrics.last4MonthsSummary.maxBarValue) *
                              100,
                            2
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-3">
                  <p className="text-xs text-muted leading-relaxed">
                    {metrics.incomeTrend
                      ? `Tendencia de ingresos mensual. El mes actual muestra un ${
                          metrics.incomeTrend.isPositive ? 'crecimiento' : 'decrecimiento'
                        } del ${metrics.incomeTrend.value}% respecto al mes anterior.`
                      : 'Tendencia de ingresos mensual. Aún no hay datos suficientes para comparar con el mes anterior.'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {showYearlyDetail && (
        <Modal
          labelledBy="yearly-modal-title"
          onClose={() => setShowYearlyDetail(false)}
          className="rounded-2xl lg:rounded-[28px] max-w-lg max-h-[85vh] flex flex-col"
        >
          <div className="flex justify-between items-start px-6 sm:px-8 pt-6 pb-3 shrink-0">
            <div>
              <h2
                id="yearly-modal-title"
                className="text-2xl lg:text-[28px] font-serif text-main leading-tight"
              >
                Resumen Anual {metrics.currentYear}
              </h2>
              <div className="h-[3px] w-12 bg-terracota rounded-full mt-2" />
            </div>
            <button
              type="button"
              aria-label="Cerrar resumen anual"
              onClick={() => setShowYearlyDetail(false)}
              className="btn-icon"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <div className="px-6 sm:px-8 pb-2 flex-1 overflow-y-auto max-h-[52vh]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border-card">
                  <th scope="col" className="px-3 py-2 text-xs font-bold text-muted uppercase">
                    Mes
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-2 text-xs font-bold text-muted uppercase text-center"
                  >
                    Cant.
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-2 text-xs font-bold text-muted uppercase text-right"
                  >
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {metrics.monthlySummary.map((m) => {
                  const hasActivity = m.count > 0;
                  return (
                    <tr
                      key={m.month}
                      className="hover:bg-surface-hover transition-colors border-b border-border-subtle"
                    >
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              'w-2 h-2 rounded-full shrink-0',
                              hasActivity ? 'bg-terracota' : 'bg-transparent'
                            )}
                            aria-hidden="true"
                          />
                          <span
                            className={cn(
                              'text-sm',
                              hasActivity ? 'text-main font-medium' : 'text-muted'
                            )}
                          >
                            {m.month}
                          </span>
                        </div>
                      </td>
                      <td
                        className={cn(
                          'px-3 py-2.5 text-sm font-serif text-center tabular-nums',
                          hasActivity ? 'text-terracota font-bold' : 'text-muted'
                        )}
                      >
                        {m.count}
                      </td>
                      <td
                        className={cn(
                          'px-3 py-2.5 text-sm font-serif text-right tabular-nums',
                          hasActivity ? 'text-terracota font-bold' : 'text-muted'
                        )}
                      >
                        {formatCurrency(m.total)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end items-center px-6 sm:px-8 py-4 mt-2 border-t border-border-card shrink-0">
            <button
              type="button"
              onClick={() => setShowYearlyDetail(false)}
              className="btn btn-primary px-7 h-11 text-sm"
            >
              Cerrar
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
