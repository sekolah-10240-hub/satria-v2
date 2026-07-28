'use client';

import { useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { FileText, Download, Search, FileDown, Grid3x3 } from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getAttendanceReport, getLeaveRecords, getAllUsers } from '@/lib/api';
import { exportTableToPdf } from '@/lib/export-pdf';
import { buildPdfReportRows, pdfRowsToTable } from '@/lib/attendance-report';
import { buildMatrixData, matrixToPdfData, matrixToExcelData, type MatrixData } from '@/lib/matrix-report';
import { MonthlyMatrixTable } from '@/components/reports/monthly-matrix-table';
import { formatDate, KATEGORI_LABELS, STATUS_LABELS } from '@/lib/utils';
import type { Attendance } from '@/types';

export default function ReportsPage() {
  const [records, setRecords] = useState<Attendance[]>([]);
  const [matrixData, setMatrixData] = useState<MatrixData | null>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('senarai');
  const [filters, setFilters] = useState({
    tarikh: '',
    bulan: (() => {
      const now = new Date();
      const offset = now.getTimezoneOffset() * 60000;
      const localDate = new Date(now.getTime() - offset);
      return localDate.toISOString().slice(0, 7);
    })(),
    kategori: '',
    status: '',
  });

  const loadReport = async () => {
    setLoading(true);
    try {
      const data = await getAttendanceReport({
        tarikh: filters.tarikh || undefined,
        bulan: !filters.tarikh ? filters.bulan : undefined,
        kategori: filters.kategori || undefined,
        status: filters.status || undefined,
      });
      setRecords(data);
    } finally {
      setLoading(false);
    }
  };

  const loadMatrixReport = async () => {
    setLoading(true);
    try {
      const [attendance, leaves, users] = await Promise.all([
        getAttendanceReport({ bulan: filters.bulan, kategori: filters.kategori || undefined }),
        getLeaveRecords(),
        getAllUsers(filters.kategori || undefined),
      ]);

      const [year, month] = filters.bulan.split('-').map(Number);
      const matrix = buildMatrixData(users, attendance, leaves, year, month);
      setMatrixData(matrix);
    } finally {
      setLoading(false);
    }
  };

  const filtered = records.filter(r =>
    !search || r.users?.nama?.toLowerCase().includes(search.toLowerCase()) || r.users?.no_kp?.includes(search)
  );

  const reportFilters = () => ({
    tarikh: filters.tarikh || undefined,
    bulan: !filters.tarikh ? filters.bulan : undefined,
    kategori: filters.kategori || undefined,
  });

  const buildExportRows = async () => {
    const leaves = await getLeaveRecords();
    const allUsers = await getAllUsers(filters.kategori || undefined);
    const rows = buildPdfReportRows(filtered, leaves, reportFilters(), allUsers);
    return rows.length ? rows : null;
  };

  const exportPDF = async () => {
    const rows = await buildExportRows();
    if (!rows) return alert('Tiada data untuk dieksport');

    const { columns, data } = pdfRowsToTable(rows);
    const period = filters.tarikh
      ? `Tarikh: ${filters.tarikh}`
      : `Bulan: ${filters.bulan}`;
    const filtersLabel = [
      period,
      filters.kategori ? `Kategori: ${KATEGORI_LABELS[filters.kategori] || filters.kategori}` : '',
      filters.status ? `Status: ${STATUS_LABELS[filters.status] || filters.status}` : '',
    ].filter(Boolean).join(' · ');

    exportTableToPdf({
      title: 'Laporan Kehadiran SATRIA',
      subtitle: filtersLabel,
      filename: `laporan-kehadiran-${filters.bulan || filters.tarikh || 'semua'}.pdf`,
      columns,
      rows: data,
    });
  };

  const exportExcel = async () => {
    const rows = await buildExportRows();
    if (!rows) return alert('Tiada data untuk dieksport');
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Kehadiran');
    XLSX.writeFile(wb, `laporan-kehadiran-${filters.bulan || filters.tarikh || 'semua'}.xlsx`);
  };

  const exportMatrixPDF = async () => {
    if (!matrixData) return alert('Tiada data matrix untuk dieksport');

    const doc = new jsPDF('l', 'mm', 'a4');
    const { headers, rows } = matrixToPdfData(matrixData);

    // Add header
    doc.setFontSize(11);
    doc.text('SISTEM AUTOMASI & TEKNOLOGI REKOD INTEGRASI KEHADIRAN (SATRIA)', 14, 12);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('Laporan Kehadiran Bulanan (Matrix)', 14, 20);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`Bulan: ${matrixData.month}/${matrixData.year}`, 14, 28);
    doc.text(`Tarikh Cetakan: ${new Date().toLocaleDateString('ms-MY')}`, 14, 34);

    // Add summary before table
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('RINGKASAN KEHADIRAN:', 14, 42);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`Jumlah Guru: ${matrixData.summary.total_guru}   Jumlah AKP: ${matrixData.summary.total_akp}`, 14, 48);
    doc.text(`Jumlah Hadir: ${matrixData.summary.total_hadir}   Jumlah Lewat: ${matrixData.summary.total_lewat}`, 14, 54);
    doc.text(`Tidak Hadir: ${matrixData.summary.total_tidak_hadir}   Cuti: ${matrixData.summary.total_cuti}   Bertugas Luar: ${matrixData.summary.total_tugas_luar}`, 14, 60);

    // Add table
    autoTable(doc, {
      head: headers,
      body: rows,
      startY: 65,
      styles: {
        fontSize: 6,
        cellPadding: 1,
        valign: 'middle',
      },
      headStyles: {
        fillColor: [66, 66, 66],
        textColor: 255,
        fontStyle: 'bold',
        halign: 'center',
      },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' }, // Bil
        1: { cellWidth: 30 }, // Nama
        2: { cellWidth: 25 }, // Jawatan
      },
      alternateRowStyles: {
        fillColor: [245, 245, 245],
      },
      didDrawPage: (data) => {
        // Add header on each page
        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.text('Laporan Kehadiran Bulanan (Matrix)', 14, 12);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.text(`Bulan: ${matrixData.month}/${matrixData.year}`, 14, 18);
        doc.text(`Halaman ${data.pageNumber}`, data.settings.margin.right, 18, { align: 'right' });
      },
    });

    doc.save(`laporan-matrix-${matrixData.year}-${matrixData.month}.pdf`);
  };

  const exportMatrixExcel = async () => {
    if (!matrixData) return alert('Tiada data matrix untuk dieksport');

    const data = matrixToExcelData(matrixData);
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Matrix');
    XLSX.writeFile(wb, `laporan-matrix-${matrixData.year}-${matrixData.month}.xlsx`);
  };

  return (
    <div>
      <Header title="Laporan" subtitle="Laporan kehadiran dan eksport data" />
      <div className="p-4 lg:p-8 space-y-6">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5" /> Penapis Laporan</CardTitle></CardHeader>
          <CardContent>
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="senarai">Senarai Kehadiran</TabsTrigger>
                <TabsTrigger value="matrix">Matrix Bulanan</TabsTrigger>
              </TabsList>

              <TabsContent value="senarai" className="space-y-4">
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="text-sm font-medium">Tarikh (pilihan)</label>
                    <Input type="date" value={filters.tarikh} onChange={e => setFilters({ ...filters, tarikh: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Bulan</label>
                    <Input type="month" value={filters.bulan} onChange={e => setFilters({ ...filters, bulan: e.target.value })} disabled={!!filters.tarikh} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Kategori</label>
                    <select value={filters.kategori} onChange={e => setFilters({ ...filters, kategori: e.target.value })} className="flex h-10 w-full rounded-lg border px-3 text-sm">
                      <option value="">Semua</option>
                      <option value="guru">Guru</option>
                      <option value="akp">AKP</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Status</label>
                    <select value={filters.status} onChange={e => setFilters({ ...filters, status: e.target.value })} className="flex h-10 w-full rounded-lg border px-3 text-sm">
                      <option value="">Semua</option>
                      <option value="hadir">Hadir</option>
                      <option value="lewat">Lewat</option>
                      <option value="luar_radius">Luar Radius</option>
                    </select>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 mt-4">
                  <Button onClick={loadReport} disabled={loading}>{loading ? 'Memuatkan...' : 'Jana Laporan'}</Button>
                  <Button variant="outline" onClick={exportPDF} disabled={!filtered.length}><FileDown className="h-4 w-4" /> Eksport PDF</Button>
                  <Button variant="outline" onClick={exportExcel} disabled={!filtered.length}><Download className="h-4 w-4" /> Eksport Excel</Button>
                </div>
              </TabsContent>

              <TabsContent value="matrix" className="space-y-4">
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="text-sm font-medium">Bulan</label>
                    <Input type="month" value={filters.bulan} onChange={e => setFilters({ ...filters, bulan: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Kategori</label>
                    <select value={filters.kategori} onChange={e => setFilters({ ...filters, kategori: e.target.value })} className="flex h-10 w-full rounded-lg border px-3 text-sm">
                      <option value="">Semua</option>
                      <option value="guru">Guru</option>
                      <option value="akp">AKP</option>
                    </select>
                  </div>
                  <div className="flex items-end">
                    <Button onClick={loadMatrixReport} disabled={loading} className="w-full">
                      {loading ? 'Memuatkan...' : 'Jana Matrix'}
                    </Button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 mt-4">
                  <Button variant="outline" onClick={exportMatrixPDF} disabled={!matrixData}><FileDown className="h-4 w-4" /> Eksport PDF</Button>
                  <Button variant="outline" onClick={exportMatrixExcel} disabled={!matrixData}><Download className="h-4 w-4" /> Eksport Excel</Button>
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {activeTab === 'senarai' && records.length > 0 && (
          <>
            <div className="relative max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input placeholder="Cari dalam laporan..." value={search} onChange={e => setSearch(e.target.value)} className="pl-10" />
            </div>
            <Card>
              <CardHeader><CardTitle>Hasil Laporan ({filtered.length} rekod)</CardTitle></CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-gray-500">
                        <th className="pb-3 font-medium">Tarikh</th>
                        <th className="pb-3 font-medium">Nama</th>
                        <th className="pb-3 font-medium">Kategori</th>
                        <th className="pb-3 font-medium">Masa</th>
                        <th className="pb-3 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map(r => (
                        <tr key={r.id} className="border-b last:border-0 hover:bg-gray-50">
                          <td className="py-3">{formatDate(r.tarikh)}</td>
                          <td className="py-3 font-medium">{r.users?.nama}</td>
                          <td className="py-3"><Badge variant="info">{KATEGORI_LABELS[r.users?.kategori || ''] || '-'}</Badge></td>
                          <td className="py-3">{r.masa?.slice(0, 5)}</td>
                          <td className="py-3">
                            <Badge variant={r.status === 'hadir' ? 'success' : r.status === 'lewat' ? 'warning' : 'danger'}>
                              {STATUS_LABELS[r.status]}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </>
        )}

        {activeTab === 'matrix' && matrixData && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Grid3x3 className="h-5 w-5" />
                Laporan Kehadiran Bulanan (Matrix)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <MonthlyMatrixTable data={matrixData} />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
