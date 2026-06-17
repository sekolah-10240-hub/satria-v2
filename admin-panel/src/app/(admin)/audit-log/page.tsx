'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, ScrollText } from 'lucide-react';
import { getAuditLogs } from '@/lib/api';
import { formatDateTime } from '@/lib/utils';
import type { AuditLog } from '@/types';

export default function AuditLogPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [search, setSearch] = useState('');
  const [activityFilter, setActivityFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const data = await getAuditLogs(200);
    setLogs(data);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const activities = [...new Set(logs.map(l => l.aktiviti))].sort();

  const filtered = logs.filter(l => {
    const matchSearch = !search ||
      l.aktiviti.toLowerCase().includes(search.toLowerCase()) ||
      l.users?.nama?.toLowerCase().includes(search.toLowerCase()) ||
      l.ip_address?.includes(search);
    const matchActivity = !activityFilter || l.aktiviti === activityFilter;
    return matchSearch && matchActivity;
  });

  return (
    <div>
      <Header title="Log Aktiviti" subtitle="Rekod audit dan aktiviti sistem" />
      <div className="p-4 lg:p-8 space-y-6">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input placeholder="Cari aktiviti, nama, IP..." value={search} onChange={e => setSearch(e.target.value)} className="pl-10" />
          </div>
          <select value={activityFilter} onChange={e => setActivityFilter(e.target.value)} className="h-10 rounded-lg border px-3 text-sm">
            <option value="">Semua Aktiviti</option>
            {activities.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ScrollText className="h-5 w-5" /> Log Audit ({filtered.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-gray-500">
                      <th className="pb-3 font-medium">Tarikh</th>
                      <th className="pb-3 font-medium">Pengguna</th>
                      <th className="pb-3 font-medium">Aktiviti</th>
                      <th className="pb-3 font-medium">IP</th>
                      <th className="pb-3 font-medium">Peranti</th>
                      <th className="pb-3 font-medium">Browser</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.length === 0 ? (
                      <tr><td colSpan={6} className="py-8 text-center text-gray-400">Tiada log aktiviti</td></tr>
                    ) : filtered.map(l => (
                      <tr key={l.id} className="border-b last:border-0 hover:bg-gray-50">
                        <td className="py-3 text-gray-500 whitespace-nowrap">{formatDateTime(l.created_at)}</td>
                        <td className="py-3 font-medium">{l.users?.nama || <Badge variant="muted">Sistem</Badge>}</td>
                        <td className="py-3">{l.aktiviti}</td>
                        <td className="py-3 font-mono text-xs">{l.ip_address || '-'}</td>
                        <td className="py-3 text-xs">{l.device || '-'}</td>
                        <td className="py-3 text-xs">{l.browser || '-'}</td>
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
