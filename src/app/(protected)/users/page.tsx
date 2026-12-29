"use client";

import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Trash2,
  Shield,
  Edit2,
  X,
  User as UserIcon,
  Crown,
  Eye,
  EyeOff,
  Loader2,
} from 'lucide-react';
import { initializeApp, getApps, deleteApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { APP_CONFIG, USER_ROLES } from '@/config/app.config';
import { useStore } from '@/hooks/useStore';
import { useAuth } from '@/context/AuthContext';
import { userService } from '@/services/firebase.service';
import { validatePasswordPolicy } from '@/lib/validation';
import { getFriendlyFirebaseError } from '@/lib/firebase-errors';
import { cn } from '@/lib/utils';
import type { User, UserRole } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { UnsavedChangesBar } from '@/components/ui/UnsavedChangesBar';
import { useToast } from '@/components/ui/Toast';

const EMPTY_USER_FORM = {
  name: '',
  email: '',
  password: '',
  role: USER_ROLES.VENDEDOR as UserRole,
};

export default function UsersPage() {
  const { users, loading: storeLoading } = useStore();
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [userToRevoke, setUserToRevoke] = useState<User | null>(null);
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState(EMPTY_USER_FORM);
  const [initialFormData, setInitialFormData] = useState(EMPTY_USER_FORM);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [pageError, setPageError] = useState('');

  const filteredUsers = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return users;
    return users.filter(
      (u) =>
        (u.name || '').toLowerCase().includes(term) ||
        (u.email || '').toLowerCase().includes(term) ||
        (u.role || '').toLowerCase().includes(term)
    );
  }, [users, searchTerm]);

  const isFormDirty = useMemo(
    () => JSON.stringify(formData) !== JSON.stringify(initialFormData),
    [formData, initialFormData]
  );

  const requestCloseUserModal = () => {
    if (submitting) return;
    if (isFormDirty) {
      setConfirmDiscard(true);
      return;
    }
    setIsModalOpen(false);
  };

  if (currentUser?.role !== USER_ROLES.SUPER_ADMIN) {
    return (
      <div className="h-full flex items-center justify-center p-10 text-center">
        <div className="max-w-md space-y-4">
          <Shield className="w-16 h-16 text-danger mx-auto opacity-30" />
          <h1 className="text-2xl font-bold">Acceso Denegado</h1>
          <p className="text-muted">Solo los Super Administradores pueden gestionar usuarios.</p>
        </div>
      </div>
    );
  }

  const handleOpenModal = (targetUser?: User) => {
    setFormError('');
    setConfirmDiscard(false);
    setPageError('');
    setShowPassword(false);
    if (targetUser) {
      const next = {
        name: targetUser.name || '',
        email: targetUser.email || '',
        password: '',
        role: targetUser.role,
      };
      setEditingUser(targetUser);
      setInitialFormData(next);
      setFormData(next);
    } else {
      setEditingUser(null);
      setInitialFormData(EMPTY_USER_FORM);
      setFormData(EMPTY_USER_FORM);
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError('');

    const trimmedName = formData.name.trim();
    if (trimmedName.length < 2) {
      setFormError('El nombre completo debe tener al menos 2 caracteres.');
      return;
    }

    if (!editingUser) {
      const pwdError = validatePasswordPolicy(formData.password);
      if (pwdError) {
        setFormError(pwdError);
        return;
      }
    }

    setSubmitting(true);
    let secondaryApp: FirebaseApp | null = null;
    let createdAuthUser: FirebaseUser | null = null;

    try {
      if (editingUser) {
        await userService.update(editingUser.uid, {
          name: trimmedName,
          role: formData.role,
        });
        showToast(`Usuario "${trimmedName}" actualizado.`, 'success');
      } else {
        const primaryApp = getApps()[0];
        if (!primaryApp) {
          throw new Error('La configuración de Firebase no está disponible.');
        }
        secondaryApp = initializeApp(
          primaryApp.options,
          `SecondaryCreator_${Date.now()}`
        );
        const secondaryAuth = getAuth(secondaryApp);

        const userCredential = await createUserWithEmailAndPassword(
          secondaryAuth,
          formData.email.trim().toLowerCase(),
          formData.password
        );
        createdAuthUser = userCredential.user;
        await updateProfile(createdAuthUser, { displayName: trimmedName });

        await userService.create(createdAuthUser.uid, {
          name: trimmedName,
          email: formData.email.trim().toLowerCase(),
          role: formData.role,
          createdAt: new Date().toISOString(),
        });

        createdAuthUser = null;
        await signOut(secondaryAuth);
        showToast(`Usuario "${trimmedName}" creado correctamente.`, 'success');
      }
      setIsModalOpen(false);
    } catch (err: unknown) {
      if (createdAuthUser) {
        await createdAuthUser.delete().catch(() => {});
      }
      setFormError(
        getFriendlyFirebaseError(err, 'No se pudo procesar el usuario. Intenta nuevamente.')
      );
    } finally {
      if (secondaryApp) {
        await deleteApp(secondaryApp).catch(() => {});
      }
      setSubmitting(false);
    }
  };

  const confirmRevokeUser = async () => {
    if (!userToRevoke || pendingUserId) return;
    if (userToRevoke.uid === currentUser.uid) {
      setPageError('No puedes desactivar tu propia cuenta.');
      setUserToRevoke(null);
      return;
    }
    setPendingUserId(userToRevoke.uid);
    setPageError('');
    try {
      await userService.revoke(userToRevoke.uid);
      showToast(`Acceso revocado para "${userToRevoke.name}".`, 'info');
      setUserToRevoke(null);
    } catch (err) {
      setPageError(
        getFriendlyFirebaseError(err, 'No se pudo revocar el acceso del usuario.')
      );
      setUserToRevoke(null);
    } finally {
      setPendingUserId(null);
    }
  };

  return (
    <>
      <div className="space-y-8">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-main">Usuarios</h1>
            <p className="text-muted mt-1">Gestión de equipo y permisos.</p>
          </div>
          <button
            type="button"
            onClick={() => handleOpenModal()}
            className="btn btn-primary h-11 self-start md:self-auto"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            Nuevo Usuario
          </button>
        </header>

        <div className="flex items-center gap-3 bg-white p-2 rounded-2xl border border-border shadow-sm focus-within:ring-2 focus-within:ring-terracota">
          <div className="ml-3 text-muted">
            <Search className="w-5 h-5" aria-hidden="true" />
          </div>
          <input
            type="text"
            aria-label="Buscar usuarios"
            placeholder="Buscar por nombre, correo o rol..."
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

        {pageError && (
          <div
            role="alert"
            className="p-4 bg-red-50 border border-red-200 text-danger rounded-2xl text-sm"
          >
            {pageError}
          </div>
        )}

        {storeLoading ? (
          <div role="status" aria-live="polite" className="glass-card p-8 h-48 animate-pulse" />
        ) : (
          <div className="space-y-4">
            <div className="hidden md:block glass-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[580px]">
                  <thead className="bg-sidebar">
                    <tr>
                      <th
                        scope="col"
                        className="p-3.5 lg:p-4 text-xs lg:text-sm font-semibold text-muted whitespace-nowrap"
                      >
                        Nombre
                      </th>
                      <th
                        scope="col"
                        className="p-3.5 lg:p-4 text-xs lg:text-sm font-semibold text-muted whitespace-nowrap"
                      >
                        Email
                      </th>
                      <th
                        scope="col"
                        className="p-3.5 lg:p-4 text-xs lg:text-sm font-semibold text-muted whitespace-nowrap"
                      >
                        Rol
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
                    {filteredUsers.map((u) => {
                      const initial = (u.name?.trim() || '?').charAt(0).toUpperCase();
                      return (
                        <tr key={u.id} className="hover:bg-sidebar/30 transition-colors">
                          <td className="p-3.5 lg:p-4">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-sidebar border border-border-card flex items-center justify-center text-terracota font-bold text-xs shrink-0">
                                {initial}
                              </div>
                              <span
                                className="font-semibold text-sm max-w-[180px] truncate"
                                title={u.name}
                              >
                                {u.name}
                              </span>
                            </div>
                          </td>
                          <td
                            className="p-3.5 lg:p-4 text-xs lg:text-sm text-muted max-w-[220px] truncate"
                            title={u.email}
                          >
                            {u.email}
                          </td>
                          <td className="p-3.5 lg:p-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              {u.role === USER_ROLES.SUPER_ADMIN ? (
                                <Crown className="w-4 h-4 text-amber-700 shrink-0" />
                              ) : u.role === USER_ROLES.ADMIN ? (
                                <Shield className="w-4 h-4 text-terracota shrink-0" />
                              ) : (
                                <UserIcon className="w-4 h-4 text-muted shrink-0" />
                              )}
                              <span
                                className={cn(
                                  'text-xs font-bold px-2.5 py-1 rounded-lg',
                                  u.role === USER_ROLES.SUPER_ADMIN
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : u.role === USER_ROLES.ADMIN
                                      ? 'bg-[#f8e1e1] text-terracota'
                                      : 'bg-sidebar text-main'
                                )}
                              >
                                {u.role}
                              </span>
                            </div>
                          </td>
                          <td className="p-3.5 lg:p-4 text-right whitespace-nowrap">
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                aria-label={`Editar ${u.name}`}
                                onClick={() => handleOpenModal(u)}
                                className="btn-icon"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              {u.uid !== currentUser.uid && (
                                <button
                                  type="button"
                                  disabled={pendingUserId === u.uid}
                                  aria-label={`Revocar acceso de ${u.name}`}
                                  onClick={() => setUserToRevoke(u)}
                                  className="btn-icon text-danger hover:bg-danger hover:border-danger hover:text-white"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredUsers.length === 0 && (
                      <tr>
                        <td colSpan={4} className="p-12 text-center text-muted">
                          <div className="space-y-3">
                            <UserIcon className="w-12 h-12 mx-auto opacity-30" aria-hidden="true" />
                            <p>
                              {searchTerm
                                ? `No se encontraron usuarios para "${searchTerm}".`
                                : 'No hay usuarios activos.'}
                            </p>
                            {searchTerm && (
                              <button
                                type="button"
                                onClick={() => setSearchTerm('')}
                                className="btn btn-ghost mx-auto text-xs"
                              >
                                Limpiar búsqueda
                              </button>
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
              {filteredUsers.map((u) => {
                const initial = (u.name?.trim() || '?').charAt(0).toUpperCase();
                return (
                  <div key={u.id} className="glass-card p-5 space-y-4">
                    <div className="flex justify-between items-center gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-11 h-11 rounded-2xl bg-sidebar border border-border-card flex items-center justify-center text-terracota font-bold text-base shrink-0">
                          {initial}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-main truncate">{u.name}</div>
                          <div className="text-xs text-muted leading-tight truncate">
                            {u.email}
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          type="button"
                          aria-label={`Editar ${u.name}`}
                          onClick={() => handleOpenModal(u)}
                          className="btn-icon"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {u.uid !== currentUser.uid && (
                          <button
                            type="button"
                            disabled={pendingUserId === u.uid}
                            aria-label={`Revocar acceso de ${u.name}`}
                            onClick={() => setUserToRevoke(u)}
                            className="btn-icon text-danger hover:bg-danger hover:border-danger hover:text-white"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between p-3 bg-sidebar/50 rounded-xl">
                      <span className="text-xs font-medium text-muted">Tipo de Cuenta</span>
                      <div className="flex items-center gap-2">
                        {u.role === USER_ROLES.SUPER_ADMIN ? (
                          <Crown className="w-4 h-4 text-amber-700" />
                        ) : u.role === USER_ROLES.ADMIN ? (
                          <Shield className="w-4 h-4 text-terracota" />
                        ) : (
                          <UserIcon className="w-4 h-4 text-muted" />
                        )}
                        <span
                          className={cn(
                            'text-xs font-bold',
                            u.role === USER_ROLES.SUPER_ADMIN
                              ? 'text-amber-800'
                              : u.role === USER_ROLES.ADMIN
                                ? 'text-terracota'
                                : 'text-main'
                          )}
                        >
                          {u.role}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
              {filteredUsers.length === 0 && (
                <div className="glass-card p-12 text-center text-muted space-y-3">
                  <UserIcon className="w-12 h-12 mx-auto opacity-30" aria-hidden="true" />
                  <p>
                    {searchTerm
                      ? `No se encontraron usuarios para "${searchTerm}".`
                      : 'No hay usuarios activos.'}
                  </p>
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="btn btn-ghost mx-auto text-xs"
                    >
                      Limpiar búsqueda
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {isModalOpen && (
        <Modal
          labelledBy="user-modal-title"
          onClose={requestCloseUserModal}
          overlayClassName="p-3 sm:p-4"
          className="rounded-2xl sm:rounded-3xl max-w-md p-5 sm:p-6 max-h-[88vh] flex flex-col"
        >
          <div className="flex justify-between items-center mb-3 sm:mb-4 shrink-0">
            <h2 id="user-modal-title" className="text-lg sm:text-xl font-bold text-terracota">
              {editingUser ? 'Editar Usuario' : 'Nuevo Usuario'}
            </h2>
            <button
              type="button"
              aria-label="Cerrar modal de usuario"
              disabled={submitting}
              onClick={requestCloseUserModal}
              className="btn-icon"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {confirmDiscard && (
            <UnsavedChangesBar
              onKeepEditing={() => setConfirmDiscard(false)}
              onDiscard={() => setIsModalOpen(false)}
            />
          )}

          {formError && (
            <div
              role="alert"
              className="mb-3 p-3 bg-red-50 border border-red-200 text-danger rounded-xl text-xs"
            >
              {formError}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="flex flex-col flex-1 min-h-0 space-y-3 overflow-y-auto pr-1"
          >
            <div className="space-y-1">
              <label htmlFor="userName" className="text-xs font-semibold text-muted ml-1">
                Nombre Completo *
              </label>
              <input
                id="userName"
                type="text"
                className="form-control"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="userEmail" className="text-xs font-semibold text-muted ml-1">
                Email *{' '}
                {editingUser && (
                  <span className="font-normal text-[11px]">(no editable)</span>
                )}
              </label>
              <input
                id="userEmail"
                type="email"
                autoComplete="off"
                className="form-control disabled:opacity-60 disabled:cursor-not-allowed"
                required
                disabled={Boolean(editingUser)}
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              />
            </div>

            {!editingUser && (
              <div className="space-y-1">
                <label
                  htmlFor="userPassword"
                  className="text-xs font-semibold text-muted ml-1"
                >
                  Contraseña (mín. {APP_CONFIG.passwordMinLength} caracteres, letras y números) *
                </label>
                <div className="relative">
                  <input
                    id="userPassword"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={APP_CONFIG.passwordMinLength}
                    className="form-control pr-12"
                    required
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-muted hover:text-terracota rounded-lg"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="userRole" className="text-xs font-semibold text-muted ml-1">
                Rol *
              </label>
              <select
                id="userRole"
                className="form-control py-2.5"
                required
                value={formData.role}
                onChange={(e) =>
                  setFormData({ ...formData, role: e.target.value as UserRole })
                }
              >
                <option value={USER_ROLES.VENDEDOR}>Vendedor</option>
                <option value={USER_ROLES.ADMIN}>Admin</option>
                <option value={USER_ROLES.SUPER_ADMIN}>Super Admin</option>
                <option value={USER_ROLES.VISITA}>Visita</option>
              </select>
            </div>

            <div className="flex justify-end gap-3 pt-4">
              <button
                type="button"
                disabled={submitting}
                onClick={requestCloseUserModal}
                className="btn btn-ghost px-6 h-11"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="btn btn-primary px-6 h-11"
                disabled={submitting}
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {submitting
                  ? 'Procesando...'
                  : editingUser
                    ? 'Actualizar'
                    : 'Crear Usuario'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {userToRevoke && (
        <Modal
          labelledBy="revoke-user-title"
          onClose={() => !pendingUserId && setUserToRevoke(null)}
          className="rounded-3xl max-w-md p-6 sm:p-8 space-y-4"
        >
          <h2 id="revoke-user-title" className="text-xl font-bold text-main">
            ¿Revocar acceso de usuario?
          </h2>
          <p className="text-sm text-muted">
            Se desactivará el perfil de <strong>{userToRevoke.name}</strong> (
            {userToRevoke.email}). No podrá volver a iniciar sesión ni consultar información del
            CRM.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={Boolean(pendingUserId)}
              onClick={() => setUserToRevoke(null)}
              className="btn btn-ghost h-11"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={Boolean(pendingUserId)}
              onClick={confirmRevokeUser}
              className="btn bg-danger text-white hover:opacity-90 h-11"
            >
              {pendingUserId && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {pendingUserId ? 'Revocando...' : 'Revocar Acceso'}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
