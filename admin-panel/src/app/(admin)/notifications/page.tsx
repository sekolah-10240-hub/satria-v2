'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatDateTime } from '@/lib/utils';
import type { Notification } from '@/types';

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [loading, setLoading] = useState(true);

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

  useEffect(() => { load(); }, []);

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
