'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { getAdminUser } from '@/lib/auth';

export function AuthGuard({ children, role = 'school_admin' }: { children: React.ReactNode; role?: 'school_admin' | 'super_admin' }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (role === 'super_admin' && pathname === '/super-admin/login') {
      setReady(true);
      return;
    }
    const user = getAdminUser();
    const schoolAdminPages = ['/users', '/account-requests', '/attendance', '/work-hours', '/teacher-locations', '/locations', '/leave', '/devices'];
    if (user?.role === 'admin_school' && !schoolAdminPages.some(path => pathname === path || pathname.startsWith(`${path}/`))) {
      router.replace('/users');
      return;
    }
    const allowed = role === 'super_admin'
      ? user?.role === 'super_admin'
      : Boolean(user && ['admin', 'admin_school', 'school_admin', 'super_admin'].includes(user.role));
    if (!allowed) {
      if (user?.role === 'super_admin' && role !== 'super_admin') router.replace('/super-admin');
      else router.replace(`${role === 'super_admin' ? '/super-admin/login' : '/login'}?next=${encodeURIComponent(pathname)}`);
      return;
    }
    setReady(true);
  }, [router, pathname, role]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 text-sm text-gray-500">
        Memuatkan...
      </div>
    );
  }

  return <>{children}</>;
}
