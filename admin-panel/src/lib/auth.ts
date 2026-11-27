const SESSION_KEY = 'satria_admin_user';
const SCHOOL_CONTEXT_KEY = 'satria_admin_school_context';
const configuredApiBase = (process.env.NEXT_PUBLIC_SATRIA_API_URL || '').replace(/\/$/, '');
export const ADMIN_API_BASE = process.env.NODE_ENV === 'development'
  ? configuredApiBase.replace(/^http:\/\/localhost(?=:|$)/, 'http://127.0.0.1')
  : configuredApiBase;

export interface AdminUser {
  id: string;
  nama: string;
  no_kp: string;
  jawatan: string | null;
  role: string;
  school_id?: string | null;
  school_admin_access?: boolean;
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

export type AdminSchoolContext = { id: string; name: string };

export function getAdminSchoolContext(): AdminSchoolContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = JSON.parse(localStorage.getItem(SCHOOL_CONTEXT_KEY) || 'null');
    return typeof value?.id === 'string' && typeof value?.name === 'string' ? value : null;
  } catch {
    return null;
  }
}

export function setAdminSchoolContext(school: AdminSchoolContext) {
  localStorage.setItem(SCHOOL_CONTEXT_KEY, JSON.stringify(school));
}

export function clearAdminSchoolContext() {
  localStorage.removeItem(SCHOOL_CONTEXT_KEY);
}

export function getAdminContextHeaders(): Record<string, string> {
  const user = getAdminUser();
  const school = user?.role === 'super_admin' ? getAdminSchoolContext() : null;
  return school ? { 'x-satria-school-context': school.id } : {};
}

export function clearAdminSession() {
  localStorage.removeItem(SESSION_KEY);
  clearAdminSchoolContext();
}

export async function loginWithIC(noKp: string, expected: 'system_admin' | 'super_admin' | 'auto' = 'auto'): Promise<AdminUser> {
  const clean = noKp.replace(/\D/g, '');
  if (clean.length !== 12) {
    throw new Error('Nombor kad pengenalan mesti 12 digit.');
  }

  let response: Response;
  try {
    response = await fetch(`${ADMIN_API_BASE}/api/admin/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ no_kp: clean, portal: expected }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new Error('Sambungan ke API tamat masa. Sila semak server dan cuba lagi.');
    }
    throw error;
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.user || !result.token) throw new Error(result.error || 'Log masuk admin gagal.');
  const allowed = expected === 'super_admin'
    ? result.user.role === 'super_admin'
    : expected === 'system_admin'
      ? ['admin', 'admin_school', 'system_admin'].includes(result.user.role) || result.user.school_admin_access === true
      : ['admin', 'admin_school', 'system_admin', 'super_admin'].includes(result.user.role) || result.user.school_admin_access === true;
  if (!allowed) throw new Error(expected === 'super_admin'
    ? 'Akaun ini bukan Super Admin. Gunakan pautan Admin Sistem.'
    : 'Akaun ini bukan Admin Sistem Sekolah. Gunakan pautan Super Admin.');
  const user: AdminUser = { ...result.user, sessionToken: result.token };
  setAdminUser(user);
  return user;
}

export function logoutAdmin() {
  clearAdminSession();
}

export function isRestrictedSchoolAdminUser(user = getAdminUser()): boolean {
  return user?.role === 'admin_school';
}

export function isSystemAdminUser(user: Pick<AdminUser, 'role' | 'school_admin_access'> | null | undefined): boolean {
  return Boolean(user && (
    user.role === 'system_admin' ||
    user.role === 'school_admin' ||
    (user.school_admin_access === true && !['admin_school', 'super_admin'].includes(user.role))
  ));
}

export const RESTRICTED_SCHOOL_ADMIN_ROUTES = [
  '/users', '/account-requests', '/attendance', '/work-hours',
  '/teacher-locations', '/leave',
];
