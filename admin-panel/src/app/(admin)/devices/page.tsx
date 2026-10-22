'use client';

import { isRestrictedSchoolAdminUser } from '@/lib/auth';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, Smartphone, Ban, Trash2 } from 'lucide-react';
import { getAllDevices } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { formatDateTime, KATEGORI_LABELS } from '@/lib/utils';
import type { Device } from '@/types';

export default function DevicesPage() {
  const isSchoolAdmin = isRestrictedSchoolAdminUser();
  const [devices, setDevices] = useState<Device[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedInactive, setSelectedInactive] = useState<string[]>([]);
  const [updatingDeviceId, setUpdatingDeviceId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await getAllDevices();
      setDevices(data as Device[]);
      setSelectedInactive([]);
    } catch (error) {
      setDevices([]);
      setLoadError(error instanceof Error ? error.message : 'Gagal memuatkan senarai peranti.');
    } finally {
      setLoading(false);
    }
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
    if (isSchoolAdmin) return;
    if (!confirm('Nyahaktifkan peranti ini?')) return;
    setUpdatingDeviceId(id);
    try {
      const { error } = await supabase.from('devices').update({ status: 'tidak_aktif' }).eq('id', id);
      if (error) {
        alert(`Nyahaktifkan peranti gagal: ${error.message}`);
        return;
      }
      await load();
    } finally {
      setUpdatingDeviceId(null);
    }
  };

  const activate = async (id: string) => {
    if (isSchoolAdmin) return;
    setUpdatingDeviceId(id);
    try {
      const { error } = await supabase.from('devices').update({ status: 'aktif' }).eq('id', id);
      if (error) {
        alert(`Aktifkan peranti gagal: ${error.message}`);
        return;
      }
      await load();
    } finally {
      setUpdatingDeviceId(null);
    }
  };

  const resetUserDevices = async (userId: string, userName: string) => {
    if (isSchoolAdmin) return;
    if (!confirm(`Reset semua peranti aktif untuk ${userName}? Pengguna perlu mendaftarkan semula peranti selepas ini.`)) return;

    const { error } = await supabase
      .from('devices')
      .update({ status: 'tidak_aktif' })
      .eq('user_id', userId)
      .eq('status', 'aktif');

    if (error) {
      alert(`Reset peranti gagal: ${error.message}`);
      return;
    }

    await load();
  };

  const inactiveFiltered = filtered.filter((device) => device.status === 'tidak_aktif');
  const allInactiveSelected = inactiveFiltered.length > 0 && inactiveFiltered.every((device) => selectedInactive.includes(device.id));

  const deleteSelectedInactive = async () => {
    if (isSchoolAdmin) return;
    const ids = selectedInactive.filter((id) => inactiveFiltered.some((device) => device.id === id));
    if (!ids.length || !confirm(`Padam ${ids.length} peranti tidak aktif yang dipilih?`)) return;
    const { error } = await supabase.from('devices').delete().in('id', ids).eq('status', 'tidak_aktif');
    if (error) {
      alert(`Padam peranti gagal: ${error.message}`);
      return;
    }
    await load();
  };

  const aktifCount = devices.filter(d => d.status === 'aktif').length;

  return (
    <div>
      <Header title="Peranti" subtitle="Pengurusan peranti berdaftar" />
      <div className="p-4 lg:p-8 space-y-6">
        {isSchoolAdmin && <p className="text-sm text-gray-500">Akses lihat sahaja untuk pentadbir sekolah.</p>}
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
          {!isSchoolAdmin && <Button type="button" variant="outline" disabled={!selectedInactive.length} onClick={deleteSelectedInactive}>
            <Trash2 className="h-4 w-4 text-red-500" /> Padam Tidak Aktif ({selectedInactive.length})
          </Button>}
        </div>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Smartphone className="h-5 w-5" /> Senarai Peranti</CardTitle></CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>
            ) : loadError ? (
              <div className="py-8 text-center">
                <p className="text-sm text-red-600">Senarai peranti gagal dimuatkan: {loadError}</p>
                <Button type="button" variant="outline" className="mt-3" onClick={load}>Cuba Lagi</Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-gray-500">
                      {!isSchoolAdmin && <th className="pb-3 font-medium"><input type="checkbox" checked={allInactiveSelected} onChange={(event) => setSelectedInactive(event.target.checked ? inactiveFiltered.map((device) => device.id) : [])} aria-label="Pilih semua peranti tidak aktif" /></th>}
                      <th className="pb-3 font-medium">Pengguna</th>
                      <th className="pb-3 font-medium">Kategori</th>
                      <th className="pb-3 font-medium">Nama Peranti</th>
                      <th className="pb-3 font-medium">Jenis</th>
                      <th className="pb-3 font-medium">OS / Browser</th>
                      <th className="pb-3 font-medium">Terakhir Digunakan</th>
                      <th className="pb-3 font-medium">Status</th>
                      {!isSchoolAdmin && <th className="pb-3 font-medium">Tindakan</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.length === 0 ? (
                      <tr><td colSpan={isSchoolAdmin ? 7 : 9} className="py-8 text-center text-gray-400">Tiada peranti berdaftar</td></tr>
                    ) : filtered.map(d => (
                      <tr key={d.id} className="border-b last:border-0 hover:bg-gray-50">
                        {!isSchoolAdmin && <td className="py-3">{d.status === 'tidak_aktif' ? <input type="checkbox" checked={selectedInactive.includes(d.id)} onChange={(event) => setSelectedInactive((ids) => event.target.checked ? [...new Set([...ids, d.id])] : ids.filter((id) => id !== d.id))} aria-label={`Pilih peranti ${d.device_name || d.device_id}`} /> : null}</td>}
                        <td className="py-3 font-medium">{d.users?.nama || '-'}</td>
                        <td className="py-3"><Badge variant="info">{KATEGORI_LABELS[(d.users as { kategori?: string })?.kategori || ''] || '-'}</Badge></td>
                        <td className="py-3">{d.device_name || d.device_id?.slice(0, 12) + '...'}</td>
                        <td className="py-3">{d.device_type || '-'}</td>
                        <td className="py-3 text-xs">{d.os || '-'} / {d.browser || '-'}</td>
                        <td className="py-3 text-gray-500">{formatDateTime(d.last_used_at)}</td>
                        <td className="py-3"><Badge variant={d.status === 'aktif' ? 'success' : 'muted'}>{d.status === 'aktif' ? 'Aktif' : 'Tidak Aktif'}</Badge></td>
                        {!isSchoolAdmin && <td className="py-3">
                          {d.status === 'aktif' ? (
                            <div className="flex items-center gap-1">
                              <Button variant="ghost" size="sm" disabled={updatingDeviceId === d.id} onClick={() => deactivate(d.id)} title="Nyahaktifkan peranti ini">
                                <Ban className="h-4 w-4 text-red-500" />
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => resetUserDevices(d.user_id, d.users?.nama || 'pengguna ini')}
                                title="Reset semua peranti aktif pengguna"
                              >
                                Reset Peranti
                              </Button>
                            </div>
                          ) : (
                            <Button variant="ghost" size="sm" disabled={updatingDeviceId === d.id} onClick={() => activate(d.id)}>Aktifkan</Button>
                          )}
                        </td>}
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
