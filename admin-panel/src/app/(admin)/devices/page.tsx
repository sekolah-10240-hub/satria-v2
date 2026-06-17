'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, Smartphone, Ban } from 'lucide-react';
import { getAllDevices } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { formatDateTime, KATEGORI_LABELS } from '@/lib/utils';
import type { Device } from '@/types';

export default function DevicesPage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const data = await getAllDevices();
    setDevices(data as Device[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const filtered = devices.filter(d => {
    const matchSearch = !search ||
      d.users?.nama?.toLowerCase().includes(search.toLowerCase()) ||
      d.device_name?.toLowerCase().includes(search.toLowerCase()) ||
      d.device_id?.includes(search);
    const matchStatus = !statusFilter || d.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const deactivate = async (id: string) => {
    if (confirm('Nyahaktifkan peranti ini?')) {
      await supabase.from('devices').update({ status: 'tidak_aktif' }).eq('id', id);
      load();
    }
  };

  const activate = async (id: string) => {
    await supabase.from('devices').update({ status: 'aktif' }).eq('id', id);
    load();
  };

  const aktifCount = devices.filter(d => d.status === 'aktif').length;

  return (
    <div>
      <Header title="Peranti" subtitle="Pengurusan peranti berdaftar" />
      <div className="p-4 lg:p-8 space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          <Card><CardContent className="pt-6"><p className="text-sm text-gray-500">Jumlah Peranti</p><p className="text-2xl font-bold text-primary">{devices.length}</p></CardContent></Card>
          <Card><CardContent className="pt-6"><p className="text-sm text-gray-500">Aktif</p><p className="text-2xl font-bold text-green-600">{aktifCount}</p></CardContent></Card>
          <Card><CardContent className="pt-6"><p className="text-sm text-gray-500">Tidak Aktif</p><p className="text-2xl font-bold text-gray-500">{devices.length - aktifCount}</p></CardContent></Card>
        </div>

        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input placeholder="Cari nama, peranti..." value={search} onChange={e => setSearch(e.target.value)} className="pl-10" />
          </div>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="h-10 rounded-lg border px-3 text-sm">
            <option value="">Semua Status</option>
            <option value="aktif">Aktif</option>
            <option value="tidak_aktif">Tidak Aktif</option>
          </select>
        </div>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Smartphone className="h-5 w-5" /> Senarai Peranti</CardTitle></CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-gray-500">
                      <th className="pb-3 font-medium">Pengguna</th>
                      <th className="pb-3 font-medium">Kategori</th>
                      <th className="pb-3 font-medium">Nama Peranti</th>
                      <th className="pb-3 font-medium">Jenis</th>
                      <th className="pb-3 font-medium">OS / Browser</th>
                      <th className="pb-3 font-medium">Terakhir Digunakan</th>
                      <th className="pb-3 font-medium">Status</th>
                      <th className="pb-3 font-medium">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.length === 0 ? (
                      <tr><td colSpan={8} className="py-8 text-center text-gray-400">Tiada peranti berdaftar</td></tr>
                    ) : filtered.map(d => (
                      <tr key={d.id} className="border-b last:border-0 hover:bg-gray-50">
                        <td className="py-3 font-medium">{d.users?.nama || '-'}</td>
                        <td className="py-3"><Badge variant="info">{KATEGORI_LABELS[(d.users as { kategori?: string })?.kategori || ''] || '-'}</Badge></td>
                        <td className="py-3">{d.device_name || d.device_id?.slice(0, 12) + '...'}</td>
                        <td className="py-3">{d.device_type || '-'}</td>
                        <td className="py-3 text-xs">{d.os || '-'} / {d.browser || '-'}</td>
                        <td className="py-3 text-gray-500">{formatDateTime(d.last_used_at)}</td>
                        <td className="py-3"><Badge variant={d.status === 'aktif' ? 'success' : 'muted'}>{d.status === 'aktif' ? 'Aktif' : 'Tidak Aktif'}</Badge></td>
                        <td className="py-3">
                          {d.status === 'aktif' ? (
                            <Button variant="ghost" size="sm" onClick={() => deactivate(d.id)} title="Nyahaktifkan">
                              <Ban className="h-4 w-4 text-red-500" />
                            </Button>
                          ) : (
                            <Button variant="ghost" size="sm" onClick={() => activate(d.id)}>Aktifkan</Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
