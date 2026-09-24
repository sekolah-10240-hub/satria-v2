const SESSION_KEY = 'satria_admin_user';
export const ADMIN_API_BASE = (process.env.NEXT_PUBLIC_SATRIA_API_URL || 'https://satria-v2-one.vercel.app').replace(/\/$/, '');

export interface AdminUser {
  id: string;
  nama: string;
  no_kp: string;
  jawatan: string | null;
  role: string;
  school_admin_access: boolean;
  sessionToken?: string;
}

export function getAdminUser(): AdminUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setAdminUser(user: AdminUser) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(user));
}

export function clearAdminSession() {
  localStorage.removeItem(SESSION_KEY);
}

export async function loginWithIC(noKp: string): Promise<AdminUser> {
  const clean = noKp.replace(/\D/g, '');
  if (clean.length !== 12) {
    throw new Error('Nombor kad pengenalan mesti 12 digit.');
  }

  const response = await fetch(`${ADMIN_API_BASE}/api/admin/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ no_kp: clean }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.user || !result.token) throw new Error(result.error || 'Log masuk admin gagal.');
  const user: AdminUser = { ...result.user, sessionToken: result.token };
  setAdminUser(user);
  return user;
}

export function logoutAdmin() {
  clearAdminSession();
}

export function isSchoolAdminUser(user = getAdminUser()): boolean {
  return user?.role !== 'admin' && user?.school_admin_access === true;
}

export const SCHOOL_ADMIN_ROUTES = [
  '/users', '/account-requests', '/attendance', '/work-hours',
  '/locations', '/teacher-locations', '/leave', '/devices',
];
