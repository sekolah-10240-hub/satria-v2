'use client';

import { isRestrictedSchoolAdminUser } from '@/lib/auth';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Plus, Trash2, Pencil } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { LOCATION_LABELS } from '@/lib/utils';

const LocationMap = dynamic(() => import('@/components/locations/location-map'), { ssr: false });

interface Location {
  id: string;
  nama_lokasi: string;
  latitude: number;
  longitude: number;
  radius_meter: number;
  jenis_lokasi: string;
  status: string;
}

export default function LocationsPage() {
  const isSchoolAdmin = isRestrictedSchoolAdminUser();
  const [locations, setLocations] = useState<Location[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Location | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ nama_lokasi: '', latitude: 3.139, longitude: 101.6869, radius_meter: 100, jenis_lokasi: 'sekolah', status: 'aktif' });

  const mapLocations = useMemo(() => locations.filter(l => l.status === 'aktif' && l.id !== editing?.id), [locations, editing?.id]);

  const load = async () => {
    const { data, error: loadError } = await supabase.from('locations').select('*').order('nama_lokasi');
    if (loadError) {
      setError(`Gagal memuatkan lokasi: ${loadError.message}`);
      return;
    }
    setError('');
    setLocations(data || []);
  };

  useEffect(() => { load(); }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSchoolAdmin) return;
    setSaving(true);
    setError('');
    try {
      const { error: saveError } = editing
        ? await supabase.from('locations').update(form).eq('id', editing.id)
        : await supabase.from('locations').insert(form);
      if (saveError) {
        setError(`Gagal menyimpan lokasi: ${saveError.message}`);
        return;
      }
      setShowForm(false);
      setEditing(null);
      setForm({ nama_lokasi: '', latitude: 3.139, longitude: 101.6869, radius_meter: 100, jenis_lokasi: 'sekolah', status: 'aktif' });
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleMapClick = (lat: number, lng: number) => {
    if (isSchoolAdmin) return;
    setForm(f => ({ ...f, latitude: lat, longitude: lng }));
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (isSchoolAdmin) return;
    if (!confirm('Padam lokasi?')) return;
    const { error: deleteError } = await supabase.from('locations').delete().eq('id', id);
    if (deleteError) {
      setError(`Gagal memadam lokasi: ${deleteError.message}`);
      return;
    }
    await load();
  };

  return (
    <div>
      <Header title="GPS & Geofencing" subtitle="Urus lokasi dan radius geofencing" />
      <div className="p-4 lg:p-8 space-y-6">
        {isSchoolAdmin && <p className="text-sm text-gray-500">Akses lihat sahaja untuk pentadbir sekolah.</p>}
        {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}
        <div className="flex justify-between items-center">
          {!isSchoolAdmin && <p className="text-sm text-gray-500">Cari sekolah di bar carian, klik peta, atau seret pin merah untuk menetapkan lokasi</p>}
          {!isSchoolAdmin && <Button size="sm" onClick={() => { setEditing(null); setForm({ nama_lokasi: '', latitude: 3.139, longitude: 101.6869, radius_meter: 100, jenis_lokasi: 'sekolah', status: 'aktif' }); setShowForm(true); }}><Plus className="h-4 w-4" /> Tambah Lokasi</Button>}
        </div>

        <Card>
          <CardContent className="p-0 overflow-hidden rounded-xl">
            <LocationMap
              locations={mapLocations}
              pin={!isSchoolAdmin && showForm ? form : null}
              onMapClick={handleMapClick}
              height="400px"
            />
          </CardContent>
        </Card>

        {!isSchoolAdmin && showForm && (
          <Card>
            <CardHeader><CardTitle>{editing ? 'Kemaskini' : 'Tambah'} Lokasi</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div><label className="text-sm font-medium">Nama Lokasi</label><Input value={form.nama_lokasi} onChange={e => setForm({ ...form, nama_lokasi: e.target.value })} required /></div>
                <div><label className="text-sm font-medium">Latitude</label><Input type="number" step="any" value={form.latitude} onChange={e => setForm({ ...form, latitude: parseFloat(e.target.value) })} required /></div>
                <div><label className="text-sm font-medium">Longitude</label><Input type="number" step="any" value={form.longitude} onChange={e => setForm({ ...form, longitude: parseFloat(e.target.value) })} required /></div>
                <div><label className="text-sm font-medium">Radius: {form.radius_meter}m</label>
                  <input type="range" min="10" max="500" value={form.radius_meter} onChange={e => setForm({ ...form, radius_meter: parseInt(e.target.value) })} className="w-full accent-primary" />
                </div>
                <div><label className="text-sm font-medium">Jenis</label>
                  <select value={form.jenis_lokasi} onChange={e => setForm({ ...form, jenis_lokasi: e.target.value })} className="flex h-10 w-full rounded-lg border px-3 text-sm">
                    {Object.entries(LOCATION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                <div><label className="text-sm font-medium">Status</label>
                  <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} className="flex h-10 w-full rounded-lg border px-3 text-sm">
                    <option value="aktif">Aktif</option>
                    <option value="tidak_aktif">Tidak Aktif</option>
                  </select>
                </div>
                <div className="flex gap-2 items-end">
                  <Button type="submit" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan'}</Button>
                  <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Batal</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardContent className="pt-6">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-left text-gray-500">
                <th className="pb-3">Nama</th><th className="pb-3">Jenis</th><th className="pb-3">Koordinat</th><th className="pb-3">Radius</th><th className="pb-3">Status</th>{!isSchoolAdmin && <th className="pb-3">Tindakan</th>}
              </tr></thead>
              <tbody>
                {locations.map(l => (
                  <tr key={l.id} className="border-b hover:bg-gray-50">
                    <td className="py-3 font-medium">{l.nama_lokasi}</td>
                    <td className="py-3">{LOCATION_LABELS[l.jenis_lokasi]}</td>
                    <td className="py-3 text-gray-500">{l.latitude.toFixed(4)}, {l.longitude.toFixed(4)}</td>
                    <td className="py-3">{l.radius_meter}m</td>
                    <td className="py-3"><Badge variant={l.status === 'aktif' ? 'success' : 'muted'}>{l.status}</Badge></td>
                    {!isSchoolAdmin && <td className="py-3 flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => { setEditing(l); setForm(l); setShowForm(true); }}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="sm" onClick={() => handleDelete(l.id)}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                    </td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
