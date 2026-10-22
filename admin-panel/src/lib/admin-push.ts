import { ADMIN_API_BASE, getAdminContextHeaders, getAdminUser } from './auth';

export async function sendAdminPush(userIds: string[], title: string, message: string) {
  const user = getAdminUser();
  const response = await fetch(`${ADMIN_API_BASE}/api/admin/push-notification`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-satria-admin-session': user?.sessionToken || '',
      ...getAdminContextHeaders(),
    },
    body: JSON.stringify({ user_ids: userIds, title, message }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'Push notification gagal.');
  return body as { ok: boolean; sent: number };
}
