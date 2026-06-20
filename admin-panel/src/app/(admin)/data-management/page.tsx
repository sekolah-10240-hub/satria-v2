'use client';

import { useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Trash2, AlertTriangle, Database } from 'lucide-react';
import { deleteDataByTable, deleteDataByDateRange, deleteAllDataFromTable, getDataCount } from '@/lib/api';

const TABLES = [
  { value: 'attendance', label: 'Kehadiran (Attendance)' },
  { value: 'leave_records', label: 'Cuti (Leave Records)' },
  { value: 'emergency_requests', label: 'Permohonan Kecemasan' },
  { value: 'notifications', label: 'Notifikasi' },
  { value: 'sessions', label: 'Sesi Login' },
  { value: 'audit_logs', label: 'Audit Logs' },
  { value: 'announcements', label: 'Pengumuman' },
  { value: 'devices', label: 'Peranti' },
  { value: 'biometric_credentials', label: 'Biometric Credentials' },
  { value: 'work_schedules', label: 'Jadual Waktu Bekerja' },
] as const;

type DeleteMode = 'all' | 'date_range' | 'filtered';

export default function DataManagementPage() {
  const [selectedTable, setSelectedTable] = useState<string>('');
  const [deleteMode, setDeleteMode] = useState<DeleteMode>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [filterKey, setFilterKey] = useState('');
  const [filterValue, setFilterValue] = useState('');
  const [dataCount, setDataCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');

  const handleCheckCount = async () => {
    if (!selectedTable) {
      setError('Sila pilih jadual data');
      return;
    }

    setLoading(true);
    setError('');
    try {
      let filters: Record<string, unknown> | undefined;
      if (deleteMode === 'filtered' && filterKey && filterValue) {
        filters = { [filterKey]: filterValue };
      }

      const count = await getDataCount(selectedTable, filters);
      setDataCount(count);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ralat semasa mengira data');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedTable) {
      setError('Sila pilih jadual data');
      return;
    }

    if (confirmPassword !== 'admin123') {
      setError('Kata laluan tidak sah');
      return;
    }

    setDeleting(true);
    setError('');
    try {
      if (deleteMode === 'all') {
        await deleteAllDataFromTable(selectedTable);
      } else if (deleteMode === 'date_range' && startDate && endDate) {
        await deleteDataByDateRange(selectedTable, startDate, endDate);
      } else if (deleteMode === 'filtered' && filterKey && filterValue) {
        await deleteDataByTable(selectedTable, { [filterKey]: filterValue });
      }

      alert('Data berjaya dipadam!');
      setDataCount(null);
      setShowConfirm(false);
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ralat semasa memadam data');
    } finally {
      setDeleting(false);
    }
  };

  const handleShowConfirm = () => {
    if (dataCount === null || dataCount === 0) {
      setError('Sila semak jumlah data dahulu');
      return;
    }
    setShowConfirm(true);
  };

  return (
    <div>
      <Header title="Pengurusan Data" subtitle="Padam data dari database" />
      <div className="p-4 lg:p-8 space-y-6">
        <Card className="border-red-200 bg-red-50">
          <CardHeader>
            <CardTitle className="text-red-800 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Amaran Berbahaya
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-red-700">
              Tindakan memadam data adalah kekal dan tidak boleh diundurkan. Sila berhati-hati dan pastikan anda telah membuat backup sebelum memadam data.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="h-5 w-5" />
              Pilih Data untuk Dipadam
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium block mb-2">Jadual Data</label>
              <select
                value={selectedTable}
                onChange={(e) => setSelectedTable(e.target.value)}
                className="w-full px-3 py-2 border rounded-md bg-white"
              >
                <option value="">Pilih jadual data</option>
                {TABLES.map((table) => (
                  <option key={table.value} value={table.value}>
                    {table.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-sm font-medium block mb-2">Mod Padam</label>
              <select
                value={deleteMode}
                onChange={(e) => setDeleteMode(e.target.value as DeleteMode)}
                className="w-full px-3 py-2 border rounded-md bg-white"
              >
                <option value="all">Padam Semua Data</option>
                <option value="date_range">Padam Mengikut Julat Tarikh</option>
                <option value="filtered">Padam Mengikut Filter</option>
              </select>
            </div>

            {deleteMode === 'date_range' && (
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium block mb-2">Tarikh Mula</label>
                  <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                </div>
                <div>
                  <label className="text-sm font-medium block mb-2">Tarikh Tamat</label>
                  <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </div>
              </div>
            )}

            {deleteMode === 'filtered' && (
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium block mb-2">Field Filter</label>
                  <Input placeholder="cth: status, user_id" value={filterKey} onChange={(e) => setFilterKey(e.target.value)} />
                </div>
                <div>
                  <label className="text-sm font-medium block mb-2">Nilai Filter</label>
                  <Input placeholder="cth: hadir, user-id" value={filterValue} onChange={(e) => setFilterValue(e.target.value)} />
                </div>
              </div>
            )}

            <Button onClick={handleCheckCount} disabled={loading || !selectedTable} variant="outline">
              {loading ? 'Mengira...' : 'Semak Jumlah Data'}
            </Button>

            {dataCount !== null && (
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm text-blue-800">
                  <strong>Jumlah data yang akan dipadam:</strong> {dataCount} rekod
                </p>
              </div>
            )}

            {error && (
              <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm text-red-800">{error}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {dataCount !== null && dataCount > 0 && (
          <Card className="border-red-200">
            <CardHeader>
              <CardTitle className="text-red-800">Konfirmasi Padam</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {!showConfirm ? (
                <Button onClick={handleShowConfirm} variant="destructive" className="w-full">
                  <Trash2 className="h-4 w-4 mr-2" />
                  Padam {dataCount} Rekod
                </Button>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium block mb-2">Kata Laluan Admin</label>
                    <Input
                      type="password"
                      placeholder="Masukkan kata laluan admin"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                    <p className="text-xs text-gray-500 mt-1">Kata laluan default: admin123</p>
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={handleDelete} disabled={deleting} variant="destructive" className="flex-1">
                      {deleting ? 'Memadam...' : 'Sahkan Padam'}
                    </Button>
                    <Button onClick={() => setShowConfirm(false)} variant="outline">
                      Batal
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
