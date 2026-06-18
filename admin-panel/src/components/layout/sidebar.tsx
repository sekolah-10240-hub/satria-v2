'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { getPendingLeaveCount } from '@/lib/api';
import {
  LayoutDashboard, Users, Clock, MapPin, CalendarOff, Smartphone,
  FileText, BarChart3, Bell, Megaphone, Upload, Database, ScrollText,
  Settings, ChevronLeft, ChevronRight, Menu, X,
} from 'lucide-react';
import { useState, useEffect } from 'react';

const menuItems = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { section: 'Pengurusan' },
  { label: 'Pengguna', href: '/users', icon: Users },
  { label: 'Kehadiran', href: '/attendance', icon: Clock },
  { label: 'Waktu Bekerja', href: '/work-hours', icon: Clock },
  { label: 'GPS & Geofencing', href: '/locations', icon: MapPin },
  { label: 'Cuti & Tugas Rasmi', href: '/leave', icon: CalendarOff },
  { label: 'Peranti', href: '/devices', icon: Smartphone },
  { section: 'Laporan & Analisis' },
  { label: 'Laporan', href: '/reports', icon: FileText },
  { label: 'Analisis', href: '/analytics', icon: BarChart3 },
  { section: 'Komunikasi' },
  { label: 'Notifikasi', href: '/notifications', icon: Bell },
  { label: 'Pengumuman', href: '/announcements', icon: Megaphone },
  { section: 'Sistem' },
  { label: 'Import Data', href: '/import', icon: Upload },
  { label: 'Backup', href: '/backup', icon: Database },
  { label: 'Log Aktiviti', href: '/audit-log', icon: ScrollText },
  { label: 'Tetapan', href: '/settings', icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pendingLeave, setPendingLeave] = useState(0);

  useEffect(() => {
    getPendingLeaveCount().then(setPendingLeave);
    const interval = setInterval(() => getPendingLeaveCount().then(setPendingLeave), 60000);
    return () => clearInterval(interval);
  }, [pathname]);

  const NavContent = () => (
    <>
      <div className="flex h-16 items-center gap-3 border-b border-primary-800 px-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 font-bold text-white">S</div>
        {!collapsed && (
          <div>
            <p className="text-lg font-bold tracking-wider text-white">SATRIA</p>
            <p className="text-[10px] text-primary-200">Admin Panel</p>
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
        {menuItems.map((item, i) => {
          if ('section' in item) {
            return !collapsed ? (
              <p key={i} className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-primary-300">
                {item.section}
              </p>
            ) : <div key={i} className="pt-2" />;
          }
          const Icon = item.icon!;
          const active = pathname === item.href || pathname.startsWith(item.href + '/');
          const badge = item.href === '/leave' && pendingLeave > 0 ? pendingLeave : 0;
          return (
            <Link
              key={item.href}
              href={item.href!}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all',
                active
                  ? 'bg-white/15 text-white shadow-sm'
                  : 'text-primary-100 hover:bg-white/10 hover:text-white'
              )}
            >
              <Icon className="h-5 w-5 shrink-0" />
              {!collapsed && (
                <span className="flex flex-1 items-center justify-between gap-2">
                  <span>{item.label}</span>
                  {badge > 0 && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1.5 text-[10px] font-bold text-amber-950">
                      {badge}
                    </span>
                  )}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-primary-800 p-3">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="hidden lg:flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-primary-200 hover:bg-white/10 hover:text-white"
        >
          {collapsed ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
          {!collapsed && <span>Kuncikan</span>}
        </button>
      </div>
    </>
  );

  return (
    <>
      <button
        onClick={() => setMobileOpen(true)}
        className="fixed top-4 left-4 z-50 rounded-lg bg-primary p-2 text-white shadow-lg lg:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      <aside className={cn(
        'fixed inset-y-0 left-0 z-50 flex flex-col bg-primary-800 transition-all duration-300',
        collapsed ? 'w-[72px]' : 'w-64',
        mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
      )}>
        <button onClick={() => setMobileOpen(false)} className="absolute top-4 right-3 text-white lg:hidden">
          <X className="h-5 w-5" />
        </button>
        <NavContent />
      </aside>

      <div className={cn('hidden lg:block shrink-0 transition-all', collapsed ? 'w-[72px]' : 'w-64')} />
    </>
  );
}

export function Header({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="sticky top-0 z-30 border-b bg-white/80 backdrop-blur-md">
      <div className="flex h-16 items-center justify-between px-4 lg:px-8">
        <div className="pl-12 lg:pl-0">
          <h1 className="text-xl font-bold text-gray-900">{title}</h1>
          {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-3">
          <button className="relative rounded-lg p-2 hover:bg-gray-100">
            <Bell className="h-5 w-5 text-gray-600" />
            <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">3</span>
          </button>
          <div className="flex items-center gap-2 rounded-lg bg-primary-50 px-3 py-1.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">A</div>
            <div className="hidden sm:block">
              <p className="text-sm font-semibold text-gray-900">Admin</p>
              <p className="text-xs text-gray-500">Pentadbir</p>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
