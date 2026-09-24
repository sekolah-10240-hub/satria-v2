'use client';

import { SCHOOL_ADMIN_ROUTES } from '@/lib/auth';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { getAdminUser, setAdminUser, clearAdminSession, ADMIN_API_BASE } from '@/lib/auth';

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setError('');
    async function validate() {
      const cached = getAdminUser();
      if (!cached?.sessionToken) {
        router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        return;
      }
      try {
        const response = await fetch(`${ADMIN_API_BASE}/api/admin/users?mode=access`, {
          headers: { 'x-satria-admin-session': cached.sessionToken }, cache: 'no-store',
        });
        const result = await response.json();
        if (cancelled) return;
        if (response.status === 401 || response.status === 403) {
          clearAdminSession();
          router.replace(`/login?next=${encodeURIComponent(pathname)}`);
          return;
        }
        if (!response.ok || !result.user) throw new Error('Semakan akses gagal.');
        const user = { ...cached, ...result.user };
        setAdminUser(user);
        const isSchoolAdmin = user.role !== 'admin' && user.school_admin_access === true;
        if (isSchoolAdmin && !SCHOOL_ADMIN_ROUTES.some(route => pathname === route || pathname.startsWith(route + '/'))) {
          router.replace('/users');
          return;
        }
        setReady(true);
      } catch {
        if (cancelled) return;
        setError('Tidak dapat menyemak akses. Sila cuba semula.');
      }
    }
    validate();
    return () => { cancelled = true; };
  }, [router, pathname, retry]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 text-sm text-gray-500">
        {error ? <div role="alert" className="text-center space-y-3">
          <p>{error}</p>
          <button type="button" className="rounded-lg border px-4 py-2" onClick={() => setRetry(value => value + 1)}>Cuba semula</button>
        </div> : 'Memuatkan...'}
      </div>
    );
  }

  return <>{children}</>;
}
