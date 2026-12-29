"use client";

import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  UserPlus,
  MapPin,
  User,
  Phone,
  Mail,
  Loader2,
  X,
} from 'lucide-react';
import { USER_ROLES } from '@/config/app.config';
import { useStore } from '@/hooks/useStore';
import { useAuth } from '@/context/AuthContext';
import { getFriendlyFirebaseError } from '@/lib/firebase-errors';
import type { Client } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { UnsavedChangesBar } from '@/components/ui/UnsavedChangesBar';
import { useToast } from '@/components/ui/Toast';

const EMPTY_CLIENT_FORM = {
  commercialName: '',
  name: '',
  phone: '',
  email: '',
  address: '',
  complemento: '',
  barrio: '',
  ciudad: '',
  departamento: '',
  nit: '',
};

export default function ClientsPage() {
  const { clients, loading, addClient, updateClient, deleteClient } = useStore();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearch = useDeferredValue(searchTerm);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [clientToDelete, setClientToDelete] = useState<Client | null>(null);
  const [pendingClientId, setPendingClientId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [initialFormData, setInitialFormData] = useState(EMPTY_CLIENT_FORM);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'info' | 'error';
    message: string;
  } | null>(null);
  const [formData, setFormData] = useState(EMPTY_CLIENT_FORM);

  const isFormDirty = useMemo(
    () => JSON.stringify(formData) !== JSON.stringify(initialFormData),
    [formData, initialFormData]
  );

  const requestCloseClientModal = () => {
    if (isSaving) return;
    if (isFormDirty) {
      setConfirmDiscard(true);
      return;
    }
    setIsModalOpen(false);
  };

  const formatNit = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 15);
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  };

  const formatPhone = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 15);
    if (digits.length === 0) return '';
    if (digits.length <= 3) return digits;
    if (digits.length <= 10) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
    return `+${digits.slice(0, digits.length - 10)} (${digits.slice(-10, -7)}) ${digits.slice(-7)}`;
  };

  const filteredClients = useMemo(() => {
    const term = deferredSearch.trim().toLowerCase();
    const cleanDigits = deferredSearch.replace(/\D/g, '');
    if (!term) return clients;

    return clients.filter((c) => {
      const name = (c.name || '').toLowerCase();
      const commercial = (c.commercialName || '').toLowerCase();
      const city = (c.ciudad || '').toLowerCase();
      const phone = c.phone || '';
      const nit = (c.nit || '').toLowerCase();

      return (
        name.includes(term) ||
        commercial.includes(term) ||
        city.includes(term) ||
        phone.includes(term) ||
        (cleanDigits.length > 0 && phone.replace(/\D/g, '').includes(cleanDigits)) ||
        nit.includes(term) ||
        (cleanDigits.length > 0 && nit.replace(/\D/g, '').includes(cleanDigits))
      );
    });
  }, [clients, deferredSearch]);

  const canManageClients =
    user?.role === USER_ROLES.ADMIN || user?.role === USER_ROLES.SUPER_ADMIN;

  const handleOpenModal = (client?: Client) => {
    if (!canManageClients) return;
    setFormError('');
    setConfirmDiscard(false);
    setStatusBanner(null);
    if (client) {
      const next = {
        commercialName: client.commercialName || '',
        name: client.name || '',
        phone: client.phone || '',
        email: client.email || '',
        address: client.address || '',
        complemento: client.complemento || '',
        barrio: client.barrio || '',
        ciudad: client.ciudad || '',
        departamento: client.departamento || '',
        nit: client.nit || '',
      };
      setEditingClient(client);
      setInitialFormData(next);
      setFormData(next);
    } else {
      setEditingClient(null);
      setInitialFormData(EMPTY_CLIENT_FORM);
      setFormData(EMPTY_CLIENT_FORM);
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageClients || isSaving) return;

    setIsSaving(true);
    setFormError('');
    try {
      if (editingClient) {
        await updateClient(editingClient.id, formData);
        showToast(`Cliente "${formData.name.trim()}" actualizado.`, 'success');
      } else {
        await addClient({ ...formData, createdAt: new Date().toISOString() });
        showToast(`Cliente "${formData.name.trim()}" creado.`, 'success');
      }
      setIsModalOpen(false);
    } catch (err) {
      setFormError(
        getFriendlyFirebaseError(
          err,
          'No se pudo guardar el cliente. Verifica los datos e intenta nuevamente.'
        )
      );
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDeleteClient = async () => {
    if (!canManageClients || !clientToDelete || pendingClientId) return;
    setPendingClientId(clientToDelete.id);
    setStatusBanner(null);
    try {
      const result = await deleteClient(clientToDelete.id);
      if (result.mode === 'archived') {
        const message = `"${clientToDelete.name}" tiene ventas históricas asociadas, por lo que fue archivado para preservar la integridad de sus facturas.`;
        setStatusBanner({ type: 'info', message });
        showToast(`"${clientToDelete.name}" fue archivado.`, 'info');
      } else {
        showToast(`Cliente "${clientToDelete.name}" eliminado.`, 'success');
      }
      setClientToDelete(null);
    } catch (err) {
      setStatusBanner({
        type: 'error',
        message: getFriendlyFirebaseError(err, 'No se pudo eliminar el cliente.'),
      });
      setClientToDelete(null);
    } finally {
      setPendingClientId(null);
    }
  };

  return (
    <>
      <div className="space-y-8">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Clientes</h1>
            <p className="text-muted mt-1">Gestione su base de datos de clientes.</p>
          </div>
          {canManageClients && (
            <button
              type="button"
              onClick={() => handleOpenModal()}
              className="btn btn-primary h-11 self-start md:self-auto"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              Nuevo Cliente
            </button>
          )}
        </header>

        {statusBanner && (
          <div
            role={statusBanner.type === 'error' ? 'alert' : 'status'}
            className={
              statusBanner.type === 'error'
                ? 'p-4 bg-red-50 border border-red-200 text-danger rounded-2xl text-sm'
                : 'p-4 bg-surface-subtle border border-border-card text-main rounded-2xl text-sm'
            }
          >
            {statusBanner.message}
          </div>
        )}

        <div className="flex items-center gap-3 bg-white p-2 rounded-2xl border border-border shadow-sm focus-within:ring-2 focus-within:ring-terracota">
          <div className="ml-3 text-muted">
            <Search className="w-5 h-5" aria-hidden="true" />
          </div>
          <input
            type="text"
            aria-label="Buscar clientes"
            placeholder="Buscar por nombre comercial, contacto, ciudad, teléfono o NIT..."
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

        {loading ? (
          <div role="status" aria-live="polite" className="glass-card p-8 h-52 animate-pulse" />
        ) : (
          <div className="space-y-4">
            <div className="hidden md:block glass-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead className="bg-sidebar">
                    <tr>
                      <th
                        scope="col"
                        className="p-3.5 lg:p-4 text-xs lg:text-sm font-semibold text-muted whitespace-nowrap"
                      >
                        Nombre Comercial / NIT
                      </th>
                      <th
                        scope="col"
                        className="p-3.5 lg:p-4 text-xs lg:text-sm font-semibold text-muted"
                      >
                        Contacto y Ubicación
                      </th>
                      <th
                        scope="col"
                        className="p-3.5 lg:p-4 text-xs lg:text-sm font-semibold text-muted whitespace-nowrap"
                      >
                        Teléfono / Correo
                      </th>
                      <th
                        scope="col"
                        className="p-3.5 lg:p-4 text-xs lg:text-sm font-semibold text-muted hidden lg:table-cell"
                      >
                        Dirección
                      </th>
                      {canManageClients && (
                        <th
                          scope="col"
                          className="p-3.5 lg:p-4 text-xs lg:text-sm font-semibold text-muted text-right whitespace-nowrap"
                        >
                          Acciones
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {filteredClients.map((client) => {
                      const cityDept = [client.ciudad, client.departamento]
                        .filter(Boolean)
                        .join(', ');
                      return (
                        <tr
                          key={client.id}
                          className="hover:bg-sidebar/30 transition-colors"
                        >
                          <td className="p-3.5 lg:p-4">
                            <div
                              className="font-semibold text-main text-sm max-w-[190px] truncate"
                              title={client.commercialName || '-'}
                            >
                              {client.commercialName || '-'}
                            </div>
                            <div className="text-xs text-muted whitespace-nowrap">
                              NIT/CC: {client.nit || 'Sin definir'}
                            </div>
                          </td>
                          <td className="p-3.5 lg:p-4">
                            <div
                              className="text-sm text-main font-medium max-w-[180px] truncate"
                              title={client.name}
                            >
                              {client.name}
                            </div>
                            {(cityDept || client.address) && (
                              <div className="text-xs text-muted lg:hidden mt-0.5 max-w-[200px] truncate">
                                {[cityDept, client.address].filter(Boolean).join(' • ')}
                              </div>
                            )}
                          </td>
                          <td className="p-3.5 lg:p-4 whitespace-nowrap">
                            <div className="text-sm text-main">{client.phone || '-'}</div>
                            {client.email && (
                              <div
                                className="text-xs text-muted mt-0.5 max-w-[180px] truncate"
                                title={client.email}
                              >
                                {client.email}
                              </div>
                            )}
                          </td>
                          <td className="p-3.5 lg:p-4 hidden lg:table-cell">
                            <div
                              className="text-sm text-main max-w-[200px] truncate"
                              title={cityDept || client.address || '-'}
                            >
                              {cityDept || '-'}
                            </div>
                            <div
                              className="text-xs text-muted max-w-[200px] truncate"
                              title={client.address || '-'}
                            >
                              {client.address || '-'}
                            </div>
                          </td>
                          {canManageClients && (
                            <td className="p-3.5 lg:p-4 text-right whitespace-nowrap">
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  aria-label={`Editar ${client.name}`}
                                  onClick={() => handleOpenModal(client)}
                                  className="btn-icon"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={pendingClientId === client.id}
                                  aria-label={`Eliminar ${client.name}`}
                                  onClick={() => setClientToDelete(client)}
                                  className="btn-icon text-danger hover:bg-danger hover:border-danger hover:text-white"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                    {filteredClients.length === 0 && (
                      <tr>
                        <td
                          colSpan={canManageClients ? 5 : 4}
                          className="p-12 text-center text-muted"
                        >
                          <div className="space-y-3">
                            <UserPlus className="w-12 h-12 mx-auto opacity-30" aria-hidden="true" />
                            <p>
                              {searchTerm
                                ? `No se encontraron clientes para "${searchTerm}".`
                                : 'Aún no hay clientes registrados.'}
                            </p>
                            {searchTerm ? (
                              <button
                                type="button"
                                onClick={() => setSearchTerm('')}
                                className="btn btn-ghost mx-auto text-xs"
                              >
                                Limpiar búsqueda
                              </button>
                            ) : (
                              canManageClients && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenModal()}
                                  className="btn btn-primary mx-auto text-xs"
                                >
                                  <Plus className="w-4 h-4" aria-hidden="true" />
                                  Crear primer cliente
                                </button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="md:hidden space-y-4">
              {filteredClients.map((client) => {
                const cleanTel = (client.phone || '').replace(/\D/g, '');
                return (
                  <div key={client.id} className="glass-card p-5 space-y-3">
                    <div className="flex justify-between items-start gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-lg text-main truncate">
                          {client.commercialName || client.name}
                        </div>
                        {client.commercialName && (
                          <div className="text-xs font-medium text-main/80 truncate">
                            {client.name}
                          </div>
                        )}
                        <div className="text-xs text-muted mt-0.5">
                          NIT/CC: {client.nit || 'Sin definir'}
                        </div>
                      </div>
                      {canManageClients && (
                        <div className="flex gap-1.5 shrink-0">
                          <button
                            type="button"
                            aria-label={`Editar ${client.name}`}
                            onClick={() => handleOpenModal(client)}
                            className="btn-icon"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={pendingClientId === client.id}
                            aria-label={`Eliminar ${client.name}`}
                            onClick={() => setClientToDelete(client)}
                            className="btn-icon text-danger hover:bg-danger hover:border-danger hover:text-white"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-border-card flex flex-col gap-2 text-xs text-muted">
                      {cleanTel && (
                        <a
                          href={`tel:${cleanTel}`}
                          className="flex items-center gap-2 text-main font-medium py-0.5"
                        >
                          <Phone className="w-3.5 h-3.5 text-terracota shrink-0" />
                          {client.phone}
                        </a>
                      )}
                      {client.email && (
                        <a
                          href={`mailto:${client.email}`}
                          className="flex items-center gap-2 text-main font-medium truncate py-0.5"
                        >
                          <Mail className="w-3.5 h-3.5 text-terracota shrink-0" />
                          <span className="truncate">{client.email}</span>
                        </a>
                      )}
                      {(client.ciudad || client.address) && (
                        <div className="flex items-center gap-2 truncate">
                          <MapPin className="w-3.5 h-3.5 text-terracota shrink-0" />
                          <span className="truncate">
                            {[
                              client.address,
                              client.barrio,
                              client.ciudad,
                              client.departamento,
                            ]
                              .filter(Boolean)
                              .join(', ')}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              {filteredClients.length === 0 && (
                <div className="glass-card p-12 text-center text-muted space-y-3">
                  <UserPlus className="w-12 h-12 mx-auto opacity-30" aria-hidden="true" />
                  <p>
                    {searchTerm
                      ? `No se encontraron clientes para "${searchTerm}".`
                      : 'Aún no hay clientes registrados.'}
                  </p>
                  {searchTerm ? (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="btn btn-ghost mx-auto text-xs"
                    >
                      Limpiar búsqueda
                    </button>
                  ) : (
                    canManageClients && (
                      <button
                        type="button"
                        onClick={() => handleOpenModal()}
                        className="btn btn-primary mx-auto text-xs"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        Crear primer cliente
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
        <Modal
          labelledBy="client-modal-title"
          onClose={requestCloseClientModal}
          overlayClassName="p-3 sm:p-4"
          className="rounded-2xl lg:rounded-[28px] max-w-lg max-h-[90vh] flex flex-col"
        >
          <div className="flex justify-between items-center px-6 sm:px-8 pt-5 sm:pt-6 pb-3 sm:pb-4 shrink-0 border-b border-border-card">
            <h2 id="client-modal-title" className="text-xl sm:text-[24px] font-serif text-main">
              {editingClient ? 'Editar Cliente' : 'Nuevo Cliente'}
            </h2>
            <button
              type="button"
              aria-label="Cerrar modal de cliente"
              disabled={isSaving}
              onClick={requestCloseClientModal}
              className="btn-icon"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="px-6 sm:px-8 py-4 space-y-5 overflow-y-auto flex-1">
              {confirmDiscard && (
                <UnsavedChangesBar
                  onKeepEditing={() => setConfirmDiscard(false)}
                  onDiscard={() => setIsModalOpen(false)}
                />
              )}
              {formError && (
                <div
                  role="alert"
                  className="p-3 bg-red-50 border border-red-200 text-danger rounded-xl text-xs"
                >
                  {formError}
                </div>
              )}

              <div className="space-y-3 sm:space-y-4">
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-terracota" />
                  <span className="text-xs font-bold text-muted uppercase tracking-widest">
                    Información de Contacto
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div className="space-y-1">
                    <label htmlFor="commercialName" className="text-xs font-semibold text-muted">
                      Nombre Comercial
                    </label>
                    <input
                      id="commercialName"
                      type="text"
                      className="form-control py-2.5"
                      placeholder="Ej: Mäka Baby"
                      value={formData.commercialName}
                      onChange={(e) =>
                        setFormData({ ...formData, commercialName: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="contactName" className="text-xs font-semibold text-muted">
                      Nombre de Contacto *
                    </label>
                    <input
                      id="contactName"
                      type="text"
                      className="form-control py-2.5"
                      placeholder="Ej: María Restrepo"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div className="space-y-1">
                    <label htmlFor="nit" className="text-xs font-semibold text-muted">
                      Cédula / NIT
                    </label>
                    <input
                      id="nit"
                      type="text"
                      inputMode="numeric"
                      className="form-control py-2.5"
                      placeholder="1.234.567.890"
                      value={formData.nit}
                      onChange={(e) =>
                        setFormData({ ...formData, nit: formatNit(e.target.value) })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="phone" className="text-xs font-semibold text-muted">
                      Teléfono *
                    </label>
                    <input
                      id="phone"
                      type="tel"
                      className="form-control py-2.5"
                      placeholder="(300) 0000000"
                      required
                      value={formData.phone}
                      onChange={(e) =>
                        setFormData({ ...formData, phone: formatPhone(e.target.value) })
                      }
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="clientEmail" className="text-xs font-semibold text-muted">
                    Correo Electrónico (opcional)
                  </label>
                  <input
                    id="clientEmail"
                    type="email"
                    className="form-control py-2.5"
                    placeholder="nombre@correo.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-3 sm:space-y-4 pt-1">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-terracota" />
                  <span className="text-xs font-bold text-muted uppercase tracking-widest">
                    Ubicación de Envío
                  </span>
                </div>

                <div className="space-y-1">
                  <label htmlFor="address" className="text-xs font-semibold text-muted">
                    Dirección
                  </label>
                  <input
                    id="address"
                    type="text"
                    className="form-control py-2.5"
                    placeholder="Calle 123 #45-67"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div className="space-y-1">
                    <label htmlFor="complemento" className="text-xs font-semibold text-muted">
                      Complemento
                    </label>
                    <input
                      id="complemento"
                      type="text"
                      className="form-control py-2.5"
                      placeholder="Ej: Apto 101, Torre 2"
                      value={formData.complemento}
                      onChange={(e) =>
                        setFormData({ ...formData, complemento: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="barrio" className="text-xs font-semibold text-muted">
                      Barrio
                    </label>
                    <input
                      id="barrio"
                      type="text"
                      className="form-control py-2.5"
                      placeholder="Ej: El Poblado"
                      value={formData.barrio}
                      onChange={(e) => setFormData({ ...formData, barrio: e.target.value })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div className="space-y-1">
                    <label htmlFor="ciudad" className="text-xs font-semibold text-muted">
                      Ciudad
                    </label>
                    <input
                      id="ciudad"
                      type="text"
                      className="form-control py-2.5"
                      placeholder="Ej: Bogotá"
                      value={formData.ciudad}
                      onChange={(e) => setFormData({ ...formData, ciudad: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="departamento" className="text-xs font-semibold text-muted">
                      Departamento
                    </label>
                    <input
                      id="departamento"
                      type="text"
                      className="form-control py-2.5"
                      placeholder="Ej: Cundinamarca"
                      value={formData.departamento}
                      onChange={(e) =>
                        setFormData({ ...formData, departamento: e.target.value })
                      }
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-between items-center px-6 sm:px-8 py-4 border-t border-border-card shrink-0 bg-white rounded-b-2xl lg:rounded-b-[28px] gap-3">
              <button
                type="button"
                disabled={isSaving}
                onClick={requestCloseClientModal}
                className="btn btn-ghost h-11 text-sm"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="btn btn-primary px-6 h-11 text-sm"
              >
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {isSaving
                  ? 'Guardando...'
                  : editingClient
                    ? 'Guardar Cambios'
                    : 'Guardar Cliente'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {clientToDelete && (
        <Modal
          labelledBy="delete-client-title"
          onClose={() => !pendingClientId && setClientToDelete(null)}
          className="rounded-3xl max-w-md p-6 sm:p-8 space-y-4"
        >
          <h2 id="delete-client-title" className="text-xl font-bold text-main">
            ¿Eliminar cliente?
          </h2>
          <p className="text-sm text-muted">
            Se dará de baja a <strong>{clientToDelete.name}</strong>. Si posee ventas registradas,
            se archivará automáticamente para conservar los datos de sus facturas históricas.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={Boolean(pendingClientId)}
              onClick={() => setClientToDelete(null)}
              className="btn btn-ghost h-11"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={Boolean(pendingClientId)}
              onClick={confirmDeleteClient}
              className="btn bg-danger text-white hover:opacity-90 h-11"
            >
              {pendingClientId && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {pendingClientId ? 'Procesando...' : 'Confirmar'}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
