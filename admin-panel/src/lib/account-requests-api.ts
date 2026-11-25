import { ADMIN_API_BASE, getAdminContextHeaders, getAdminUser } from './auth';

export async function adminRequest<T>(
  path: string,
  payload?: unknown,
  method?: 'GET' | 'POST' | 'DELETE',
  extraHeaders: Record<string, string> = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${ADMIN_API_BASE}${path}`, {
      method: method || (payload === undefined ? 'GET' : 'POST'),
      cache: 'no-store',
      signal: AbortSignal.timeout(20000),
      headers: {
        'Content-Type': 'application/json',
        'x-satria-admin-session': getAdminUser()?.sessionToken || '',
        ...getAdminContextHeaders(),
        ...extraHeaders,
      },
      ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new Error('Permintaan admin tamat masa. Sila muat semula dan cuba lagi.');
    }
    throw error;
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Permintaan gagal. Sila cuba lagi.');
  return result as T;
}

export interface AccountRequest {
  id: string; nama: string; no_kp: string; jawatan: string; telefon: string; emel: string;
  status: 'pending' | 'approved' | 'rejected'; created_at: string;
  reviewed_at: string | null; reviewed_by: string | null; review_note: string | null;
}
