'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { StatCard } from '@/components/dashboard/stat-card';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Users, GraduationCap, UserCheck, CheckCircle, XCircle,
  Clock, MapPinOff, AlertTriangle, Activity,
} from 'lucide-react';
import {
  BarChart, Bar, PieChart, Pie, Cell, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import {
  getDashboardStats, getTodayAttendance, getRecentActivity,
  getPendingEmergencies, getMonthlyAttendance, getAttendanceTrend,
} from '@/lib/api';
import { formatDateTime, STATUS_LABELS, KATEGORI_LABELS } from '@/lib/utils';
import type { DashboardStats, Attendance, AuditLog, EmergencyRequest } from '@/types';

const PIE_COLORS = ['#2D6A4F', '#F4A261', '#E76F51', '#D8D8D8'];

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [activity, setActivity] = useState<AuditLog[]>([]);
  const [emergencies, setEmergencies] = useState<EmergencyRequest[]>([]);
  const [monthlyData, setMonthlyData] = useState<{ day: string; hadir: number; lewat: number }[]>([]);
  const [trendData, setTrendData] = useState<{ bulan: string; guru: number; akp: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError('');
      try {
        const [s, a, act, em, mon, trend] = await Promise.all([
          getDashboardStats(), getTodayAttendance(), getRecentActivity(),
          getPendingEmergencies(), getMonthlyAttendance(), getAttendanceTrend(),
        ]);
        if (!active) return;
        setStats(s);
        setAttendance(a);
        setActivity(act);
        setEmergencies(em);
        setMonthlyData(mon);
        setTrendData(trend);
      } catch (e) {
        console.error(e);
        if (active) setLoadError(e instanceof Error ? e.message : 'Data dashboard tidak dapat dimuatkan.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [reloadKey]);

  const pieData = stats ? [
    { name: 'Hadir', value: stats.hadirHariIni },
    { name: 'Lewat', value: stats.lewat },
    { name: 'Luar Radius', value: stats.luarRadius },
    { name: 'Belum Hadir', value: stats.belumHadir },
  ] : [];

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div>
        <Header title="Dashboard" subtitle="Data dashboard tidak dapat dimuatkan." />
        <div className="p-4 lg:p-8">
          <Card><CardContent className="space-y-4 py-8 text-center">
            <p className="text-sm text-red-700">{loadError.includes('Timeout') || loadError.includes('timed out') ? 'Sambungan ke API mengambil masa terlalu lama. Semak deployment API dan cuba lagi.' : 'Sambungan ke API gagal. Sila cuba lagi.'}</p>
            <Button onClick={() => setReloadKey(key => key + 1)}>Cuba lagi</Button>
          </CardContent></Card>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Header title="Dashboard" subtitle={`Ringkasan kehadiran — ${new Date().toLocaleDateString('ms-MY', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`} />

      <div className="p-4 lg:p-8 space-y-6">
        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Jumlah Pengguna" value={stats?.totalUsers || 0} icon={Users} />
          <StatCard title="Jumlah Guru" value={stats?.totalGuru || 0} icon={GraduationCap} variant="info" />
          <StatCard title="Jumlah AKP" value={stats?.totalAkp || 0} icon={UserCheck} variant="info" />
          <StatCard title="Hadir Hari Ini" value={stats?.hadirHariIni || 0} icon={CheckCircle} variant="success" />
          <StatCard title="Belum Hadir" value={stats?.belumHadir || 0} icon={XCircle} variant="danger" />
          <StatCard title="Lewat" value={stats?.lewat || 0} icon={Clock} variant="warning" />
          <StatCard title="Luar Radius" value={stats?.luarRadius || 0} icon={MapPinOff} variant="danger" />
          <StatCard title="Permohonan Kecemasan" value={stats?.permohonanKecemasan || 0} icon={AlertTriangle} variant="warning" />
        </div>

        {/* Charts */}
        <div className="grid lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader><CardTitle>Kehadiran Bulanan</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={monthlyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="day" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="hadir" fill="#2D6A4F" name="Hadir" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="lewat" fill="#F4A261" name="Lewat" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Status Kehadiran Hari Ini</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={60} outerRadius={100} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                    {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Trend Kehadiran — Guru vs AKP</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="bulan" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="guru" stroke="#184D47" strokeWidth={2} name="Guru" dot={{ r: 4 }} />
                  <Line type="monotone" dataKey="akp" stroke="#40916C" strokeWidth={2} name="AKP" dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        {/* Tables */}
        <div className="grid lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Kehadiran Hari Ini</CardTitle></CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-gray-500">
                      <th className="pb-3 font-medium">Nama</th>
                      <th className="pb-3 font-medium">Kategori</th>
                      <th className="pb-3 font-medium">Masa</th>
                      <th className="pb-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attendance.length === 0 ? (
                      <tr><td colSpan={4} className="py-8 text-center text-gray-400">Tiada rekod hari ini</td></tr>
                    ) : attendance.slice(0, 8).map(a => (
                      <tr key={a.id} className="border-b last:border-0 hover:bg-gray-50">
                        <td className="py-3 font-medium">{a.users?.nama}</td>
                        <td className="py-3"><Badge variant="info">{KATEGORI_LABELS[a.users?.kategori || ''] || '-'}</Badge></td>
                        <td className="py-3 text-gray-500">{a.masa?.slice(0, 5)}</td>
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
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><Activity className="h-5 w-5" /> Aktiviti Terkini</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {activity.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-4">Tiada aktiviti</p>
                ) : activity.slice(0, 5).map(a => (
                  <div key={a.id} className="flex items-start gap-3 text-sm">
                    <div className="mt-1 h-2 w-2 rounded-full bg-primary shrink-0" />
                    <div>
                      <p className="font-medium">{a.aktiviti}</p>
                      <p className="text-xs text-gray-400">{a.users?.nama} · {formatDateTime(a.created_at)}</p>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-yellow-500" /> Menunggu Kelulusan</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {emergencies.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-4">Tiada permohonan</p>
                ) : emergencies.map(e => (
                  <div key={e.id} className="rounded-lg border p-3 text-sm">
                    <p className="font-medium">{e.users?.nama}</p>
                    <p className="text-gray-500 mt-1 line-clamp-2">{e.sebab}</p>
                    <Badge variant="warning" className="mt-2">Menunggu</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
