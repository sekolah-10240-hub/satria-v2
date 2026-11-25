import { ADMIN_API_BASE, getAdminContextHeaders, getAdminUser } from './auth';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const user = getAdminUser();
  const response = await fetch(`${ADMIN_API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-satria-admin-session': user?.sessionToken || '',
      ...getAdminContextHeaders(),
      ...(options.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'Permintaan gagal.');
  return body as T;
}

export const getAdminLeaveRecords = () => request<{ data: unknown[] }>('/api/admin/leave');
export const saveAdminLeave = (payload: Record<string, unknown>) => request<{ data: unknown }>('/api/admin/leave', { method: 'POST', body: JSON.stringify(payload) });
export const updateAdminLeave = (id: string, payload: Record<string, unknown>) => request<{ data: unknown }>('/api/admin/leave', { method: 'PATCH', body: JSON.stringify({ id, ...payload }) });
export const deleteAdminLeave = (id: string, leaveGroupId?: string | null) => request<{ ok: boolean }>('/api/admin/leave', { method: 'DELETE', body: JSON.stringify({ id, ...(leaveGroupId ? { leave_group_id: leaveGroupId } : {}) }) });
