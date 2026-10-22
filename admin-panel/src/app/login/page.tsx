'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { loginWithIC, getAdminUser } from '@/lib/auth';
import { getSettings } from '@/lib/api';
import { Shield } from 'lucide-react';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next') || '/dashboard';
  const [noKp, setNoKp] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [schoolLogo, setSchoolLogo] = useState<string | null>(null);

  useEffect(() => {
    const user = getAdminUser();
    if (!user) return;

    const destination = user.role === 'super_admin'
      ? '/super-admin'
      : user.role !== 'admin' && user.school_admin_access === true
        ? '/users'
        : next;

    router.replace(destination);
  }, [router, next]);

  useEffect(() => {
    getSettings().then((s) => {
      if (s?.school_logo) setSchoolLogo(s.school_logo as string);
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await loginWithIC(noKp);
      const destination = user.role === 'super_admin'
        ? '/super-admin'
        : user.role !== 'admin' && user.school_admin_access === true
          ? '/users'
          : next;
      router.replace(destination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Log masuk gagal.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-primary-900 via-primary-800 to-primary-700 p-4">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl bg-primary text-white">
            {schoolLogo ? (
              <img
                src={schoolLogo}
                alt="Logo Sekolah"
                className="h-full w-full object-contain bg-white p-1"
                onError={() => setSchoolLogo(null)}
              />
            ) : (
              <Shield className="h-7 w-7" />
            )}
          </div>
          <CardTitle className="text-2xl">SATRIA Admin</CardTitle>
          <p className="text-sm text-gray-500">Log masuk dengan nombor kad pengenalan pentadbir</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-sm font-medium">No. Kad Pengenalan</label>
              <Input
                value={noKp}
                onChange={e => setNoKp(e.target.value)}
                placeholder="800101015432"
                inputMode="numeric"
                autoComplete="username"
                required
              />
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Menyemak...' : 'Log Masuk'}
            </Button>
          </form>
          <p className="mt-5 text-center text-sm">
            <a className="font-medium text-primary underline" href="/register-school">Daftar sekolah dan Admin Sistem</a>
            {' · '}
            <a className="font-medium text-primary underline" href="/super-admin/login">Log masuk Super Admin</a>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-gray-500">Memuatkan...</div>}>
      <LoginForm />
    </Suspense>
  );
}
