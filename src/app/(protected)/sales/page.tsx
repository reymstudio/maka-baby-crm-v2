"use client";

import React, { Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Plus,
  Search,
  Printer,
  Edit2,
  Trash2,
  Tag,
  RefreshCcw,
  CircleDollarSign,
  ChevronDown,
  Ban,
  Loader2,
  X,
} from 'lucide-react';
import { SALE_STATUS, USER_ROLES } from '@/config/app.config';
import { useStore } from '@/hooks/useStore';
import { useAuth } from '@/context/AuthContext';
import {
  cn,
  formatCurrency,
  formatDate,
  formatMonthKeyLabel,
  getBogotaTodayYMD,
  getMonthKey,
} from '@/lib/utils';
import { isValidLocalDateString, isValidSaleStatus } from '@/lib/validation';
import { getFriendlyFirebaseError } from '@/lib/firebase-errors';
import type { Client, Sale, SaleStatus } from '@/types';
import { SaleForm } from '@/components/sales/SaleForm';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

const PrintView = dynamic(
  () => import('@/components/sales/PrintView').then((mod) => mod.PrintView),
  { ssr: false }
);

function getStatusBadgeClasses(status: SaleStatus): string {
  if (status === SALE_STATUS.PAGADO) {
    return 'bg-green-50 text-green-800 border border-green-200';
  }
  if (status === SALE_STATUS.CANCELADO) {
    return 'bg-gray-100 text-gray-700 border border-gray-300 line-through';
  }
  return 'bg-red-50 text-danger border border-red-200';
}

type StatusFilter = 'Todas' | SaleStatus;

const STATUS_FILTER_OPTIONS: ReadonlyArray<{ value: StatusFilter; label: string }> = [
  { value: 'Todas', label: 'Todas' },
  { value: SALE_STATUS.PENDIENTE, label: 'Pendiente' },
  { value: SALE_STATUS.PAGADO, label: 'Pagado' },
  { value: SALE_STATUS.CANCELADO, label: 'Cancelado' },
];

function SalesPageContent() {
  const {
    sales,
    clients,
    clientMap,
    companyProfile,
    loading,
    addSale,
    updateSale,
    deleteSale,
  } = useStore();
  const { user } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawStatusParam = searchParams.get('status');
  const statusFilter: StatusFilter = isValidSaleStatus(rawStatusParam)
    ? rawStatusParam
    : 'Todas';

  const setStatusFilter = (next: StatusFilter) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next === 'Todas') {
      params.delete('status');
    } else {
      params.set('status', next);
    }
    const qs = params.toString();
    router.replace(qs ? `/sales?${qs}` : '/sales', { scroll: false });
  };

  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearch = useDeferredValue(searchTerm);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);

  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [saleForPayment, setSaleForPayment] = useState<Sale | null>(null);
  const [paymentDate, setPaymentDate] = useState(() => getBogotaTodayYMD());
  const [paymentError, setPaymentError] = useState('');
  const [isUpdatingPayment, setIsUpdatingPayment] = useState(false);

  const [confirmAction, setConfirmAction] = useState<{
    type: 'delete' | 'unpay' | 'cancel' | 'restore';
    sale: Sale;
  } | null>(null);
  const [pendingSaleId, setPendingSaleId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const [expandedMonths, setExpandedMonths] = useState<Record<string, boolean>>({});
  const [printData, setPrintData] = useState<{ sale: Sale; type: 'invoice' | 'label' } | null>(
    null
  );
  const printTriggeredRef = useRef(false);

  const currentMonthKey = useMemo(() => getMonthKey(new Date()), []);
  const hasSearch = deferredSearch.trim().length > 0;
  const hasActiveFilter = hasSearch || statusFilter !== 'Todas';

  const isAdmin =
    user?.role === USER_ROLES.ADMIN || user?.role === USER_ROLES.SUPER_ADMIN;
  const isVendedor = user?.role === USER_ROLES.VENDEDOR;
  const canCreate = isAdmin || isVendedor;
  const canEditOrDelete = isAdmin;

  useEffect(() => {
    if (!printData) {
      printTriggeredRef.current = false;
      return;
    }

    const handleAfterPrint = () => {
      printTriggeredRef.current = false;
      setPrintData(null);
    };

    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [printData]);

  const handlePrintReady = useCallback(() => {
    if (printTriggeredRef.current) return;
    printTriggeredRef.current = true;
    window.print();
  }, []);

  const toggleMonth = (monthKey: string) => {
    setExpandedMonths((prev) => ({
      ...prev,
      [monthKey]: !(prev[monthKey] ?? monthKey === currentMonthKey),
    }));
  };

  const normalizedSales = useMemo(
    () =>
      sales.map((sale) => {
        const liveClient = clientMap.get(sale.clientId);
        const resolvedName =
          liveClient?.commercialName ||
          liveClient?.name ||
          sale.clientSnapshot?.commercialName ||
          sale.clientSnapshot?.name ||
          sale.clientName ||
          'Cliente';
        return { ...sale, clientName: resolvedName };
      }),
    [sales, clientMap]
  );

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      Todas: normalizedSales.length,
      [SALE_STATUS.PENDIENTE]: 0,
      [SALE_STATUS.PAGADO]: 0,
      [SALE_STATUS.CANCELADO]: 0,
    };
    for (const s of normalizedSales) {
      counts[s.status] += 1;
    }
    return counts;
  }, [normalizedSales]);

  const filteredSales = useMemo(() => {
    const term = deferredSearch.trim().toLowerCase();
    return normalizedSales.filter((s) => {
      if (statusFilter !== 'Todas' && s.status !== statusFilter) {
        return false;
      }
      if (!term) return true;
      return (
        (s.saleNumber || '').toLowerCase().includes(term) ||
        (s.clientName || '').toLowerCase().includes(term)
      );
    });
  }, [normalizedSales, deferredSearch, statusFilter]);

  const handleOpenModal = (sale?: Sale) => {
    if (sale && !canEditOrDelete) return;
    if (!sale && !canCreate) return;
    setActionError('');
    setEditingSale(sale || null);
    setIsModalOpen(true);
  };

  const handleTogglePayment = (sale: Sale) => {
    if (!canEditOrDelete || pendingSaleId) return;
    setActionError('');
    if (sale.status === SALE_STATUS.CANCELADO) {
      setConfirmAction({ type: 'restore', sale });
      return;
    }
    if (sale.paid) {
      setConfirmAction({ type: 'unpay', sale });
    } else {
      setSaleForPayment(sale);
      setPaymentDate(getBogotaTodayYMD());
      setPaymentError('');
      setIsPaymentModalOpen(true);
    }
  };

  const handleConfirmPayment = async () => {
    if (!saleForPayment || !canEditOrDelete || isUpdatingPayment) return;
    if (!isValidLocalDateString(paymentDate)) {
      setPaymentError('Selecciona una fecha de pago válida.');
      return;
    }

    setIsUpdatingPayment(true);
    setPaymentError('');
    try {
      await updateSale(saleForPayment.id, {
        paid: true,
        status: SALE_STATUS.PAGADO,
        paymentDate,
      });
      showToast(`Pago registrado para la venta #${saleForPayment.saleNumber}.`, 'success');
      setIsPaymentModalOpen(false);
      setSaleForPayment(null);
    } catch (err) {
      setPaymentError(
        getFriendlyFirebaseError(err, 'No se pudo registrar el pago. Intenta nuevamente.')
      );
    } finally {
      setIsUpdatingPayment(false);
    }
  };

  const executeConfirmAction = async () => {
    if (!confirmAction || !canEditOrDelete || pendingSaleId) return;
    const { type, sale } = confirmAction;
    setPendingSaleId(sale.id);
    setActionError('');
    try {
      if (type === 'delete') {
        await deleteSale(sale.id);
        showToast(`Venta #${sale.saleNumber} eliminada.`, 'success');
      } else if (type === 'unpay' || type === 'restore') {
        await updateSale(sale.id, {
          paid: false,
          status: SALE_STATUS.PENDIENTE,
          paymentDate: null,
        });
        showToast(
          type === 'restore'
            ? `Venta #${sale.saleNumber} restaurada a Pendiente.`
            : `Venta #${sale.saleNumber} marcada como Pendiente.`,
          'success'
        );
      } else if (type === 'cancel') {
        await updateSale(sale.id, {
          paid: false,
          status: SALE_STATUS.CANCELADO,
          paymentDate: null,
        });
        showToast(`Venta #${sale.saleNumber} anulada.`, 'info');
      }
      setConfirmAction(null);
    } catch (err) {
      setActionError(
        getFriendlyFirebaseError(err, 'No se pudo completar la acción sobre la venta.')
      );
    } finally {
      setPendingSaleId(null);
    }
  };

  const groupedSalesByMonth = useMemo(
    () =>
      filteredSales.reduce<Record<string, Array<Sale & { clientName: string }>>>((acc, sale) => {
        const monthKey = getMonthKey(sale.date);
        const list = acc[monthKey] ?? [];
        list.push(sale);
        acc[monthKey] = list;
        return acc;
      }, {}),
    [filteredSales]
  );

  const sortedMonths = useMemo(
    () => Object.keys(groupedSalesByMonth).sort((a, b) => b.localeCompare(a)),
    [groupedSalesByMonth]
  );

  const printClient: Client | null = useMemo(() => {
    if (!printData) return null;
    const found = clientMap.get(printData.sale.clientId);
    if (found) return found;
    const snap = printData.sale.clientSnapshot;
    return {
      id: printData.sale.clientId,
      name: snap?.name || printData.sale.clientName || 'N/A',
      commercialName: snap?.commercialName,
      phone: snap?.phone || 'N/A',
      email: snap?.email,
      address: snap?.address,
      complemento: snap?.complemento,
      barrio: snap?.barrio,
      ciudad: snap?.ciudad,
      departamento: snap?.departamento,
      nit: snap?.nit,
      createdAt: '',
    };
  }, [printData, clientMap]);

  return (
    <>
      <div className="space-y-8 print:hidden">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Ventas</h1>
            <p className="text-muted mt-1">Gestión de transacciones y facturación.</p>
          </div>
          {canCreate && (
            <button
              type="button"
              onClick={() => handleOpenModal()}
              className="btn btn-primary h-11 self-start md:self-auto"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              Nueva Venta
            </button>
          )}
        </header>

        {actionError && (
          <div
            role="alert"
            className="p-4 bg-red-50 border border-red-200 text-danger rounded-2xl text-sm"
          >
            {actionError}
          </div>
        )}

        <div className="space-y-3">
          <div className="flex items-center gap-3 bg-white p-2 rounded-2xl border border-border shadow-sm focus-within:ring-2 focus-within:ring-terracota">
            <div className="ml-3 text-muted">
              <Search className="w-5 h-5" aria-hidden="true" />
            </div>
            <input
              type="text"
              aria-label="Buscar ventas por número o cliente"
              placeholder="Buscar por número de venta o cliente..."
              className="flex-1 bg-transparent border-none p-2 text-main text-base sm:text-sm rounded-lg"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => setSearchTerm('')}
                className="btn-icon mr-1"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filtrar ventas por estado"
            className="flex flex-wrap items-center gap-2"
          >
            {STATUS_FILTER_OPTIONS.map((option) => {
              const isSelected = statusFilter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setStatusFilter(option.value)}
                  className={cn(
                    'inline-flex items-center gap-2 px-3.5 min-h-11 rounded-xl text-xs sm:text-sm font-semibold border transition-colors',
                    isSelected
                      ? 'bg-primary text-white border-primary shadow-sm'
                      : 'bg-white text-main border-border hover:border-primary hover:text-primary'
                  )}
                >
                  <span>{option.label}</span>
                  <span
                    className={cn(
                      'px-1.5 py-0.5 rounded-full text-xs tabular-nums',
                      isSelected ? 'bg-white/20 text-white' : 'bg-sidebar text-muted'
                    )}
                  >
                    {statusCounts[option.value]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {loading ? (
          <div role="status" aria-live="polite" className="space-y-4">
            {[1, 2].map((idx) => (
              <div
                key={idx}
                className="glass-card p-6 h-40 animate-pulse bg-white"
              />
            ))}
          </div>
        ) : (
          <div className="space-y-6">
            <div className="hidden md:block space-y-6">
              {sortedMonths.map((monthKey) => {
                const isCurrent = monthKey === currentMonthKey;
                const isExpanded = hasActiveFilter ? true : (expandedMonths[monthKey] ?? isCurrent);
                const monthSales = groupedSalesByMonth[monthKey] ?? [];
                const monthLabel = formatMonthKeyLabel(monthKey);
                const monthTotal = monthSales
                  .filter((s) => s.status !== SALE_STATUS.CANCELADO)
                  .reduce((sum, s) => sum + (s.grandTotal || 0), 0);
                const monthPendingTotal = monthSales
                  .filter((s) => s.status === SALE_STATUS.PENDIENTE)
                  .reduce((sum, s) => sum + (s.grandTotal || 0), 0);

                return (
                  <div key={monthKey} className="glass-card overflow-hidden">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleMonth(monthKey)}
                      className="w-full flex items-center justify-between p-5 bg-sidebar/40 hover:bg-sidebar/80 transition-colors border-b border-border-card text-left"
                    >
                      <div className="flex items-center flex-wrap gap-3">
                        <h2 className="text-lg font-bold text-terracota tracking-tight">
                          {monthLabel}
                        </h2>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white border border-border-card text-muted tabular-nums">
                          {monthSales.length} {monthSales.length === 1 ? 'venta' : 'ventas'}
                        </span>
                        {monthPendingTotal > 0 && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-50 border border-red-200 text-danger tabular-nums">
                            {formatCurrency(monthPendingTotal)} por cobrar
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-6">
                        <div className="text-right">
                          <span className="text-xs font-bold text-muted uppercase tracking-wider block">
                            Total Mes
                          </span>
                          <span className="text-base font-bold text-terracota tabular-nums">
                            {formatCurrency(monthTotal)}
                          </span>
                        </div>
                        <ChevronDown
                          aria-hidden="true"
                          className={cn(
                            'w-5 h-5 text-terracota transition-transform duration-200',
                            isExpanded ? 'rotate-180' : 'rotate-0'
                          )}
                        />
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[680px]">
                          <thead className="bg-sidebar">
                            <tr>
                              <th
                                scope="col"
                                className="p-3.5 lg:p-4 text-xs lg:text-sm font-semibold text-muted whitespace-nowrap"
                              >
                                No. Venta
                              </th>
                              <th
                                scope="col"
                                className="p-3.5 lg:p-4 text-xs lg:text-sm font-semibold text-muted whitespace-nowrap"
                              >
                                Fecha
                              </th>
                              <th
                                scope="col"
                                className="p-3.5 lg:p-4 text-xs lg:text-sm font-semibold text-muted"
                              >
                                Cliente
                              </th>
                              <th
                                scope="col"
                                className="p-3.5 lg:p-4 text-xs lg:text-sm font-semibold text-muted text-center whitespace-nowrap"
                              >
                                Estado
                              </th>
                              <th
                                scope="col"
                                className="p-3.5 lg:p-4 text-xs lg:text-sm font-semibold text-muted whitespace-nowrap"
                              >
                                Total
                              </th>
                              <th
                                scope="col"
                                className="p-3.5 lg:p-4 text-xs lg:text-sm font-semibold text-muted text-right whitespace-nowrap"
                              >
                                Acciones
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border-subtle">
                            {monthSales.map((sale) => {
                              const isBusy = pendingSaleId === sale.id;
                              return (
                                <tr
                                  key={sale.id}
                                  className="hover:bg-sidebar/30 transition-colors"
                                >
                                  <td className="p-3.5 lg:p-4 uppercase font-bold text-xs text-terracota whitespace-nowrap">
                                    #{sale.saleNumber}
                                  </td>
                                  <td className="p-3.5 lg:p-4 text-xs lg:text-sm text-muted whitespace-nowrap">
                                    {formatDate(sale.date)}
                                  </td>
                                  <td className="p-3.5 lg:p-4">
                                    <div
                                      className="font-semibold text-main text-sm max-w-[180px] lg:max-w-[230px] xl:max-w-xs truncate"
                                      title={sale.clientName}
                                    >
                                      {sale.clientName}
                                    </div>
                                  </td>
                                  <td className="p-3.5 lg:p-4 text-center whitespace-nowrap">
                                    <span
                                      className={cn(
                                        'px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider',
                                        getStatusBadgeClasses(sale.status)
                                      )}
                                    >
                                      {sale.status}
                                    </span>
                                  </td>
                                  <td className="p-3.5 lg:p-4 font-bold text-terracota whitespace-nowrap text-sm lg:text-base tabular-nums">
                                    {formatCurrency(sale.grandTotal)}
                                  </td>
                                  <td className="p-3.5 lg:p-4 text-right whitespace-nowrap">
                                    <div className="flex justify-end gap-1.5">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => setPrintData({ sale, type: 'invoice' })}
                                        title="Imprimir Factura"
                                        aria-label={`Imprimir factura ${sale.saleNumber}`}
                                        className="btn-icon"
                                      >
                                        <Printer className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => setPrintData({ sale, type: 'label' })}
                                        title="Imprimir Etiqueta"
                                        aria-label={`Imprimir etiqueta ${sale.saleNumber}`}
                                        className="btn-icon"
                                      >
                                        <Tag className="w-4 h-4" />
                                      </button>
                                      {canEditOrDelete && (
                                        <>
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleTogglePayment(sale)}
                                            title={
                                              sale.status === SALE_STATUS.CANCELADO
                                                ? 'Restaurar a Pendiente'
                                                : 'Cambiar Estado de Pago'
                                            }
                                            aria-label={`Cambiar estado de pago ${sale.saleNumber}`}
                                            className="btn-icon"
                                          >
                                            <RefreshCcw className="w-4 h-4" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleOpenModal(sale)}
                                            title="Editar"
                                            aria-label={`Editar venta ${sale.saleNumber}`}
                                            className="btn-icon"
                                          >
                                            <Edit2 className="w-4 h-4" />
                                          </button>
                                          {sale.status !== SALE_STATUS.CANCELADO && (
                                            <button
                                              type="button"
                                              disabled={isBusy}
                                              onClick={() =>
                                                setConfirmAction({ type: 'cancel', sale })
                                              }
                                              title="Anular Venta"
                                              aria-label={`Anular venta ${sale.saleNumber}`}
                                              className="btn-icon text-muted hover:bg-gray-700 hover:border-gray-700 hover:text-white"
                                            >
                                              <Ban className="w-4 h-4" />
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() =>
                                              setConfirmAction({ type: 'delete', sale })
                                            }
                                            title="Borrar"
                                            aria-label={`Borrar venta ${sale.saleNumber}`}
                                            className="btn-icon text-danger hover:bg-danger hover:border-danger hover:text-white"
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
              {filteredSales.length === 0 && (
                <div className="glass-card p-12 text-center text-muted space-y-3">
                  <CircleDollarSign className="w-12 h-12 mx-auto opacity-30" aria-hidden="true" />
                  <p>
                    {hasActiveFilter
                      ? 'No se encontraron ventas con los filtros actuales.'
                      : 'No hay registros de ventas.'}
                  </p>
                  {hasActiveFilter ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm('');
                        setStatusFilter('Todas');
                      }}
                      className="btn btn-ghost mx-auto text-xs"
                    >
                      Limpiar filtros
                    </button>
                  ) : (
                    canCreate && (
                      <button
                        type="button"
                        onClick={() => handleOpenModal()}
                        className="btn btn-primary mx-auto text-xs"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        Registrar primera venta
                      </button>
                    )
                  )}
                </div>
              )}
            </div>

            <div className="md:hidden space-y-6">
              {sortedMonths.map((monthKey) => {
                const isCurrent = monthKey === currentMonthKey;
                const isExpanded = hasActiveFilter ? true : (expandedMonths[monthKey] ?? isCurrent);
                const monthSales = groupedSalesByMonth[monthKey] ?? [];
                const monthLabel = formatMonthKeyLabel(monthKey);

                return (
                  <div key={monthKey} className="space-y-4">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleMonth(monthKey)}
                      className="w-full min-h-11 flex items-center gap-3 px-2 cursor-pointer"
                    >
                      <div className="h-px flex-1 bg-border-card" />
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-muted uppercase tracking-widest">
                          {monthLabel}
                        </span>
                        <ChevronDown
                          aria-hidden="true"
                          className={cn(
                            'w-4 h-4 transition-transform duration-200 text-terracota',
                            isExpanded ? 'rotate-180' : 'rotate-0'
                          )}
                        />
                      </div>
                      <div className="h-px flex-1 bg-border-card" />
                    </button>

                    {isExpanded && (
                      <div className="space-y-4">
                        {monthSales.map((sale) => {
                          const isBusy = pendingSaleId === sale.id;
                          return (
                            <div key={sale.id} className="glass-card p-5 space-y-4">
                              <div className="flex justify-between items-start gap-2">
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-terracota uppercase tracking-tight mb-1">
                                    Venta #{sale.saleNumber}
                                  </div>
                                  <div className="font-bold text-lg text-main leading-tight truncate">
                                    {sale.clientName}
                                  </div>
                                  <div className="text-xs text-muted mt-1">
                                    {formatDate(sale.date)}
                                  </div>
                                </div>
                                <span
                                  className={cn(
                                    'px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider shrink-0',
                                    getStatusBadgeClasses(sale.status)
                                  )}
                                >
                                  {sale.status}
                                </span>
                              </div>

                              <div className="flex items-center justify-between p-4 bg-sidebar/50 rounded-2xl">
                                <div className="text-sm font-medium text-muted">Total Venta</div>
                                <div className="text-xl font-black text-terracota tabular-nums">
                                  {formatCurrency(sale.grandTotal)}
                                </div>
                              </div>

                              <div className="space-y-2">
                                <div className="grid grid-cols-2 gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setPrintData({ sale, type: 'invoice' })}
                                    className="flex items-center justify-center gap-2 px-4 min-h-11 bg-white border border-border rounded-xl text-sm font-bold shadow-sm active:scale-95 transition-all"
                                  >
                                    <Printer className="w-4 h-4" aria-hidden="true" />
                                    Factura
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setPrintData({ sale, type: 'label' })}
                                    className="flex items-center justify-center gap-2 px-4 min-h-11 bg-white border border-border rounded-xl text-sm font-bold shadow-sm active:scale-95 transition-all"
                                  >
                                    <Tag className="w-4 h-4" aria-hidden="true" />
                                    Etiqueta
                                  </button>
                                </div>

                                {canEditOrDelete && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleTogglePayment(sale)}
                                      className="w-full flex items-center justify-center gap-2 px-4 min-h-11 bg-white border border-border rounded-xl text-sm font-bold shadow-sm active:scale-95 transition-all"
                                    >
                                      <RefreshCcw className="w-4 h-4" aria-hidden="true" />
                                      {sale.status === SALE_STATUS.CANCELADO
                                        ? 'Restaurar a Pendiente'
                                        : 'Cambiar Estado de Pago'}
                                    </button>
                                    <div className="grid grid-cols-2 gap-2">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleOpenModal(sale)}
                                        className="flex items-center justify-center gap-2 px-4 min-h-11 bg-white border border-border rounded-xl text-sm font-bold shadow-sm active:scale-95 transition-all"
                                      >
                                        <Edit2 className="w-4 h-4" aria-hidden="true" />
                                        Editar
                                      </button>
                                      {sale.status !== SALE_STATUS.CANCELADO && (
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() =>
                                            setConfirmAction({ type: 'cancel', sale })
                                          }
                                          className="flex items-center justify-center gap-2 px-4 min-h-11 bg-white text-muted border border-border rounded-xl text-sm font-bold shadow-sm active:scale-95 transition-all"
                                        >
                                          <Ban className="w-4 h-4" aria-hidden="true" />
                                          Anular
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          setConfirmAction({ type: 'delete', sale })
                                        }
                                        className={cn(
                                          'flex items-center justify-center gap-2 px-4 min-h-11 bg-red-50 text-danger border border-red-200 rounded-xl text-sm font-bold shadow-sm active:scale-95 transition-all',
                                          sale.status !== SALE_STATUS.CANCELADO && 'col-span-2'
                                        )}
                                      >
                                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                                        Borrar
                                      </button>
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
              {filteredSales.length === 0 && (
                <div className="glass-card p-12 text-center text-muted space-y-3">
                  <CircleDollarSign className="w-12 h-12 mx-auto opacity-30" aria-hidden="true" />
                  <p>
                    {hasActiveFilter
                      ? 'No se encontraron ventas con los filtros actuales.'
                      : 'No hay registros de ventas.'}
                  </p>
                  {hasActiveFilter ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm('');
                        setStatusFilter('Todas');
                      }}
                      className="btn btn-ghost mx-auto text-xs"
                    >
                      Limpiar filtros
                    </button>
                  ) : (
                    canCreate && (
                      <button
                        type="button"
                        onClick={() => handleOpenModal()}
                        className="btn btn-primary mx-auto text-xs"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        Registrar primera venta
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {isModalOpen && (
        <SaleForm
          sale={editingSale}
          clients={clients}
          fallbackClient={editingSale ? clientMap.get(editingSale.clientId) ?? null : null}
          onClose={() => setIsModalOpen(false)}
          onSubmit={async (data) => {
            if (editingSale) {
              await updateSale(editingSale.id, data);
              showToast(`Venta #${editingSale.saleNumber} actualizada.`, 'success');
            } else {
              const created = await addSale(data);
              showToast(`Venta #${created.saleNumber} registrada.`, 'success');
            }
            setIsModalOpen(false);
          }}
        />
      )}

      {isPaymentModalOpen && (
        <Modal
          labelledBy="payment-modal-title"
          onClose={() => !isUpdatingPayment && setIsPaymentModalOpen(false)}
          className="rounded-3xl max-w-sm p-6 sm:p-8"
        >
          <h2 id="payment-modal-title" className="text-xl font-bold mb-4 text-main">
            Registrar Pago
          </h2>
          {paymentError && (
            <div
              role="alert"
              className="mb-4 p-3 bg-red-50 border border-red-200 text-danger rounded-xl text-xs"
            >
              {paymentError}
            </div>
          )}
          <div className="space-y-1.5">
            <label htmlFor="paymentDateInput" className="text-sm font-semibold text-muted">
              Fecha de Pago *
            </label>
            <input
              id="paymentDateInput"
              type="date"
              required
              className="form-control"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <button
              type="button"
              disabled={isUpdatingPayment}
              onClick={() => setIsPaymentModalOpen(false)}
              className="btn btn-ghost h-11"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={isUpdatingPayment || !paymentDate}
              onClick={handleConfirmPayment}
              className="btn btn-primary h-11"
            >
              {isUpdatingPayment && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {isUpdatingPayment ? 'Guardando...' : 'Confirmar'}
            </button>
          </div>
        </Modal>
      )}

      {confirmAction && (
        <Modal
          labelledBy="confirm-sale-title"
          onClose={() => !pendingSaleId && setConfirmAction(null)}
          className="rounded-3xl max-w-md p-6 sm:p-8 space-y-4"
        >
          <h2 id="confirm-sale-title" className="text-xl font-bold text-main">
            {confirmAction.type === 'delete' && '¿Eliminar venta permanentemente?'}
            {confirmAction.type === 'cancel' && '¿Anular esta venta?'}
            {confirmAction.type === 'unpay' && '¿Marcar venta como Pendiente?'}
            {confirmAction.type === 'restore' && '¿Restaurar venta anulada?'}
          </h2>
          <p className="text-sm text-muted">
            {confirmAction.type === 'delete' &&
              `La venta #${confirmAction.sale.saleNumber} se eliminará de forma permanente.`}
            {confirmAction.type === 'cancel' &&
              `La venta #${confirmAction.sale.saleNumber} quedará en estado Cancelado y no sumará en ingresos ni cartera.`}
            {confirmAction.type === 'unpay' &&
              `Se revertirá el pago registrado en la venta #${confirmAction.sale.saleNumber}.`}
            {confirmAction.type === 'restore' &&
              `La venta #${confirmAction.sale.saleNumber} volverá al estado Pendiente.`}
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={Boolean(pendingSaleId)}
              onClick={() => setConfirmAction(null)}
              className="btn btn-ghost h-11"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={Boolean(pendingSaleId)}
              onClick={executeConfirmAction}
              className={cn(
                'btn h-11',
                confirmAction.type === 'delete'
                  ? 'bg-danger text-white hover:opacity-90'
                  : 'btn-primary'
              )}
            >
              {pendingSaleId && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {pendingSaleId ? 'Procesando...' : 'Confirmar'}
            </button>
          </div>
        </Modal>
      )}

      {printData && printClient && (
        <PrintView
          sale={printData.sale}
          client={printClient}
          type={printData.type}
          companyProfile={companyProfile}
          onReady={handlePrintReady}
        />
      )}
    </>
  );
}

export default function SalesPage() {
  return (
    <Suspense
      fallback={
        <div role="status" aria-live="polite" className="space-y-4">
          <div className="h-12 w-48 bg-sidebar rounded-xl animate-pulse" />
          <div className="glass-card p-6 h-40 animate-pulse bg-white" />
        </div>
      }
    >
      <SalesPageContent />
    </Suspense>
  );
}
