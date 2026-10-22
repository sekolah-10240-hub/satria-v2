'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Plus, Pencil, Trash2, Megaphone } from 'lucide-react';
import { getAnnouncements } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { formatDateTime } from '@/lib/utils';
import type { Announcement, User } from '@/types';
import { sendAdminPush } from '@/lib/admin-push';

export default function AnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [form, setForm] = useState<{
    tajuk: string; kandungan: string;
    jenis: Announcement['jenis']; sasaran: Announcement['sasaran']; user_id: string;
    status: Announcement['status']; expires_at: string;
  }>({
    tajuk: '', kandungan: '', jenis: 'pengumuman',
    sasaran: 'semua', user_id: '', status: 'aktif', expires_at: '',
  });

  const load = async () => {
    const data = await getAnnouncements();
    setAnnouncements(data as Announcement[]);
  };

  useEffect(() => {
    load();
    supabase.from('users').select('*').eq('status', 'aktif').neq('role', 'admin').order('nama')
      .then(({ data }) => setUsers((data || []) as User[]));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.sasaran === 'individu' && !form.user_id) {
      alert('Sila pilih pengguna.');
      return;
    }
    const payload = {
      tajuk: form.tajuk,
      kandungan: form.kandungan,
      jenis: form.jenis,
      sasaran: form.sasaran,
      status: form.status,
      target_user_id: form.sasaran === 'individu' ? form.user_id : null,
      expires_at: form.expires_at || null,
    };
    if (editing) {
      await supabase.from('announcements').update(payload).eq('id', editing.id);
    } else {
      const { error } = await supabase.from('announcements').insert(payload);
      if (!error) {
        const targets = form.sasaran === 'individu' ? [form.user_id] : users.filter((user) => form.sasaran === 'semua' || user.kategori === form.sasaran).map((user) => user.id);
        try { await sendAdminPush(targets, form.tajuk, form.kandungan); } catch (pushError) { console.warn('Push pengumuman tidak dihantar:', pushError); }
      }
    }
    setShowForm(false);
    setEditing(null);
    setForm({ tajuk: '', kandungan: '', jenis: 'pengumuman', sasaran: 'semua', user_id: '', status: 'aktif', expires_at: '' });
    load();
  };

  const handleEdit = (a: Announcement) => {
    setEditing(a);
    setForm({
      tajuk: a.tajuk, kandungan: a.kandungan, jenis: a.jenis,
      sasaran: a.sasaran, user_id: a.target_user_id || '', status: a.status,
      expires_at: a.expires_at?.slice(0, 10) || '',
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (confirm('Padam pengumuman ini?')) {
      await supabase.from('announcements').delete().eq('id', id);
      load();
    }
  };

  const SASARAN_LABELS: Record<string, string> = { semua: 'Semua', guru: 'Guru', akp: 'AKP', individu: 'Individu' };
  const JENIS_LABELS: Record<string, string> = { pengumuman: 'Pengumuman', makluman: 'Makluman', notis: 'Notis' };

  return (
    <div>
      <Header title="Pengumuman" subtitle="Pengurusan pengumuman dan makluman" />
      <div className="p-4 lg:p-8 space-y-6">
        <div className="flex justify-end">
          <Button size="sm" onClick={() => { setEditing(null); setShowForm(true); }}><Plus className="h-4 w-4" /> Tambah Pengumuman</Button>
        </div>

        {showForm && (
          <Card>
            <CardHeader><CardTitle>{editing ? 'Kemaskini Pengumuman' : 'Tambah Pengumuman'}</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div><label className="text-sm font-medium">Tajuk</label><Input value={form.tajuk} onChange={e => setForm({ ...form, tajuk: e.target.value })} required /></div>
                  <div>
                    <label className="text-sm font-medium">Sasaran</label>
                    <select value={form.sasaran} onChange={e => setForm({ ...form, sasaran: e.target.value as Announcement['sasaran'] })} className="flex h-10 w-full rounded-lg border px-3 text-sm">
                      <option value="semua">Semua</option>
                      <option value="guru">Guru</option>
                      <option value="akp">AKP</option>
                      <option value="individu">Seorang pengguna</option>
                    </select>
                  </div>
                  {form.sasaran === 'individu' && (
                    <div>
                      <label className="text-sm font-medium">Pilih pengguna</label>
                      <select value={form.user_id} onChange={e => setForm({ ...form, user_id: e.target.value })} className="flex h-10 w-full rounded-lg border px-3 text-sm" required>
                        <option value="">Pilih pengguna...</option>
                        {users.map(user => <option key={user.id} value={user.id}>{user.nama} ({user.kategori.toUpperCase()})</option>)}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="text-sm font-medium">Jenis</label>
                    <select value={form.jenis} onChange={e => setForm({ ...form, jenis: e.target.value as Announcement['jenis'] })} className="flex h-10 w-full rounded-lg border px-3 text-sm">
                      <option value="pengumuman">Pengumuman</option>
                      <option value="makluman">Makluman</option>
                      <option value="notis">Notis</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Status</label>
                    <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value as typeof form.status })} className="flex h-10 w-full rounded-lg border px-3 text-sm">
                      <option value="aktif">Aktif</option>
                      <option value="tidak_aktif">Tidak Aktif</option>
                    </select>
                  </div>
                  <div><label className="text-sm font-medium">Tarikh Tamat (pilihan)</label><Input type="date" value={form.expires_at} onChange={e => setForm({ ...form, expires_at: e.target.value })} /></div>
                </div>
                <div>
                  <label className="text-sm font-medium">Kandungan</label>
                  <textarea value={form.kandungan} onChange={e => setForm({ ...form, kandungan: e.target.value })} required rows={4}
                    className="flex w-full rounded-lg border px-3 py-2 text-sm mt-1" />
                </div>
                <div className="flex gap-2">
                  <Button type="submit">{editing ? 'Kemaskini' : 'Simpan'}</Button>
                  <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Batal</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        <div className="grid gap-4">
          {announcements.length === 0 ? (
            <Card><CardContent className="py-12 text-center text-gray-400">Tiada pengumuman</CardContent></Card>
          ) : announcements.map(a => (
            <Card key={a.id}>
              <CardContent className="pt-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap mb-2">
                      <Megaphone className="h-4 w-4 text-primary" />
                      <h3 className="font-semibold">{a.tajuk}</h3>
                      <Badge variant="info">{JENIS_LABELS[a.jenis]}</Badge>
                      <Badge variant="default">{SASARAN_LABELS[a.sasaran]}</Badge>
                      <Badge variant={a.status === 'aktif' ? 'success' : 'muted'}>{a.status === 'aktif' ? 'Aktif' : 'Tidak Aktif'}</Badge>
                    </div>
                    <p className="text-sm text-gray-600 whitespace-pre-wrap">{a.kandungan}</p>
                    <p className="text-xs text-gray-400 mt-3">
                      {formatDateTime(a.created_at)}
                      {a.expires_at && ` · Tamat: ${formatDateTime(a.expires_at)}`}
                    </p>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Button variant="ghost" size="sm" onClick={() => handleEdit(a)}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(a.id)}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
