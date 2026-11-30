import { ADMIN_API_BASE, getAdminContextHeaders, getAdminUser } from './auth';

export async function adminRequest<T>(path: string, payload?: unknown, method?: 'GET' | 'POST' | 'DELETE'): Promise<T> {
  const response = await fetch(`${ADMIN_API_BASE}${path}`, {
    method: method || (payload === undefined ? 'GET' : 'POST'),
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'x-satria-admin-session': getAdminUser()?.sessionToken || '',
      ...getAdminContextHeaders(),
    },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Permintaan gagal. Sila cuba lagi.');
  return result as T;
}

export async function adminRequestBlob(path: string): Promise<Blob> {
  const response = await fetch(`${ADMIN_API_BASE}${path}`, {
    cache: 'no-store',
    headers: {
      'x-satria-admin-session': getAdminUser()?.sessionToken || '',
      ...getAdminContextHeaders(),
    },
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || 'Gambar sokongan gagal dimuatkan.');
  }
  return response.blob();
}

export interface AccountRequest {
  id: string; nama: string; no_kp: string; jawatan: string; telefon: string; emel: string;
  status: 'pending' | 'approved' | 'rejected'; created_at: string;
  reviewed_at: string | null; reviewed_by: string | null; review_note: string | null;
}
