"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  CircleDollarSign,
  UserCircle,
  Settings,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { USER_ROLES } from '@/config/app.config';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';

export const Sidebar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const toggleBtnRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const wasOpenRef = useRef(false);

  const navItems = useMemo(() => {
    const base = [
      { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
      { label: 'Clientes', href: '/clients', icon: UserCircle },
      { label: 'Ventas', href: '/sales', icon: CircleDollarSign },
    ];
    if (user?.role === USER_ROLES.SUPER_ADMIN) {
      base.push({ label: 'Usuarios', href: '/users', icon: Users });
    }
    base.push({ label: 'Perfil', href: '/settings', icon: Settings });
    return base;
  }, [user?.role]);

  useEffect(() => {
    if (!isOpen) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        toggleBtnRef.current?.focus();
      }
      return;
    }

    wasOpenRef.current = true;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const firstLink = sidebarRef.current?.querySelector<HTMLElement>('nav a[href]');
    firstLink?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logout();
    } catch {
      setIsLoggingOut(false);
    }
  };

  const userInitial = (user?.name?.trim() || '?').charAt(0).toUpperCase();

  return (
    <>
      <div className="lg:hidden fixed top-0 inset-x-0 z-30 bg-background/95 backdrop-blur-sm border-b border-border-card pt-[env(safe-area-inset-top)] print:hidden">
        <div className="h-16 px-4 flex items-center justify-between gap-3">
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
            <Image
              src="/logo.png"
              alt="Logo MÄKA Baby"
              className="w-9 h-9 object-contain shrink-0"
              width={36}
              height={36}
            />
            <span className="font-bold font-serif text-lg tracking-tight text-main truncate">
              MÄKA Baby
            </span>
          </Link>
          <button
            ref={toggleBtnRef}
            type="button"
            aria-label={isOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
            aria-expanded={isOpen}
            aria-controls="primary-sidebar"
            onClick={() => setIsOpen((prev) => !prev)}
            className="w-11 h-11 flex items-center justify-center bg-white border border-border rounded-xl shadow-sm text-terracota active:scale-95 transition-transform shrink-0"
          >
            {isOpen ? (
              <X className="w-6 h-6" aria-hidden="true" />
            ) : (
              <Menu className="w-6 h-6" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <aside
        ref={sidebarRef}
        id="primary-sidebar"
        className={cn(
          'fixed inset-y-0 left-0 z-40 w-64 xl:w-72 bg-sidebar border-r border-border-card flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] transition-transform duration-300 transform lg:translate-x-0 lg:visible print:hidden',
          isOpen ? 'translate-x-0 visible shadow-2xl' : '-translate-x-full max-lg:invisible'
        )}
      >
        <div className="p-5 xl:p-6 flex items-center justify-between gap-3 xl:gap-4">
          <div className="flex items-center gap-3 xl:gap-4 min-w-0">
            <div className="w-12 h-12 xl:w-14 xl:h-14 flex items-center justify-center bg-transparent shrink-0">
              <Image
                src="/logo.png"
                alt="Logo MÄKA Baby"
                className="w-full h-full object-contain"
                width={56}
                height={56}
              />
            </div>
            <span className="font-bold font-serif text-xl xl:text-2xl tracking-tight text-main truncate">
              MÄKA Baby
            </span>
          </div>
          <button
            type="button"
            aria-label="Cerrar menú de navegación"
            onClick={() => setIsOpen(false)}
            className="lg:hidden btn-icon shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Navegación principal" className="flex-1 px-3 xl:px-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-3 px-3.5 py-2.5 xl:px-4 xl:py-3 rounded-xl transition-all duration-200 text-sm xl:text-base min-h-11',
                  isActive
                    ? 'bg-white text-terracota border border-border-card shadow-glass font-semibold'
                    : 'text-muted hover:bg-white hover:text-terracota font-medium'
                )}
                onClick={() => setIsOpen(false)}
              >
                <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3.5 xl:p-4 border-t border-border-card">
          {user && (
            <div className="flex items-center gap-3 mb-3 px-1 xl:px-2">
              <div className="w-9 h-9 xl:w-10 xl:h-10 rounded-full bg-white border border-border-card flex items-center justify-center font-bold text-terracota shadow-sm shrink-0">
                {userInitial}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-semibold truncate">{user.name}</span>
                <span className="text-xs text-muted truncate">{user.role}</span>
              </div>
            </div>
          )}
          <button
            type="button"
            disabled={isLoggingOut}
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 xl:px-4 xl:py-3 rounded-xl text-terracota hover:bg-white transition-all duration-200 text-sm xl:text-base min-h-11 disabled:opacity-50"
          >
            <LogOut className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span className="font-medium">
              {isLoggingOut ? 'Cerrando sesión...' : 'Cerrar Sesión'}
            </span>
          </button>
        </div>
      </aside>

      {isOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-black/25 backdrop-blur-sm lg:hidden print:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}
    </>
  );
};
