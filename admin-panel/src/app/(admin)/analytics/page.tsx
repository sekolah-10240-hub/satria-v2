'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  BarChart, Bar, PieChart, Pie, Cell, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import { getMonthlyAttendance, getAttendanceTrend, getTodayAttendance } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type { Attendance } from '@/types';

const COLORS = ['#184D47', '#2D6A4F', '#40916C', '#F4A261', '#E76F51'];

export default function AnalyticsPage() {
  const [monthlyData, setMonthlyData] = useState<{ day: string; hadir: number; lewat: number; tidak: number }[]>([]);
  const [trendData, setTrendData] = useState<{ bulan: string; guru: number; akp: number }[]>([]);
  const [todayAttendance, setTodayAttendance] = useState<Attendance[]>([]);
  const [lateStats, setLateStats] = useState({ total: 0, guru: 0, akp: 0 });
  const [topLate, setTopLate] = useState<{ nama: string; count: number }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [monthly, trend, today] = await Promise.all([
          getMonthlyAttendance(),
          getAttendanceTrend(),
          getTodayAttendance(),
        ]);
        setMonthlyData(monthly);
        setTrendData(trend);
        setTodayAttendance(today);

        const now = new Date();
        const start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
        const { data: lateData } = await supabase
          .from('attendance')
          .select('user_id, users!attendance_user_id_fkey(nama, kategori)')
          .eq('status', 'lewat')
          .eq('punch_type', 'masuk_sekolah')
          .gte('tarikh', start);

        type LateRecord = { user_id: string; users?: { nama?: string; kategori?: string } | null };
        const lateRecords = (lateData || []) as LateRecord[];
        const guruLate = lateRecords.filter(r => r.users?.kategori === 'guru').length;
        const akpLate = lateRecords.filter(r => r.users?.kategori === 'akp').length;
        setLateStats({ total: lateRecords.length, guru: guruLate, akp: akpLate });

        const countMap: Record<string, { nama: string; count: number }> = {};
        lateRecords.forEach((r) => {
          const nama = r.users?.nama || 'Tidak diketahui';
          if (!countMap[r.user_id]) countMap[r.user_id] = { nama, count: 0 };
          countMap[r.user_id].count++;
        });
        setTopLate(Object.values(countMap).sort((a, b) => b.count - a.count).slice(0, 10));
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const monthlyWithPct = monthlyData.map(d => {
    const total = d.hadir + d.lewat + d.tidak;
    return {
      ...d,
      hadirPct: total ? Math.round((d.hadir / total) * 100) : 0,
      lewatPct: total ? Math.round((d.lewat / total) * 100) : 0,
    };
  });

  const todayStats = {
    hadir: todayAttendance.filter(a => a.status === 'hadir').length,
    lewat: todayAttendance.filter(a => a.status === 'lewat').length,
    luar: todayAttendance.filter(a => a.status === 'luar_radius').length,
  };

  const comparisonPie = [
    { name: 'Guru Lewat', value: lateStats.guru },
    { name: 'AKP Lewat', value: lateStats.akp },
  ];

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div>
      <Header title="Analisis" subtitle="Dashboard analitik kehadiran" />
      <div className="p-4 lg:p-8 space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card><CardContent className="pt-6"><p className="text-sm text-gray-500">Hadir Hari Ini</p><p className="text-2xl font-bold text-green-600">{todayStats.hadir}</p></CardContent></Card>
          <Card><CardContent className="pt-6"><p className="text-sm text-gray-500">Lewat Bulan Ini</p><p className="text-2xl font-bold text-yellow-600">{lateStats.total}</p></CardContent></Card>
          <Card><CardContent className="pt-6"><p className="text-sm text-gray-500">Guru Lewat</p><p className="text-2xl font-bold text-primary">{lateStats.guru}</p></CardContent></Card>
          <Card><CardContent className="pt-6"><p className="text-sm text-gray-500">AKP Lewat</p><p className="text-2xl font-bold text-primary">{lateStats.akp}</p></CardContent></Card>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader><CardTitle>Peratusan Kehadiran Bulanan (%)</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={monthlyWithPct}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="day" fontSize={11} />
                  <YAxis fontSize={12} unit="%" />
                  <Tooltip formatter={(v: number) => `${v}%`} />
                  <Legend />
                  <Bar dataKey="hadirPct" fill="#184D47" name="Hadir %" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="lewatPct" fill="#F4A261" name="Lewat %" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Guru vs AKP — Trend Tahunan</CardTitle></CardHeader>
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

          <Card>
            <CardHeader><CardTitle>Statistik Lewat — Guru vs AKP</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie data={comparisonPie} cx="50%" cy="50%" innerRadius={50} outerRadius={90} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                    {comparisonPie.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Top 10 Lewat Bulan Ini</CardTitle></CardHeader>
            <CardContent>
              {topLate.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-8">Tiada rekod lewat</p>
              ) : (
                <div className="space-y-3">
                  {topLate.map((item, i) => (
                    <div key={i} className="flex items-center justify-between rounded-lg border p-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">{i + 1}</span>
                        <span className="font-medium text-sm">{item.nama}</span>
                      </div>
                      <Badge variant="warning">{item.count}x lewat</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
