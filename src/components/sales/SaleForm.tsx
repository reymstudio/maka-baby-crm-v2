"use client";

import { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { Loader2, Plus, Trash2, X } from 'lucide-react';
import type { Client, Sale, SaleItem } from '@/types';
import { formatCurrency } from '@/lib/utils';
import {
  parsePriceInput,
  validateSaleInput,
  type ValidatedSaleInput,
} from '@/lib/validation';
import { getFriendlyFirebaseError } from '@/lib/firebase-errors';
import { buildClientSnapshot } from '@/services/firebase.service';
import { Modal } from '@/components/ui/Modal';
import { UnsavedChangesBar } from '@/components/ui/UnsavedChangesBar';

interface SaleFormProps {
  sale?: Sale | null;
  clients: Client[];
  fallbackClient?: Client | null;
  onSubmit: (saleData: ValidatedSaleInput) => Promise<void>;
  onClose: () => void;
}

type SaleFormItem = Omit<SaleItem, 'id'> & {
  localKey: string;
};

let localRowCounter = 0;
function nextLocalKey(): string {
  localRowCounter += 1;
  return `row-${Date.now()}-${localRowCounter}`;
}

export const SaleForm = ({
  sale,
  clients,
  fallbackClient,
  onSubmit,
  onClose,
}: SaleFormProps) => {
  const formId = useId();

  const [clientId, setClientId] = useState(sale?.clientId || '');
  const [items, setItems] = useState<SaleFormItem[]>(() => {
    const sourceItems = Array.isArray(sale?.items) && sale.items.length > 0 ? sale.items : null;
    if (sourceItems) {
      return sourceItems.map((item) => ({
        localKey: nextLocalKey(),
        description: item.description || '',
        quantity: item.quantity >= 1 ? item.quantity : 1,
        price: item.price >= 0 ? item.price : 0,
      }));
    }
    return [{ localKey: nextLocalKey(), description: '', quantity: 1, price: 0 }];
  });
  const [discount, setDiscount] = useState<number>(sale?.discount ?? 0);
  const [notes, setNotes] = useState<string>(sale?.notes ?? '');
  const [focusedPriceKey, setFocusedPriceKey] = useState<string | null>(null);
  const [focusedDiscount, setFocusedDiscount] = useState(false);
  const [rawPriceText, setRawPriceText] = useState('');
  const [rawDiscountText, setRawDiscountText] = useState('');
  const [formError, setFormError] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [loading, setLoading] = useState(false);

  const initialSnapshot = useMemo(() => {
    const sourceItems =
      Array.isArray(sale?.items) && sale.items.length > 0
        ? sale.items.map((item) => ({
            description: item.description || '',
            quantity: item.quantity >= 1 ? item.quantity : 1,
            price: item.price >= 0 ? item.price : 0,
          }))
        : [{ description: '', quantity: 1, price: 0 }];
    return JSON.stringify({
      clientId: sale?.clientId || '',
      items: sourceItems,
      discount: sale?.discount ?? 0,
      notes: sale?.notes ?? '',
    });
  }, [sale]);

  const isDirty = useMemo(() => {
    const currentSnapshot = JSON.stringify({
      clientId,
      items: items.map(({ description, quantity, price }) => ({
        description,
        quantity,
        price,
      })),
      discount,
      notes,
    });
    return currentSnapshot !== initialSnapshot;
  }, [clientId, items, discount, notes, initialSnapshot]);

  const requestClose = () => {
    if (loading) return;
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.price, 0);
  const grandTotal = Math.max(0, subtotal - discount);

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      { localKey: nextLocalKey(), description: '', quantity: 1, price: 0 },
    ]);
  };

  const handleRemoveItem = (localKey: string) => {
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((item) => item.localKey !== localKey)));
  };

  const updateItem = (
    localKey: string,
    field: 'description' | 'quantity' | 'price',
    value: string | number
  ) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.localKey !== localKey) return item;
        if (field === 'description' && typeof value === 'string') {
          return { ...item, description: value };
        }
        if (field === 'quantity') {
          const parsed = typeof value === 'number' ? value : Number.parseInt(value, 10);
          return {
            ...item,
            quantity: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
          };
        }
        if (field === 'price') {
          const parsedPrice = parsePriceInput(value);
          return { ...item, price: parsedPrice };
        }
        return item;
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setFormError('');

    const client =
      clients.find((c) => c.id === clientId) ??
      (fallbackClient && fallbackClient.id === clientId ? fallbackClient : undefined);
    const clientChanged = Boolean(sale && sale.clientId !== clientId);
    const clientSnapshot = clientChanged
      ? buildClientSnapshot(client, client?.name || 'Cliente')
      : sale?.clientSnapshot ??
        (client ? buildClientSnapshot(client, client.name) : undefined);

    const validation = validateSaleInput({
      clientId,
      clientName: client?.name || sale?.clientName || 'Cliente',
      clientSnapshot,
      items: items.map((item, index) => ({
        id: String(index),
        description: item.description,
        quantity: item.quantity,
        price: item.price,
      })),
      subtotal,
      discount,
      grandTotal,
      status: sale?.status || 'Pendiente',
      paid: sale?.paid || false,
      paymentDate: sale?.paymentDate || null,
      notes,
    });

    if (!validation.ok) {
      setFormError(validation.error);
      return;
    }

    setLoading(true);
    try {
      await onSubmit(validation.data);
    } catch (err) {
      setFormError(getFriendlyFirebaseError(err, 'No se pudo guardar la venta.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      labelledBy={`${formId}-title`}
      onClose={requestClose}
      overlayClassName="p-3 sm:p-4"
      className="rounded-2xl sm:rounded-3xl max-w-4xl p-5 sm:p-6 max-h-[90vh] flex flex-col"
    >
      <div className="flex justify-between items-center mb-3 sm:mb-4 shrink-0">
        <h2 id={`${formId}-title`} className="text-lg sm:text-xl font-bold text-terracota">
          {sale ? `Editar Venta ${sale.saleNumber}` : 'Nueva Venta'}
        </h2>
        <button
          type="button"
          aria-label="Cerrar formulario de venta"
          disabled={loading}
          onClick={requestClose}
          className="btn-icon w-11 h-11"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {confirmDiscard && (
        <UnsavedChangesBar
          onKeepEditing={() => setConfirmDiscard(false)}
          onDiscard={onClose}
        />
      )}

      {formError && (
        <div
          role="alert"
          className="mb-3 p-3 bg-red-50 border border-red-200 text-danger rounded-xl text-xs sm:text-sm shrink-0"
        >
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 space-y-3 sm:space-y-4">
        <div className="space-y-1 shrink-0">
          <label htmlFor={`${formId}-client`} className="text-xs font-semibold text-muted ml-1">
            Seleccionar Cliente *
          </label>
          <select
            id={`${formId}-client`}
            className="form-control py-2.5 min-h-11"
            required
            disabled={loading}
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
          >
            <option value="">
              {clients.length === 0
                ? 'No hay clientes registrados — crea un cliente primero'
                : 'Seleccione un cliente...'}
            </option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.commercialName ? `${c.commercialName} — ${c.name}` : c.name}{' '}
                {c.phone ? `(${c.phone})` : ''}
              </option>
            ))}
            {sale &&
              !clients.some((c) => c.id === sale.clientId) && (
                <option value={sale.clientId}>
                  {(fallbackClient?.commercialName ||
                    fallbackClient?.name ||
                    sale.clientSnapshot?.commercialName ||
                    sale.clientSnapshot?.name ||
                    sale.clientName ||
                    'Cliente')}{' '}
                  (archivado)
                </option>
              )}
          </select>
          {clients.length === 0 && !sale && (
            <p className="text-xs text-muted ml-1 pt-0.5">
              Aún no tienes clientes activos.{' '}
              <Link href="/clients" className="font-semibold text-terracota hover:underline">
                Crear primer cliente
              </Link>
            </p>
          )}
        </div>

        <div className="space-y-2.5 flex-1 min-h-0 flex flex-col">
          <div className="flex items-center justify-between shrink-0">
            <h3 className="text-sm font-bold text-main">Detalle de Productos</h3>
            <button
              type="button"
              disabled={loading}
              onClick={handleAddItem}
              className="btn btn-ghost text-terracota py-2 min-h-11 text-xs"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Añadir Producto
            </button>
          </div>

          <div className="space-y-2 overflow-y-auto flex-1 pr-1">
            {items.map((item, index) => {
              const descId = `${formId}-desc-${item.localKey}`;
              const qtyId = `${formId}-qty-${item.localKey}`;
              const priceId = `${formId}-price-${item.localKey}`;
              const isPriceFocused = focusedPriceKey === item.localKey;

              return (
                <div
                  key={item.localKey}
                  className="grid grid-cols-1 md:grid-cols-[1fr_84px_140px_130px_44px] gap-2.5 items-end p-3 bg-background rounded-2xl border border-border-card"
                >
                  <div className="space-y-1">
                    <label htmlFor={descId} className="text-xs font-semibold text-muted ml-1">
                      Descripción #{index + 1} *
                    </label>
                    <input
                      id={descId}
                      type="text"
                      disabled={loading}
                      className="form-control py-2 h-11"
                      placeholder="Nombre del producto"
                      value={item.description}
                      onChange={(e) => updateItem(item.localKey, 'description', e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor={qtyId} className="text-xs font-semibold text-muted ml-1">
                      Cant. *
                    </label>
                    <input
                      id={qtyId}
                      type="number"
                      inputMode="numeric"
                      disabled={loading}
                      className="form-control py-2 h-11 text-center tabular-nums"
                      min={1}
                      step={1}
                      value={item.quantity === 0 ? '' : item.quantity}
                      onChange={(e) => updateItem(item.localKey, 'quantity', e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor={priceId} className="text-xs font-semibold text-muted ml-1">
                      Precio Unit. *
                    </label>
                    <input
                      id={priceId}
                      type="text"
                      inputMode="numeric"
                      disabled={loading}
                      placeholder="0"
                      className="form-control py-2 h-11 tabular-nums"
                      value={
                        isPriceFocused
                          ? rawPriceText
                          : item.price > 0
                            ? item.price.toLocaleString('es-CO')
                            : ''
                      }
                      onFocus={() => {
                        setFocusedPriceKey(item.localKey);
                        setRawPriceText(item.price > 0 ? String(item.price) : '');
                      }}
                      onBlur={() => {
                        setFocusedPriceKey(null);
                        setRawPriceText('');
                      }}
                      onChange={(e) => {
                        setRawPriceText(e.target.value);
                        updateItem(item.localKey, 'price', e.target.value);
                      }}
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <span className="block text-xs font-semibold text-muted ml-1">Subtotal</span>
                    <div className="bg-white border border-border-card rounded-xl px-3 py-2 text-sm font-bold text-terracota flex items-center h-11 tabular-nums">
                      {formatCurrency(item.quantity * item.price)}
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label={`Eliminar producto ${index + 1}`}
                    onClick={() => handleRemoveItem(item.localKey)}
                    className="text-danger hover:bg-red-50 rounded-xl transition-colors h-11 w-11 flex items-center justify-center shrink-0 disabled:opacity-30 disabled:cursor-not-allowed"
                    disabled={items.length === 1 || loading}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 shrink-0 pt-1">
          <div className="space-y-1">
            <label htmlFor={`${formId}-discount`} className="text-xs font-semibold text-muted ml-1">
              Descuento (COP)
            </label>
            <input
              id={`${formId}-discount`}
              type="text"
              inputMode="numeric"
              disabled={loading}
              placeholder="0"
              className="form-control py-2 h-11 tabular-nums"
              value={
                focusedDiscount
                  ? rawDiscountText
                  : discount > 0
                    ? discount.toLocaleString('es-CO')
                    : ''
              }
              onFocus={() => {
                setFocusedDiscount(true);
                setRawDiscountText(discount > 0 ? String(discount) : '');
              }}
              onBlur={() => {
                setFocusedDiscount(false);
                setRawDiscountText('');
              }}
              onChange={(e) => {
                setRawDiscountText(e.target.value);
                setDiscount(parsePriceInput(e.target.value));
              }}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={`${formId}-notes`} className="text-xs font-semibold text-muted ml-1">
              Notas u Observaciones (opcional)
            </label>
            <input
              id={`${formId}-notes`}
              type="text"
              disabled={loading}
              maxLength={1000}
              placeholder="Ej: Pago contraentrega / indicaciones..."
              className="form-control py-2 h-11"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        <div className="pt-3 sm:pt-4 border-t border-border-card flex flex-col-reverse sm:flex-row justify-between sm:items-center gap-3 shrink-0 bg-white">
          <div className="flex gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={requestClose}
              className="btn btn-ghost px-4 sm:px-6 h-11 text-sm flex-1 sm:flex-initial justify-center"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-primary px-4 sm:px-6 h-11 text-sm flex-1 sm:flex-initial justify-center"
              disabled={loading || (!sale && clients.length === 0)}
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {loading ? 'Guardando...' : sale ? 'Actualizar Venta' : 'Registrar Venta'}
            </button>
          </div>
          <div className="text-right">
            {discount > 0 && (
              <div className="text-xs text-muted tabular-nums">
                Subtotal {formatCurrency(subtotal)} − Desc. {formatCurrency(discount)}
              </div>
            )}
            <span className="text-xs text-muted uppercase font-bold tracking-wider">Total</span>
            <div className="text-xl sm:text-2xl font-bold text-terracota leading-none mt-0.5 tabular-nums">
              {formatCurrency(grandTotal)}
            </div>
          </div>
        </div>
      </form>
    </Modal>
  );
};
