"use client";

import React, { useEffect, useMemo, useState } from 'react';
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
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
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
      <button
        type="button"
        aria-label={isOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
        aria-expanded={isOpen}
        aria-controls="primary-sidebar"
        onClick={() => setIsOpen((prev) => !prev)}
        className="lg:!hidden fixed top-4 right-4 z-50 w-11 h-11 flex items-center justify-center bg-white border border-[#8E9692] rounded-xl shadow-lg text-terracota active:scale-90 transition-transform print:hidden"
      >
        {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
      </button>

      <aside
        id="primary-sidebar"
        className={cn(
          'fixed inset-y-0 left-0 z-40 w-64 xl:w-72 bg-sidebar border-r border-[#c6ccc8] flex flex-col transition-transform duration-300 transform lg:translate-x-0 lg:visible print:hidden',
          isOpen ? 'translate-x-0 visible' : '-translate-x-full max-lg:invisible'
        )}
      >
        <div className="p-5 xl:p-6 flex items-center gap-3 xl:gap-4">
          <div className="w-12 h-12 xl:w-14 xl:h-14 flex items-center justify-center bg-transparent shrink-0">
            <Image
              src="/logo.png"
              alt="Logo MÄKA Baby"
              className="w-full h-full object-contain"
              width={56}
              height={56}
            />
          </div>
          <span className="font-bold font-serif text-xl xl:text-2xl tracking-tight text-main">
            MÄKA Baby
          </span>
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
                    ? 'bg-white text-terracota border border-[#c6ccc8] shadow-glass font-semibold'
                    : 'text-muted hover:bg-white hover:text-terracota font-medium'
                )}
                onClick={() => setIsOpen(false)}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3.5 xl:p-4 border-t border-[#c6ccc8]">
          {user && (
            <div className="flex items-center gap-3 mb-3 px-1 xl:px-2">
              <div className="w-9 h-9 xl:w-10 xl:h-10 rounded-full bg-white border border-[#c6ccc8] flex items-center justify-center font-bold text-terracota shadow-sm shrink-0">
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
            <LogOut className="w-5 h-5 shrink-0" />
            <span className="font-medium">
              {isLoggingOut ? 'Cerrando sesión...' : 'Cerrar Sesión'}
            </span>
          </button>
        </div>
      </aside>

      {isOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-black/25 backdrop-blur-sm lg:!hidden print:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}
    </>
  );
};
