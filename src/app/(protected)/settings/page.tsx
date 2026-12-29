"use client";

import React, { useState } from 'react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import { doc, updateDoc } from 'firebase/firestore';
import {
  User as UserIcon,
  Mail,
  Lock,
  Save,
  Eye,
  EyeOff,
  Loader2,
  Truck,
} from 'lucide-react';
import { APP_CONFIG, USER_ROLES } from '@/config/app.config';
import { useAuth } from '@/context/AuthContext';
import { useStore } from '@/hooks/useStore';
import { useToast } from '@/components/ui/Toast';
import { auth, db } from '@/lib/firebase';
import { validatePasswordPolicy } from '@/lib/validation';
import { getFriendlyFirebaseError } from '@/lib/firebase-errors';
import type { CompanyProfile } from '@/types';

function CompanyProfileForm({
  initial,
  onSave,
}: {
  initial: CompanyProfile | null;
  onSave: (profile: Partial<CompanyProfile>) => Promise<CompanyProfile>;
}) {
  const { showToast } = useToast();
  const [senderName, setSenderName] = useState(initial?.senderName ?? '');
  const [addressLine1, setAddressLine1] = useState(initial?.addressLine1 ?? '');
  const [addressLine2, setAddressLine2] = useState(initial?.addressLine2 ?? '');
  const [city, setCity] = useState(initial?.city || 'Bogotá D.C.');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [savingCompany, setSavingCompany] = useState(false);
  const [companySuccess, setCompanySuccess] = useState('');
  const [companyError, setCompanyError] = useState('');

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingCompany) return;
    setCompanySuccess('');
    setCompanyError('');
    setSavingCompany(true);
    try {
      await onSave({ senderName, addressLine1, addressLine2, city, phone });
      setCompanySuccess('Datos de remitente para etiquetas guardados correctamente.');
      showToast('Datos de remitente guardados.', 'success');
    } catch (err: unknown) {
      setCompanyError(
        err instanceof Error && !('code' in err)
          ? err.message
          : getFriendlyFirebaseError(err, 'No se pudo guardar la configuración de remitente.')
      );
    } finally {
      setSavingCompany(false);
    }
  };

  return (
    <div className="glass-card p-6 sm:p-8 rounded-2xl lg:rounded-3xl">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2.5 bg-sidebar text-terracota rounded-2xl">
          <Truck className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-main">Remitente en Etiquetas de Envío</h2>
          <p className="text-xs text-muted">
            Datos impresos en el encabezado de las etiquetas logísticas (protegidos bajo sesión).
          </p>
        </div>
      </div>

      <form onSubmit={handleSaveCompany} className="space-y-4">
        {companySuccess && (
          <div
            role="status"
            aria-live="polite"
            className="p-3.5 bg-green-50 text-green-800 rounded-xl border border-green-200 text-sm"
          >
            {companySuccess}
          </div>
        )}
        {companyError && (
          <div
            role="alert"
            className="p-3.5 bg-red-50 text-danger rounded-xl border border-red-200 text-sm"
          >
            {companyError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor="senderName" className="text-xs font-semibold text-muted ml-1">
              Nombre o Razón Social *
            </label>
            <input
              id="senderName"
              type="text"
              required
              className="form-control"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="senderPhone" className="text-xs font-semibold text-muted ml-1">
              Teléfono de Contacto *
            </label>
            <input
              id="senderPhone"
              type="tel"
              required
              className="form-control"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="senderAddr1" className="text-xs font-semibold text-muted ml-1">
            Dirección Principal *
          </label>
          <input
            id="senderAddr1"
            type="text"
            required
            className="form-control"
            value={addressLine1}
            onChange={(e) => setAddressLine1(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor="senderAddr2" className="text-xs font-semibold text-muted ml-1">
              Complemento / Conjunto (opcional)
            </label>
            <input
              id="senderAddr2"
              type="text"
              className="form-control"
              value={addressLine2}
              onChange={(e) => setAddressLine2(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="senderCity" className="text-xs font-semibold text-muted ml-1">
              Ciudad *
            </label>
            <input
              id="senderCity"
              type="text"
              required
              className="form-control"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </div>
        </div>

        <div className="pt-2">
          <button type="submit" disabled={savingCompany} className="btn btn-primary h-11 text-sm">
            {savingCompany ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-4 h-4" aria-hidden="true" />
            )}
            {savingCompany ? 'Guardando...' : 'Guardar Remitente'}
          </button>
        </div>
      </form>
    </div>
  );
}

function UserProfileForm({
  user,
  isReadOnlyRole,
}: {
  user: NonNullable<ReturnType<typeof useAuth>['user']>;
  isReadOnlyRole: boolean;
}) {
  const { showToast } = useToast();
  const [name, setName] = useState(user.name || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loadingProfile) return;
    setSuccess('');
    setError('');

    if (!auth.currentUser) return;
    if (isReadOnlyRole) {
      setError('El rol Visita no tiene permisos para modificar el perfil.');
      return;
    }

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError('El nombre debe tener al menos 2 caracteres.');
      return;
    }

    if (newPassword) {
      const pwdPolicyErr = validatePasswordPolicy(newPassword);
      if (pwdPolicyErr) {
        setError(pwdPolicyErr);
        return;
      }
      if (!currentPassword) {
        setError('Ingresa tu contraseña actual para confirmar el cambio de clave.');
        return;
      }
      if (!auth.currentUser.email) {
        setError('Tu cuenta no tiene un correo electrónico asociado para cambiar la contraseña.');
        return;
      }
    }

    setLoadingProfile(true);
    try {
      // Reautenticar primero si cambia contraseña para evitar mutaciones parciales de nombre
      if (newPassword && auth.currentUser.email) {
        const credential = EmailAuthProvider.credential(
          auth.currentUser.email,
          currentPassword
        );
        await reauthenticateWithCredential(auth.currentUser, credential);
        await updatePassword(auth.currentUser, newPassword);
      }

      if (trimmedName !== user.name) {
        await updateProfile(auth.currentUser, { displayName: trimmedName });
        await updateDoc(doc(db, 'users', auth.currentUser.uid), {
          name: trimmedName,
          updatedAt: new Date().toISOString(),
        });
      }

      setSuccess('¡Perfil actualizado con éxito!');
      showToast('Perfil actualizado correctamente.', 'success');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err: unknown) {
      setError(getFriendlyFirebaseError(err, 'No se pudo actualizar tu perfil.'));
    } finally {
      setLoadingProfile(false);
    }
  };

  return (
    <div className="glass-card p-6 sm:p-8 rounded-2xl lg:rounded-3xl">
      <form onSubmit={handleUpdateProfile} className="space-y-4 sm:space-y-5">
        {success && (
          <div
            role="status"
            aria-live="polite"
            className="p-3.5 sm:p-4 bg-green-50 text-green-800 rounded-xl sm:rounded-2xl border border-green-200 text-sm"
          >
            {success}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="p-3.5 sm:p-4 bg-red-50 text-danger rounded-xl sm:rounded-2xl border border-red-200 text-sm"
          >
            {error}
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="profileName"
            className="text-xs sm:text-sm font-semibold text-muted flex items-center gap-2 ml-1"
          >
            <UserIcon className="w-4 h-4" /> Nombre Completo *
          </label>
          <input
            id="profileName"
            type="text"
            className="form-control disabled:opacity-60 disabled:cursor-not-allowed"
            value={name}
            disabled={isReadOnlyRole || loadingProfile}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="profileEmail"
            className="text-xs sm:text-sm font-semibold text-muted flex items-center gap-2 ml-1"
          >
            <Mail className="w-4 h-4" /> Correo Electrónico
          </label>
          <input
            id="profileEmail"
            type="email"
            aria-describedby="profileEmailNote"
            className="form-control opacity-60 cursor-not-allowed"
            value={user.email ?? ''}
            disabled
          />
          <p id="profileEmailNote" className="text-xs text-muted ml-2">
            El correo electrónico no se puede cambiar por seguridad.
          </p>
        </div>

        <div className="space-y-1.5 pt-2">
          <label
            htmlFor="profileNewPassword"
            className="text-xs sm:text-sm font-semibold text-muted flex items-center gap-2 ml-1"
          >
            <Lock className="w-4 h-4" /> Nueva Contraseña (mín. {APP_CONFIG.passwordMinLength} caracteres, letras y números)
          </label>
          <div className="relative">
            <input
              id="profileNewPassword"
              type={showNewPassword ? 'text' : 'password'}
              autoComplete="new-password"
              className="form-control pr-12 disabled:opacity-60 disabled:cursor-not-allowed"
              placeholder="Dejar en blanco para no cambiar"
              value={newPassword}
              disabled={isReadOnlyRole || loadingProfile}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={APP_CONFIG.passwordMinLength}
            />
            {newPassword && (
              <button
                type="button"
                aria-label={showNewPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                onClick={() => setShowNewPassword((prev) => !prev)}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-muted hover:text-terracota rounded-lg"
              >
                {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            )}
          </div>
        </div>

        {newPassword && (
          <div className="space-y-1.5">
            <label
              htmlFor="profileCurrentPassword"
              className="text-xs sm:text-sm font-semibold text-muted flex items-center gap-2 ml-1"
            >
              <Lock className="w-4 h-4" /> Contraseña Actual (requerida para confirmar) *
            </label>
            <input
              id="profileCurrentPassword"
              type="password"
              autoComplete="current-password"
              className="form-control"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
        )}

        <div className="pt-3 sm:pt-4">
          <button
            type="submit"
            className="btn btn-primary w-full justify-center h-11 sm:h-12 text-sm sm:text-base"
            disabled={loadingProfile || isReadOnlyRole}
          >
            {loadingProfile ? (
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-5 h-5" aria-hidden="true" />
            )}
            {loadingProfile ? 'Guardando...' : 'Guardar Cambios'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function SettingsPage() {
  const { user } = useAuth();
  const { companyProfile, saveCompanyProfile } = useStore();

  const isReadOnlyRole = user?.role === USER_ROLES.VISITA;
  const isAdmin =
    user?.role === USER_ROLES.ADMIN || user?.role === USER_ROLES.SUPER_ADMIN;

  return (
    <div className="max-w-2xl mx-auto space-y-6 lg:space-y-8">
      <header>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Mi Perfil</h1>
        <p className="text-muted mt-1 text-sm sm:text-base">
          Gestione sus datos personales y configuración de seguridad.
        </p>
      </header>

      {user && (
        <UserProfileForm
          key={`${user.uid}:${user.name}`}
          user={user}
          isReadOnlyRole={isReadOnlyRole}
        />
      )}

      {isAdmin && (
        <CompanyProfileForm
          key={companyProfile?.updatedAt ?? 'empty'}
          initial={companyProfile}
          onSave={saveCompanyProfile}
        />
      )}
    </div>
  );
}
