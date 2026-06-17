'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, RefreshCw } from 'lucide-react';
import { getTodayAttendance, getAttendanceReport } from '@/lib/api';
import { formatDate, getToday, KATEGORI_LABELS, PUNCH_LABELS, STATUS_LABELS } from '@/lib/utils';
import type { Attendance } from '@/types';

export default function AttendancePage() {
  const [records, setRecords] = useState<Attendance[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [kategoriFilter, setKategoriFilter] = useState('');
  const [viewMode, setViewMode] = useState<'today' | 'report'>('today');
  const [reportDate, setReportDate] = useState(getToday());

  const load = async () => {
    setLoading(true);
    try {
      if (viewMode === 'today') {
        const data = await getTodayAttendance();
        setRecords(data);
      } else {
        const data = await getAttendanceReport({
          tarikh: reportDate,
          kategori: kategoriFilter || undefined,
          status: statusFilter || undefined,
        });
        setRecords(data);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [viewMode, reportDate]);

  const filtered = records.filter(a => {
    const matchSearch = !search ||
      a.users?.nama?.toLowerCase().includes(search.toLowerCase()) ||
      a.users?.no_kp?.includes(search);
    const matchStatus = !statusFilter || a.status === statusFilter;
    const matchKategori = !kategoriFilter || a.users?.kategori === kategoriFilter;
    return matchSearch && matchStatus && matchKategori;
  });

  const stats = {
    hadir: filtered.filter(a => a.status === 'hadir').length,
    lewat: filtered.filter(a => a.status === 'lewat').length,
    luar: filtered.filter(a => a.status === 'luar_radius').length,
    total: filtered.length,
  };

  return (
    <div>
      <Header title="Kehadiran" subtitle="Senarai kehadiran harian dan laporan" />
      <div className="p-4 lg:p-8 space-y-6">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div className="flex flex-wrap gap-3 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input placeholder="Cari nama atau No KP..." value={search} onChange={e => setSearch(e.target.value)} className="pl-10" />
            </div>
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="h-10 rounded-lg border px-3 text-sm">
              <option value="">Semua Status</option>
              <option value="hadir">Hadir</option>
              <option value="lewat">Lewat</option>
              <option value="luar_radius">Luar Radius</option>
              <option value="menunggu_pengesahan">Menunggu</option>
              <option value="ditolak">Ditolak</option>
            </select>
            <select value={kategoriFilter} onChange={e => setKategoriFilter(e.target.value)} className="h-10 rounded-lg border px-3 text-sm">
              <option value="">Semua Kategori</option>
              <option value="guru">Guru</option>
              <option value="akp">AKP</option>
            </select>
            {viewMode === 'report' && (
              <Input type="date" value={reportDate} onChange={e => setReportDate(e.target.value)} className="w-auto" />
            )}
          </div>
          <div className="flex gap-2">
            <Button variant={viewMode === 'today' ? 'default' : 'outline'} size="sm" onClick={() => setViewMode('today')}>Hari Ini</Button>
            <Button variant={viewMode === 'report' ? 'default' : 'outline'} size="sm" onClick={() => setViewMode('report')}>Laporan</Button>
            <Button variant="outline" size="sm" onClick={load}><RefreshCw className="h-4 w-4" /> Muat Semula</Button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card><CardContent className="pt-6"><p className="text-sm text-gray-500">Jumlah Rekod</p><p className="text-2xl font-bold text-primary">{stats.total}</p></CardContent></Card>
          <Card><CardContent className="pt-6"><p className="text-sm text-gray-500">Hadir</p><p className="text-2xl font-bold text-green-600">{stats.hadir}</p></CardContent></Card>
          <Card><CardContent className="pt-6"><p className="text-sm text-gray-500">Lewat</p><p className="text-2xl font-bold text-yellow-600">{stats.lewat}</p></CardContent></Card>
          <Card><CardContent className="pt-6"><p className="text-sm text-gray-500">Luar Radius</p><p className="text-2xl font-bold text-red-600">{stats.luar}</p></CardContent></Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{viewMode === 'today' ? `Kehadiran Hari Ini — ${formatDate(getToday())}` : `Laporan Kehadiran — ${formatDate(reportDate)}`}</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-gray-500">
                      <th className="pb-3 font-medium">Nama</th>
                      <th className="pb-3 font-medium">No KP</th>
                      <th className="pb-3 font-medium">Kategori</th>
                      <th className="pb-3 font-medium">Jenis</th>
                      <th className="pb-3 font-medium">Masa</th>
                      <th className="pb-3 font-medium">Lokasi</th>
                      <th className="pb-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.length === 0 ? (
                      <tr><td colSpan={7} className="py-8 text-center text-gray-400">Tiada rekod kehadiran</td></tr>
                    ) : filtered.map(a => (
                      <tr key={a.id} className="border-b last:border-0 hover:bg-gray-50">
                        <td className="py-3 font-medium">{a.users?.nama || '-'}</td>
                        <td className="py-3">{a.users?.no_kp || '-'}</td>
                        <td className="py-3"><Badge variant="info">{KATEGORI_LABELS[a.users?.kategori || ''] || '-'}</Badge></td>
                        <td className="py-3">{PUNCH_LABELS[a.punch_type] || a.punch_type}</td>
                        <td className="py-3">{a.masa?.slice(0, 5)}</td>
                        <td className="py-3">{a.lokasi || '-'}</td>
                        <td className="py-3">
                          <Badge variant={a.status === 'hadir' ? 'success' : a.status === 'lewat' ? 'warning' : 'danger'}>
                            {STATUS_LABELS[a.status]}
                          </Badge>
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
