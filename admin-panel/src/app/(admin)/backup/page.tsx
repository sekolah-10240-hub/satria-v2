'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Database, Download, Upload, RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatDateTime } from '@/lib/utils';

interface BackupLog {
  id: string;
  nama_fail: string;
  saiz_bytes: number | null;
  status: 'berjaya' | 'gagal' | 'sedang_proses';
  created_at: string;
}

export default function BackupPage() {
  const [logs, setLogs] = useState<BackupLog[]>([]);
  const [backing, setBacking] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const load = async () => {
    const { data } = await supabase
      .from('backup_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    setLogs((data || []) as BackupLog[]);
  };

  useEffect(() => { load(); }, []);

  const formatSize = (bytes: number | null) => {
    if (!bytes) return '-';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(1)} MB`;
  };

  const createBackup = async () => {
    setBacking(true);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const namaFail = `satria-backup-${timestamp}.json`;

    await supabase.from('backup_logs').insert({
      nama_fail: namaFail,
      status: 'sedang_proses',
    });

    try {
      const tables = ['users', 'attendance', 'locations', 'devices', 'settings', 'work_schedules', 'leave_records', 'announcements'];
      const backup: Record<string, unknown[]> = {};

      for (const table of tables) {
        const { data } = await supabase.from(table).select('*');
        backup[table] = data || [];
      }

      const json = JSON.stringify(backup, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = namaFail;
      a.click();
      URL.revokeObjectURL(url);

      await supabase.from('backup_logs').update({
        status: 'berjaya',
        saiz_bytes: blob.size,
      }).eq('nama_fail', namaFail);

      load();
    } catch {
      await supabase.from('backup_logs').update({ status: 'gagal' }).eq('nama_fail', namaFail);
      alert('Backup gagal. Sila cuba lagi.');
    } finally {
      setBacking(false);
    }
  };

  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!confirm('Pulihkan data dari backup? Tindakan ini akan menulis semula data sedia ada.')) return;

    setRestoring(true);
    try {
      const text = await file.text();
      const backup = JSON.parse(text) as Record<string, unknown[]>;

      for (const [table, rows] of Object.entries(backup)) {
        if (rows.length > 0) {
          await supabase.from(table).upsert(rows);
        }
      }

      await supabase.from('backup_logs').insert({
        nama_fail: file.name,
        status: 'berjaya',
        saiz_bytes: file.size,
      });

      alert('Pemulihan data berjaya!');
      load();
    } catch {
      alert('Pemulihan gagal. Pastikan format fail backup sah.');
    } finally {
      setRestoring(false);
      e.target.value = '';
    }
  };

  const statusBadge = (status: BackupLog['status']) => {
    if (status === 'berjaya') return <Badge variant="success">Berjaya</Badge>;
    if (status === 'gagal') return <Badge variant="danger">Gagal</Badge>;
    return <Badge variant="warning">Sedang Proses</Badge>;
  };

  return (
    <div>
      <Header title="Backup & Pulih" subtitle="Sandaran dan pemulihan data sistem" />
      <div className="p-4 lg:p-8 space-y-6">
        <div className="grid lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Download className="h-5 w-5" /> Cipta Backup</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-gray-600">
                Cipta sandaran data sistem dalam format JSON. Backup merangkumi pengguna, kehadiran, lokasi, peranti, tetapan dan lain-lain.
              </p>
              <Button onClick={createBackup} disabled={backing}>
                <Database className="h-4 w-4" />
                {backing ? 'Membuat Backup...' : 'Cipta Backup Sekarang'}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Upload className="h-5 w-5" /> Pulihkan Data</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-gray-600">
                Muat naik fail backup JSON untuk memulihkan data. Pastikan fail backup adalah dari sistem SATRIA.
              </p>
              <label>
                <input type="file" accept=".json" onChange={handleRestore} className="hidden" disabled={restoring} />
                <Button variant="outline" asChild disabled={restoring}>
                  <span><Upload className="h-4 w-4" /> {restoring ? 'Memulihkan...' : 'Pilih Fail Backup'}</span>
                </Button>
              </label>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Database className="h-5 w-5" /> Log Backup</CardTitle>
            <Button variant="ghost" size="sm" onClick={load}><RefreshCw className="h-4 w-4" /></Button>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-gray-500">
                    <th className="pb-3 font-medium">Nama Fail</th>
                    <th className="pb-3 font-medium">Saiz</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 font-medium">Tarikh</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.length === 0 ? (
                    <tr><td colSpan={4} className="py-8 text-center text-gray-400">Tiada log backup</td></tr>
                  ) : logs.map(log => (
                    <tr key={log.id} className="border-b last:border-0 hover:bg-gray-50">
                      <td className="py-3 font-medium">{log.nama_fail}</td>
                      <td className="py-3">{formatSize(log.saiz_bytes)}</td>
                      <td className="py-3">{statusBadge(log.status)}</td>
                      <td className="py-3 text-gray-500">{formatDateTime(log.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
