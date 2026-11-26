'use client';

import { RESTRICTED_SCHOOL_ADMIN_ROUTES } from '@/lib/auth';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { cn, getInitials } from '@/lib/utils';
import { getSettings } from '@/lib/api';
import { clearAdminSchoolContext, getAdminSchoolContext, getAdminUser, isRestrictedSchoolAdminUser, logoutAdmin, type AdminSchoolContext, type AdminUser } from '@/lib/auth';
import {
  LayoutDashboard, Users, Clock, MapPin, CalendarOff, Smartphone,
  FileText, BarChart3, Bell, Megaphone, Upload, Database, ScrollText, AlertTriangle,
  Settings, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Menu, X, LogOut, CalendarDays, BellRing,
} from 'lucide-react';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';

const menuItems = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  {
    section: 'Pengurusan',
    icon: Users,
    items: [
      { label: 'Pengguna', href: '/users', icon: Users },
    { label: 'Permohonan Akaun', href: '/account-requests', icon: Users },
      { label: 'Kehadiran', href: '/attendance', icon: Clock },
      { label: 'Waktu Bekerja', href: '/work-hours', icon: Clock },
      { label: 'GPS & Geofencing', href: '/locations', icon: MapPin },
      { label: 'Lokasi Guru', href: '/teacher-locations', icon: MapPin },
      { label: 'Cuti & Tugas Rasmi', href: '/leave', icon: CalendarOff },
      { label: 'Permohonan Kecemasan', href: '/emergency-requests', icon: AlertTriangle },
      { label: 'Peranti', href: '/devices', icon: Smartphone },
    ],
  },
  {
    section: 'Laporan & Analisis',
    icon: FileText,
    items: [
      { label: 'Laporan', href: '/reports', icon: FileText },
      { label: 'Analisis', href: '/analytics', icon: BarChart3 },
    ],
  },
  {
    section: 'Komunikasi',
    icon: Bell,
    items: [
      { label: 'Notifikasi', href: '/notifications', icon: Bell },
      { label: 'Pengurusan Reminder', href: '/reminder-settings', icon: BellRing },
      { label: 'Pengumuman', href: '/announcements', icon: Megaphone },
    ],
  },
  {
    section: 'Sistem',
    icon: Settings,
    items: [
      { label: 'Import Data', href: '/import', icon: Upload },
      { label: 'Backup', href: '/backup', icon: Database },
      { label: 'Pengurusan Data', href: '/data-management', icon: Database },
      { label: 'Log Aktiviti', href: '/audit-log', icon: ScrollText },
      { label: 'Tetapan', href: '/settings', icon: Settings },
      { label: 'Pengurusan Takwim', href: '/calendar', icon: CalendarDays },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [schoolContext, setSchoolContext] = useState<AdminSchoolContext | null>(null);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    'Pengurusan': true,
    'Laporan & Analisis': false,
    'Komunikasi': false,
    'Sistem': false,
  });

  const handleLogout = () => {
    logoutAdmin();
    router.replace('/login');
  };

  const returnToSuperAdmin = () => {
    clearAdminSchoolContext();
    router.push('/super-admin');
  };

  useEffect(() => {
    setAdmin(getAdminUser());
    setSchoolContext(getAdminSchoolContext());
  }, []);

  const isSchoolAdmin = isRestrictedSchoolAdminUser(admin);
  const schoolAdminRoutes = new Set(RESTRICTED_SCHOOL_ADMIN_ROUTES);

  const visibleMenuItems = isSchoolAdmin
    ? menuItems
        .filter((item) => 'section' in item && item.section === 'Pengurusan')
        .map((item) => ({
          ...item,
          items: item.items?.filter((subItem) => schoolAdminRoutes.has(subItem.href)),
        }))
    : menuItems;

  const toggleSection = (section: string) => {
    setExpandedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const NavContent = () => (
    <>
      <div className="flex h-16 items-center gap-3 border-b border-primary-800 px-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-transparent font-bold text-white">
          <img src="/icon.png" alt="Logo SATRIA" className="h-full w-full object-contain p-0.5" />
        </div>
        {!collapsed && (
          <div>
            <p className="text-lg font-bold tracking-wider text-white">SATRIA</p>
            <p className="text-[10px] text-primary-200">Admin Panel</p>
          </div>
        )}
      </div>

      {schoolContext && !collapsed && (
        <div className="mx-3 mt-3 rounded-lg bg-white/10 p-3 text-white">
          <p className="text-[10px] uppercase tracking-wide text-primary-200">Dashboard sekolah</p>
          <p className="mt-1 truncate text-sm font-semibold" title={schoolContext.name}>{schoolContext.name}</p>
          {admin?.role === 'super_admin' && <button type="button" onClick={returnToSuperAdmin} className="mt-2 text-xs text-primary-100 underline hover:text-white">Kembali ke Super Admin</button>}
        </div>
      )}

      <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
        {visibleMenuItems.map((item, i) => {
          if ('href' in item) {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(item.href + '/');
            return (
              <Link
                key={item.href}
                href={item.href || ''}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all',
                  active
                    ? 'bg-white/15 text-white shadow-sm'
                    : 'text-primary-100 hover:bg-white/10 hover:text-white'
                )}
              >
                <Icon className="h-5 w-5 shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          }

          if ('section' in item) {
            const Icon = item.icon!;
            const isExpanded = expandedSections[item.section];
            const hasActiveItem = item.items?.some(
              (subItem) => pathname === subItem.href || pathname.startsWith(subItem.href + '/')
            );

            return (
              <div key={item.section}>
                <button
                  onClick={() => toggleSection(item.section)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all',
                    hasActiveItem
                      ? 'bg-white/15 text-white shadow-sm'
                      : 'text-primary-100 hover:bg-white/10 hover:text-white'
                  )}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  {!collapsed && (
                    <>
                      <span className="flex-1 text-left">{item.section}</span>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 shrink-0" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0" />
                      )}
                    </>
                  )}
                </button>
                {!collapsed && isExpanded && item.items && (
                  <div className="ml-6 mt-1 space-y-0.5">
                    {item.items.map((subItem) => {
                      const SubIcon = subItem.icon;
                      const subActive = pathname === subItem.href || pathname.startsWith(subItem.href + '/');
                      return (
                        <Link
                          key={subItem.href}
                          href={subItem.href || ''}
                          onClick={() => setMobileOpen(false)}
                          className={cn(
                            'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all',
                            subActive
                              ? 'bg-white/15 text-white shadow-sm'
                              : 'text-primary-100 hover:bg-white/10 hover:text-white'
                          )}
                        >
                          <SubIcon className="h-4 w-4 shrink-0" />
                          <span>{subItem.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          return null;
        })}
      </nav>

      <div className="border-t border-primary-800 p-3 space-y-1">
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-primary-100 hover:bg-red-500/20 hover:text-white transition-all"
        >
          <LogOut className="h-5 w-5 shrink-0" />
          {!collapsed && <span>Log Keluar</span>}
        </button>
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
  const router = useRouter();
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [schoolLogo, setSchoolLogo] = useState<string | null>(null);

  useEffect(() => {
    const currentAdmin = getAdminUser();
    setAdmin(currentAdmin);
    if (!currentAdmin || currentAdmin.role === 'super_admin' || !currentAdmin.school_id) return;
    getSettings(currentAdmin.school_id)
      .then((settings) => {
        const logo = typeof settings?.school_logo === 'string' ? settings.school_logo.trim() : '';
        setSchoolLogo(logo || null);
      })
      .catch((error) => console.error('Gagal memuatkan logo sekolah pentadbir:', error));
  }, []);

  const handleLogout = () => {
    logoutAdmin();
    router.replace('/login');
  };

  return (
    <header className="sticky top-0 z-30 border-b bg-white/80 backdrop-blur-md">
      <div className="flex h-16 items-center justify-between px-4 lg:px-8">
        <div className="pl-12 lg:pl-0">
          <h1 className="text-xl font-bold text-gray-900">{title}</h1>
          {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg bg-primary-50 px-3 py-1.5">
            <div className={`flex h-8 w-8 items-center justify-center overflow-hidden rounded-full text-sm font-bold text-white ${schoolLogo ? 'bg-transparent' : 'bg-primary'}`}>
              {schoolLogo ? (
                <img
                  src={schoolLogo}
                  alt="Logo Sekolah"
                  className="h-full w-full bg-transparent object-contain p-0.5"
                  onError={() => setSchoolLogo(null)}
                />
              ) : (
                admin ? getInitials(admin.nama) : 'A'
              )}
            </div>
            <div className="hidden sm:block">
              <p className="text-sm font-semibold text-gray-900">{admin?.nama || 'Admin'}</p>
              <p className="text-xs text-gray-500">{admin?.jawatan || 'Pentadbir'}</p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={handleLogout} className="shrink-0">
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Log Keluar</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
