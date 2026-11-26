'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Building2, CalendarDays, ClipboardCheck, LayoutDashboard, LogOut, Menu, School, ShieldCheck, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getAdminUser, logoutAdmin } from '@/lib/auth';
import { cn } from '@/lib/utils';

const GROUPS = [
  { title: 'Utama', items: [{ label: 'Ringkasan', href: '/super-admin', icon: LayoutDashboard }] },
  {
    title: 'Sekolah',
    items: [
      { label: 'Pengurusan Sekolah', href: '/super-admin/schools', icon: Building2 },
      { label: 'Buka Admin Sistem', href: '/super-admin?section=sekolah', icon: School },
      { label: 'Admin Sistem', href: '/super-admin/system-admins', icon: Users },
    ],
  },
  {
    title: 'Pengguna & Pendaftaran',
    items: [
      { label: 'Pengguna Mengikut Sekolah', href: '/super-admin?section=pengguna', icon: Users },
      { label: 'Kelulusan Pendaftaran', href: '/super-admin?section=pendaftaran', icon: ClipboardCheck },
    ],
  },
  { title: 'Takwim', items: [{ label: 'Cuti Kementerian', href: '/super-admin/calendar', icon: CalendarDays }] },
];

function Nav({ onNavigate }: { onNavigate: () => void }) {
  const pathname = usePathname();
  const section = useSearchParams().get('section');
  const isActive = (href: string) => {
    const [path, query] = href.split('?');
    if (pathname !== path) return false;
    const target = query ? new URLSearchParams(query).get('section') : null;
    return target === section;
  };
  return <nav className="flex-1 space-y-5 overflow-y-auto p-4">
    {GROUPS.map((group) => <div key={group.title}>
      <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{group.title}</p>
      <div className="space-y-1">{group.items.map((item) => <Link key={item.href} href={item.href} onClick={onNavigate}
        className={cn('flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors', isActive(item.href) ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800')}>
        <item.icon className="h-4 w-4" />{item.label}
      </Link>)}</div>
    </div>)}
  </nav>;
}

export function SuperAdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const user = getAdminUser();
  if (pathname === '/super-admin/login') return <>{children}</>;

  const sidebar = <div className="flex h-full flex-col bg-slate-950 text-white">
    <div className="flex items-center gap-3 border-b border-slate-800 p-4"><ShieldCheck className="h-7 w-7 text-indigo-300" /><div><p className="font-semibold">SATRIA Super Admin</p><p className="text-xs text-slate-400">Portal kawalan semua sekolah</p></div></div>
    <Suspense fallback={<div className="flex-1" />}><Nav onNavigate={() => setOpen(false)} /></Suspense>
    <div className="border-t border-slate-800 p-4">
      <p className="mb-2 truncate text-sm text-slate-300">{user?.nama}</p>
      <Button variant="outline" className="w-full border-slate-600 bg-transparent text-white hover:bg-slate-800" onClick={() => { logoutAdmin(); router.replace('/super-admin/login'); }}><LogOut className="mr-2 h-4 w-4" />Log keluar</Button>
    </div>
  </div>;

  return <div className="flex min-h-screen bg-slate-50">
    <aside className="hidden w-64 shrink-0 lg:block"><div className="fixed inset-y-0 w-64">{sidebar}</div></aside>
    {open && <div className="fixed inset-0 z-40 flex lg:hidden"><div className="w-64">{sidebar}</div><button type="button" aria-label="Tutup menu" className="flex-1 bg-black/50" onClick={() => setOpen(false)} /></div>}
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-3 border-b bg-white p-3 lg:hidden"><Button variant="outline" size="sm" onClick={() => setOpen(!open)}>{open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}</Button><span className="font-semibold">SATRIA Super Admin</span></div>
      {children}
    </div>
  </div>;
}
