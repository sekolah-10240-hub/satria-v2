'use client';

import { isRestrictedSchoolAdminUser } from '@/lib/auth';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Save, BellRing, Clock } from 'lucide-react';
import { getSettings, updateSettings } from '@/lib/api';
import { KATEGORI_LABELS } from '@/lib/utils';
import type { Settings } from '@/types';

const HARI_OPTIONS = ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu', 'Ahad'];

type Tab = 'guru' | 'akp';

function calculateReminderTime(timeStr: string) {
  if (!timeStr) return '--:--';
  const [h, m] = timeStr.split(':').map(Number);
  if (isNaN(h)) return '--:--';
  const totalMins = (h * 60 + (m || 0) - 10 + 1440) % 1440;
  const remH = Math.floor(totalMins / 60);
  const remM = totalMins % 60;
  return `${String(remH).padStart(2, '0')}:${String(remM).padStart(2, '0')}`;
}

export default function WorkHoursPage() {
  const isSchoolAdmin = isRestrictedSchoolAdminUser();
  const [tab, setTab] = useState<Tab>('guru');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [defaultGuru, setDefaultGuru] = useState({
    guru_masa_masuk: '',
    guru_masa_keluar: '',
    guru_masa_keluar_jumaat: '',
    guru_hari_bekerja: [] as string[],
    guru_start_time: '',
  });
  const [defaultAkp, setDefaultAkp] = useState({
    akp_masa_masuk: '',
    akp_masa_keluar: '',
    akp_masa_keluar_jumaat: '',
    akp_hari_bekerja: [] as string[],
    akp_start_time: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saved, setSaved] = useState(false);

  const applySettings = (s: Settings) => {
    setSettings(s);
    setDefaultGuru({
      guru_masa_masuk: s.guru_masa_masuk?.slice(0, 5) || '07:30',
      guru_masa_keluar: s.guru_masa_keluar?.slice(0, 5) || '13:45',
      guru_masa_keluar_jumaat: s.guru_masa_keluar_jumaat?.slice(0, 5) || '',
      guru_hari_bekerja: s.guru_hari_bekerja || ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat'],
      guru_start_time: s.guru_start_time?.slice(0, 5) || '07:00',
    });
    setDefaultAkp({
      akp_masa_masuk: s.akp_masa_masuk?.slice(0, 5) || '08:00',
      akp_masa_keluar: s.akp_masa_keluar?.slice(0, 5) || '17:00',
      akp_masa_keluar_jumaat: s.akp_masa_keluar_jumaat?.slice(0, 5) || '',
      akp_hari_bekerja: s.akp_hari_bekerja || ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat'],
      akp_start_time: s.akp_start_time?.slice(0, 5) || '08:00',
    });
  };

  const load = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const settingsData = await getSettings();
      if (!settingsData) {
        throw new Error('Tetapan sekolah tidak ditemui. Pilih sekolah yang betul dan cuba muat semula.');
      }
      applySettings(settingsData as Settings);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Tetapan waktu bekerja gagal dimuatkan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleHari = (hari: string, target: 'guru' | 'akp') => {
    if (target === 'guru') {
      setDefaultGuru((f) => ({
        ...f,
        guru_hari_bekerja: f.guru_hari_bekerja.includes(hari)
          ? f.guru_hari_bekerja.filter((h) => h !== hari)
          : [...f.guru_hari_bekerja, hari],
      }));
    } else {
      setDefaultAkp((f) => ({
        ...f,
        akp_hari_bekerja: f.akp_hari_bekerja.includes(hari)
          ? f.akp_hari_bekerja.filter((h) => h !== hari)
          : [...f.akp_hari_bekerja, hari],
      }));
    }
  };

  const saveSettings = async () => {
    if (isSchoolAdmin) return;
    if (!settings?.id) return;
    setSaving(true);
    setSaveError('');
    setSaved(false);
    const updates = tab === 'guru'
      ? {
          guru_masa_masuk: defaultGuru.guru_masa_masuk,
          guru_masa_keluar: defaultGuru.guru_masa_keluar,
          guru_masa_keluar_jumaat: defaultGuru.guru_masa_keluar_jumaat || null,
          guru_hari_bekerja: defaultGuru.guru_hari_bekerja,
          guru_start_time: defaultGuru.guru_start_time,
        }
      : {
          akp_masa_masuk: defaultAkp.akp_masa_masuk,
          akp_masa_keluar: defaultAkp.akp_masa_keluar,
          akp_masa_keluar_jumaat: defaultAkp.akp_masa_keluar_jumaat || null,
          akp_hari_bekerja: defaultAkp.akp_hari_bekerja,
          akp_start_time: defaultAkp.akp_start_time,
        };
    try {
      const updatedSettings = await updateSettings(settings.id, updates);
      applySettings(updatedSettings as Settings);
      setSaved(true);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Tetapan waktu bekerja gagal disimpan.');
    } finally {
      setSaving(false);
    }
  };

  const currentDefault = tab === 'guru' ? defaultGuru : defaultAkp;
  const masaMasukKey = tab === 'guru' ? 'guru_masa_masuk' : 'akp_masa_masuk';
  const masaKeluarKey = tab === 'guru' ? 'guru_masa_keluar' : 'akp_masa_keluar';
  const masaKeluarJumaatKey = tab === 'guru' ? 'guru_masa_keluar_jumaat' : 'akp_masa_keluar_jumaat';
  const hariBekerjaKey = tab === 'guru' ? 'guru_hari_bekerja' : 'akp_hari_bekerja';
  const startTimeKey = tab === 'guru' ? 'guru_start_time' : 'akp_start_time';

  const handleMasaMasukChange = (value: string) => {
    if (tab === 'guru') {
      setDefaultGuru({ ...defaultGuru, guru_masa_masuk: value });
    } else {
      setDefaultAkp({ ...defaultAkp, akp_masa_masuk: value });
    }
  };

  const handleMasaKeluarChange = (value: string) => {
    if (tab === 'guru') {
      setDefaultGuru({ ...defaultGuru, guru_masa_keluar: value });
    } else {
      setDefaultAkp({ ...defaultAkp, akp_masa_keluar: value });
    }
  };

  const handleMasaKeluarJumaatChange = (value: string) => {
    if (tab === 'guru') {
      setDefaultGuru({ ...defaultGuru, guru_masa_keluar_jumaat: value });
    } else {
      setDefaultAkp({ ...defaultAkp, akp_masa_keluar_jumaat: value });
    }
  };

  const handleStartTimeChange = (value: string) => {
    if (tab === 'guru') {
      setDefaultGuru({ ...defaultGuru, guru_start_time: value });
    } else {
      setDefaultAkp({ ...defaultAkp, akp_start_time: value });
    }
  };

  return (
    <div>
      <Header title="Waktu Bekerja" subtitle="Tetapan waktu bekerja lalai Guru dan AKP" />
      <div className="p-4 lg:p-8 space-y-6">
        {isSchoolAdmin && <p className="text-sm text-gray-500">Akses lihat sahaja untuk pentadbir sekolah.</p>}
        {loading && <p role="status" className="text-sm text-gray-600">Memuatkan tetapan waktu bekerja...</p>}
        {loadError && <p role="alert" className="text-sm text-red-700">{loadError}</p>}
        {saveError && <p role="alert" className="text-sm text-red-700">{saveError}</p>}
        {saved && <p role="status" className="text-sm text-green-700">Tetapan waktu bekerja berjaya disimpan dan disahkan.</p>}
        <div className="flex gap-2">
          {(['guru', 'akp'] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                tab === t ? 'bg-primary text-white' : 'bg-white border text-gray-600 hover:bg-gray-50'
              }`}
            >
              {KATEGORI_LABELS[t]}
            </button>
          ))}
        </div>

        {settings && <Card className="border-primary/20 bg-primary-50">
          <CardHeader>
            <CardTitle className="text-primary-800 text-base">
              Waktu Bekerja Lalai {KATEGORI_LABELS[tab]}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-primary-700">
              Digunakan sebagai rujukan untuk semua {KATEGORI_LABELS[tab].toLowerCase()}. Waktu bekerja tetap tanpa shift.
            </p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="text-sm font-medium">Masa Masuk</label>
                <Input
                  type="time"
                  disabled={isSchoolAdmin}
                  value={currentDefault[masaMasukKey as keyof typeof currentDefault] as string}
                  onChange={(e) => handleMasaMasukChange(e.target.value)}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Masa Keluar</label>
                <Input
                  type="time"
                  disabled={isSchoolAdmin}
                  value={currentDefault[masaKeluarKey as keyof typeof currentDefault] as string}
                  onChange={(e) => handleMasaKeluarChange(e.target.value)}
                />
              </div>
              <div>
                <label className="text-sm font-medium">Masa Keluar Hari Jumaat</label>
                <Input
                  type="time"
                  disabled={isSchoolAdmin || !(currentDefault[hariBekerjaKey as keyof typeof currentDefault] as string[]).includes('Jumaat')}
                  value={currentDefault[masaKeluarJumaatKey as keyof typeof currentDefault] as string}
                  onChange={(e) => handleMasaKeluarJumaatChange(e.target.value)}
                />
                <p className="text-xs text-gray-500 mt-1">Kosongkan untuk guna masa keluar biasa</p>
              </div>
              <div className="flex items-end">
                {!isSchoolAdmin && <Button type="button" onClick={saveSettings} disabled={saving || !settings}>
                  <Save className="h-4 w-4" />
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </Button>}
              </div>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="text-sm font-medium">Masa Mula untuk Lewat</label>
                <Input
                  type="time"
                  disabled={isSchoolAdmin}
                  value={currentDefault[startTimeKey as keyof typeof currentDefault] as string}
                  onChange={(e) => handleStartTimeChange(e.target.value)}
                />
                <p className="text-xs text-gray-500 mt-1">Punch selepas masa ini akan dikira lewat</p>
              </div>
            </div>

            {/* Kad Maklumat Peringatan Automatik */}
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
              <div className="flex items-center gap-2 font-semibold text-amber-900">
                <BellRing className="h-5 w-5 text-amber-600" />
                Peringatan Automatik Punch In (10 Minit Sebelum Lewat)
              </div>
              <p className="mt-1 text-sm text-amber-800">
                Berdasarkan masa mula lewat ({currentDefault[startTimeKey as keyof typeof currentDefault] as string || '--:--'}), sistem akan secara automatik mengingatkan {KATEGORI_LABELS[tab]} pada jam <strong className="text-amber-950 font-bold underline">{calculateReminderTime(currentDefault[startTimeKey as keyof typeof currentDefault] as string)} pagi</strong> (10 minit sebelum) sekiranya belum punch masuk.
              </p>
            </div>

            <div>
              <label className="text-sm font-medium">Hari Bekerja</label>
              <div className="flex flex-wrap gap-2 mt-2">
                {HARI_OPTIONS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    disabled={isSchoolAdmin}
                    onClick={() => toggleHari(h, tab)}
                    className={`px-3 py-1 rounded-full text-xs font-medium border ${
                      (currentDefault[hariBekerjaKey as keyof typeof currentDefault] as string[]).includes(h)
                        ? 'bg-primary text-white border-primary'
                        : 'bg-white text-gray-600'
                    }`}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>}
      </div>
    </div>
  );
}
