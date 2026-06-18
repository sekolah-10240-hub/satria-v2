import { supabase } from './supabase';

const SESSION_KEY = 'satria_admin_user';

export interface AdminUser {
  id: string;
  nama: string;
  no_kp: string;
  jawatan: string | null;
  role: string;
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

  const { data, error } = await supabase
    .from('users')
    .select('id, nama, no_kp, jawatan, role, status')
    .eq('no_kp', clean)
    .eq('role', 'admin')
    .eq('status', 'aktif')
    .single();

  if (error || !data) {
    throw new Error('Akaun pentadbir tidak dijumpai atau tidak aktif.');
  }

  const user: AdminUser = {
    id: data.id,
    nama: data.nama,
    no_kp: data.no_kp,
    jawatan: data.jawatan,
    role: data.role,
  };
  setAdminUser(user);
  return user;
}

export function logoutAdmin() {
  clearAdminSession();
}
