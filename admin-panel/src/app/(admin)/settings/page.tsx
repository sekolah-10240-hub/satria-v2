'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Settings, Save, CheckCircle, BellRing } from 'lucide-react';
import { getSettings, updateSettings } from '@/lib/api';
import type { Settings as SettingsType } from '@/types';

function calculateReminderTime(timeStr: string) {
  if (!timeStr) return '--:--';
  const [h, m] = timeStr.split(':').map(Number);
  if (isNaN(h)) return '--:--';
  const totalMins = (h * 60 + (m || 0) - 10 + 1440) % 1440;
  const remH = Math.floor(totalMins / 60);
  const remM = totalMins % 60;
  return `${String(remH).padStart(2, '0')}:${String(remM).padStart(2, '0')}`;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<SettingsType | null>(null);
  const [form, setForm] = useState({
    school_name: '', school_logo: '', primary_color: '#184D47',
    gps_required: true, selfie_required: true, biometric_required: true,
    guru_start_time: '07:00', akp_start_time: '08:00',
    max_devices_per_user: 2, late_threshold_minutes: 15,
    radius_sekolah: 100, radius_kelas: 20, radius_makmal: 20,
    radius_dewan: 50,     radius_pejabat: 30, gps_min_accuracy: 50,
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getSettings().then(data => {
      if (data) {
        setSettings(data as SettingsType);
        setForm({
          school_name: data.school_name || '',
          school_logo: data.school_logo || '',
          primary_color: data.primary_color || '#184D47',
          gps_required: data.gps_required ?? true,
          selfie_required: data.selfie_required ?? true,
          biometric_required: data.biometric_required ?? true,
          guru_start_time: data.guru_start_time?.slice(0, 5) || '07:00',
          akp_start_time: data.akp_start_time?.slice(0, 5) || '08:00',
          max_devices_per_user: data.max_devices_per_user ?? 2,
          late_threshold_minutes: data.late_threshold_minutes ?? 15,
          radius_sekolah: data.radius_sekolah ?? 100,
          radius_kelas: data.radius_kelas ?? 20,
          radius_makmal: data.radius_makmal ?? 20,
          radius_dewan: data.radius_dewan ?? 50,
          radius_pejabat: data.radius_pejabat ?? 30,
          gps_min_accuracy: data.gps_min_accuracy ?? 50,
        });
      }
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings?.id) return;
    setSaving(true);
    setSaved(false);
    await updateSettings(settings.id, form);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const Toggle = ({ label, field }: { label: string; field: 'gps_required' | 'selfie_required' | 'biometric_required' }) => (
    <div className="flex items-center justify-between rounded-lg border p-4">
      <span className="text-sm font-medium">{label}</span>
      <button
        type="button"
        onClick={() => setForm(f => ({ ...f, [field]: !f[field] }))}
        className={`relative h-6 w-11 rounded-full transition-colors ${form[field] ? 'bg-primary' : 'bg-gray-300'}`}
      >
        <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${form[field] ? 'translate-x-5' : ''}`} />
      </button>
    </div>
  );

  return (
    <div>
      <Header title="Tetapan Sistem" subtitle="Konfigurasi aplikasi SATRIA" />
      <div className="p-4 lg:p-8 space-y-6">
        <form onSubmit={handleSubmit} className="space-y-6">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Settings className="h-5 w-5" /> Maklumat Sekolah</CardTitle></CardHeader>
            <CardContent className="grid sm:grid-cols-2 gap-4">
              <div><label className="text-sm font-medium">Nama Sekolah</label><Input value={form.school_name} onChange={e => setForm({ ...form, school_name: e.target.value })} /></div>
              <div><label className="text-sm font-medium">URL Logo</label><Input value={form.school_logo} onChange={e => setForm({ ...form, school_logo: e.target.value })} placeholder="https://..." /></div>
              {form.school_logo && (
                <div className="sm:col-span-2 flex items-center gap-3 rounded-lg border bg-transparent p-3">
                  <img
                    src={form.school_logo}
                    alt="Pratonton logo"
                    className="h-14 w-14 rounded border bg-transparent object-contain"
                    onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                  />
                  <p className="text-xs text-gray-500">Pratonton logo — dipaparkan di log masuk, dashboard, admin panel, dan ikon skrin utama (Add to Home Screen). URL mesti pautan imej terus (.png/.jpg).</p>
                </div>
              )}
              <div>
                <label className="text-sm font-medium">Warna Utama</label>
                <div className="flex gap-2">
                  <Input type="color" value={form.primary_color} onChange={e => setForm({ ...form, primary_color: e.target.value })} className="w-16 h-10 p-1" />
                  <Input value={form.primary_color} onChange={e => setForm({ ...form, primary_color: e.target.value })} className="flex-1" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><BellRing className="h-5 w-5 text-amber-600" /> Waktu Mula & Peringatan Automatik Punch In</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="text-sm font-medium">Waktu Mula Guru</label>
                  <Input type="time" value={form.guru_start_time} onChange={e => setForm({ ...form, guru_start_time: e.target.value })} />
                  <p className="text-xs text-amber-800 font-medium mt-1">🔔 Peringatan automatik: <strong>{calculateReminderTime(form.guru_start_time)} pagi</strong> (10 minit sebelum)</p>
                </div>
                <div>
                  <label className="text-sm font-medium">Waktu Mula AKP</label>
                  <Input type="time" value={form.akp_start_time} onChange={e => setForm({ ...form, akp_start_time: e.target.value })} />
                  <p className="text-xs text-amber-800 font-medium mt-1">🔔 Peringatan automatik: <strong>{calculateReminderTime(form.akp_start_time)} pagi</strong> (10 minit sebelum)</p>
                </div>
                <div>
                  <label className="text-sm font-medium">Ambang Lewat (minit)</label>
                  <Input type="number" value={form.late_threshold_minutes} onChange={e => setForm({ ...form, late_threshold_minutes: Number(e.target.value) })} min={0} />
                  <p className="text-xs text-gray-500 mt-1">Tempoh kelonggaran sebelum status menjadi 'lewat'</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Keperluan Kehadiran</CardTitle></CardHeader>
            <CardContent className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Toggle label="GPS Diperlukan" field="gps_required" />
              <Toggle label="Selfie Diperlukan" field="selfie_required" />
              <Toggle label="Biometrik Diperlukan" field="biometric_required" />
              <div><label className="text-sm font-medium">Maks Peranti/Pengguna</label><Input type="number" value={form.max_devices_per_user} onChange={e => setForm({ ...form, max_devices_per_user: Number(e.target.value) })} min={1} /></div>
              <div><label className="text-sm font-medium">Ketepatan GPS Min (meter)</label><Input type="number" value={form.gps_min_accuracy} onChange={e => setForm({ ...form, gps_min_accuracy: Number(e.target.value) })} min={1} /></div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Radius Geofencing (meter)</CardTitle></CardHeader>
            <CardContent className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div><label className="text-sm font-medium">Sekolah</label><Input type="number" value={form.radius_sekolah} onChange={e => setForm({ ...form, radius_sekolah: Number(e.target.value) })} /></div>
              <div><label className="text-sm font-medium">Kelas</label><Input type="number" value={form.radius_kelas} onChange={e => setForm({ ...form, radius_kelas: Number(e.target.value) })} /></div>
              <div><label className="text-sm font-medium">Makmal</label><Input type="number" value={form.radius_makmal} onChange={e => setForm({ ...form, radius_makmal: Number(e.target.value) })} /></div>
              <div><label className="text-sm font-medium">Dewan</label><Input type="number" value={form.radius_dewan} onChange={e => setForm({ ...form, radius_dewan: Number(e.target.value) })} /></div>
              <div><label className="text-sm font-medium">Pejabat</label><Input type="number" value={form.radius_pejabat} onChange={e => setForm({ ...form, radius_pejabat: Number(e.target.value) })} /></div>
            </CardContent>
          </Card>

          <div className="flex items-center gap-3">
            <Button type="submit" disabled={saving || !settings}>
              <Save className="h-4 w-4" /> {saving ? 'Menyimpan...' : 'Simpan Tetapan'}
            </Button>
            {saved && (
              <span className="flex items-center gap-1 text-sm text-green-600"><CheckCircle className="h-4 w-4" /> Berjaya disimpan</span>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
