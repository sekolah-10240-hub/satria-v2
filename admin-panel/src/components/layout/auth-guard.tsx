'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { getAdminUser } from '@/lib/auth';

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const user = getAdminUser();
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }

    const isSchoolAdmin = user.role !== 'admin' && user.school_admin_access === true;
    if (isSchoolAdmin) {
      const allowedRoutes = [
        '/users',
        '/account-requests',
        '/attendance',
        '/teacher-locations',
        '/leave',
      ];
      const allowed = allowedRoutes.some(
        (route) => pathname === route || pathname.startsWith(route + '/')
      );

      if (!allowed) {
        router.replace('/users');
        return;
      }
    }

    setReady(true);
  }, [router, pathname]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 text-sm text-gray-500">
        Memuatkan...
      </div>
    );
  }

  return <>{children}</>;
}
