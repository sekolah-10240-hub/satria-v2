'use client';

import { useEffect, useMemo, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Bell, CheckCheck, Send, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { getAllUsers } from '@/lib/api';
import { formatDateTime } from '@/lib/utils';
import { sendAdminPush } from '@/lib/admin-push';
import type { Notification, User } from '@/types';

type RecipientMode = 'individu' | 'semua' | 'guru' | 'akp';

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [form, setForm] = useState({
    title: '',
    message: '',
    type: 'info',
    mode: 'individu' as RecipientMode,
    userIds: [] as string[],
  });

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    setNotifications((data || []) as Notification[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
    getAllUsers().then((data) => setUsers(data.filter((user) => user.status === 'aktif')));
  }, []);

  const recipients = useMemo(() => {
    if (form.mode === 'individu') return users.filter((user) => form.userIds.includes(user.id));
    if (form.mode === 'guru' || form.mode === 'akp') return users.filter((user) => user.kategori === form.mode);
    return users;
  }, [form.mode, form.userIds, users]);

  const sendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipients.length) {
      alert(form.mode === 'individu' ? 'Sila pilih pengguna.' : 'Tiada pengguna aktif untuk sasaran ini.');
      return;
    }

    setSending(true);
    const { error } = await supabase.from('notifications').insert(
      recipients.map((user) => ({
        user_id: user.id,
        title: form.title.trim(),
        message: form.message.trim(),
        type: form.type,
      }))
    );
    setSending(false);

    if (error) {
      alert(`Penghantaran gagal: ${error.message}`);
      return;
    }

    try {
      await sendAdminPush(recipients.map((user) => user.id), form.title.trim(), form.message.trim());
    } catch (pushError) {
      console.warn('Push notification tidak dihantar:', pushError);
    }

    alert(`Notifikasi berjaya dihantar kepada ${recipients.length} pengguna.`);
    setForm({ title: '', message: '', type: 'info', mode: 'individu', userIds: [] });
    load();
  };

  const filtered = notifications.filter(n => {
    if (filter === 'unread') return !n.read;
    if (filter === 'read') return n.read;
    return true;
  });

  const markRead = async (id: string) => {
    await supabase.from('notifications').update({ read: true }).eq('id', id);
    load();
  };

  const markAllRead = async () => {
    await supabase.from('notifications').update({ read: true }).eq('read', false);
    load();
  };

  const deleteNotif = async (id: string) => {
    if (confirm('Padam notifikasi ini?')) {
      await supabase.from('notifications').delete().eq('id', id);
      load();
    }
  };

  const unreadCount = notifications.filter(n => !n.read).length;

  const typeVariant = (type: string) => {
    if (type === 'success') return 'success';
    if (type === 'warning') return 'warning';
    if (type === 'error') return 'danger';
    return 'info';
  };

  return (
    <div>
      <Header title="Notifikasi" subtitle="Pusat notifikasi sistem" />
      <div className="p-4 lg:p-8 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Send className="h-5 w-5" /> Hantar Notifikasi</CardTitle>
            <p className="text-sm text-gray-500">Hantar notifikasi kepada seorang pengguna atau kumpulan pengguna aktif.</p>
          </CardHeader>
          <CardContent>
            <form onSubmit={sendNotification} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="notification-title" className="text-sm font-medium">Tajuk</label>
                  <Input id="notification-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Contoh: Peringatan mesyuarat" required maxLength={255} />
                </div>
                <div>
                  <label htmlFor="notification-type" className="text-sm font-medium">Jenis</label>
                  <select id="notification-type" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="mt-1 flex h-10 w-full rounded-lg border px-3 text-sm">
                    <option value="info">Maklumat</option>
                    <option value="success">Berjaya</option>
                    <option value="warning">Peringatan</option>
                    <option value="error">Penting</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="notification-recipient" className="text-sm font-medium">Penerima</label>
                  <select id="notification-recipient" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value as RecipientMode, userIds: [] })} className="mt-1 flex h-10 w-full rounded-lg border px-3 text-sm">
                    <option value="individu">Seorang pengguna</option>
                    <option value="semua">Semua pengguna aktif</option>
                    <option value="guru">Semua guru</option>
                    <option value="akp">Semua AKP</option>
                  </select>
                </div>
                {form.mode === 'individu' && (
                  <div>
                    <p className="text-sm font-medium">Pilih pengguna</p>
                    <div className="mt-1 max-h-48 overflow-y-auto rounded-lg border p-3 space-y-2">
                      {users.map((user) => (
                        <label key={user.id} className="flex cursor-pointer items-center gap-3 text-sm">
                          <input
                            type="checkbox"
                            checked={form.userIds.includes(user.id)}
                            onChange={(e) => setForm({
                              ...form,
                              userIds: e.target.checked
                                ? [...form.userIds, user.id]
                                : form.userIds.filter((id) => id !== user.id),
                            })}
                            className="h-4 w-4 rounded border-gray-300"
                          />
                          <span>{user.nama} ({user.kategori.toUpperCase()})</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div>
                <label htmlFor="notification-message" className="text-sm font-medium">Mesej</label>
                <textarea id="notification-message" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Tulis mesej notifikasi..." required rows={4} maxLength={2000} className="mt-1 flex w-full rounded-lg border px-3 py-2 text-sm" />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={sending || !users.length}><Send className="h-4 w-4" /> {sending ? 'Menghantar...' : 'Hantar Sekarang'}</Button>
                <span className="text-sm text-gray-500">{recipients.length} penerima dipilih</span>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div className="flex gap-2">
            <Button variant={filter === 'all' ? 'default' : 'outline'} size="sm" onClick={() => setFilter('all')}>
              Semua ({notifications.length})
            </Button>
            <Button variant={filter === 'unread' ? 'default' : 'outline'} size="sm" onClick={() => setFilter('unread')}>
              Belum Dibaca ({unreadCount})
            </Button>
            <Button variant={filter === 'read' ? 'default' : 'outline'} size="sm" onClick={() => setFilter('read')}>
              Dibaca
            </Button>
          </div>
          {unreadCount > 0 && (
            <Button variant="outline" size="sm" onClick={markAllRead}><CheckCheck className="h-4 w-4" /> Tandai Semua Dibaca</Button>
          )}
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5" /> Senarai Notifikasi
              {unreadCount > 0 && <Badge variant="danger">{unreadCount} baharu</Badge>}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>
            ) : filtered.length === 0 ? (
              <p className="text-center text-gray-400 py-12">Tiada notifikasi</p>
            ) : (
              <div className="space-y-3">
                {filtered.map(n => (
                  <div key={n.id} className={`flex items-start gap-4 rounded-lg border p-4 transition-colors ${!n.read ? 'bg-primary-50 border-primary/20' : 'hover:bg-gray-50'}`}>
                    <div className={`mt-1 h-2.5 w-2.5 rounded-full shrink-0 ${!n.read ? 'bg-primary' : 'bg-gray-300'}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-sm">{n.title}</p>
                        <Badge variant={typeVariant(n.type)}>{n.type}</Badge>
                        {!n.read && <Badge variant="info">Baharu</Badge>}
                      </div>
                      <p className="text-sm text-gray-600 mt-1">{n.message}</p>
                      <p className="text-xs text-gray-400 mt-2">{formatDateTime(n.created_at)}</p>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      {!n.read && <Button variant="ghost" size="sm" onClick={() => markRead(n.id)} title="Tandai dibaca"><CheckCheck className="h-4 w-4" /></Button>}
                      <Button variant="ghost" size="sm" onClick={() => deleteNotif(n.id)}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
