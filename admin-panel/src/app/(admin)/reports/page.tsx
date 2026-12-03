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
  const [periodMode, setPeriodMode] = useState<'month' | 'date'>('month');
  const [reportGenerated, setReportGenerated] = useState(false);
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

  const updateFilter = (key: keyof typeof filters, value: string) => {
    setFilters(current => ({ ...current, [key]: value }));
    setSearch('');
    setRecords([]);
    setMatrixData(null);
    setReportGenerated(false);
  };

  const updatePeriodMode = (mode: 'month' | 'date') => {
    setPeriodMode(mode);
    setSearch('');
    setRecords([]);
    setMatrixData(null);
    setReportGenerated(false);
  };

  const loadReport = async () => {
    if (periodMode === 'date' && !filters.tarikh) return;
    if (periodMode === 'month' && !filters.bulan) return;
    setLoading(true);
    setReportGenerated(false);
    try {
      const data = await getAttendanceReport({
        tarikh: periodMode === 'date' ? filters.tarikh : undefined,
        bulan: periodMode === 'month' ? filters.bulan : undefined,
        kategori: filters.kategori || undefined,
        status: filters.status || undefined,
      });
      setRecords(data);
      setReportGenerated(true);
    } finally {
      setLoading(false);
    }
  };

  const loadMatrixReport = async () => {
    if (!filters.bulan) return;
    setLoading(true);
    setMatrixData(null);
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
    tarikh: periodMode === 'date' ? filters.tarikh : undefined,
    bulan: periodMode === 'month' ? filters.bulan : undefined,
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
    const period = periodMode === 'date'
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
      filename: `laporan-kehadiran-${periodMode === 'date' ? filters.tarikh : filters.bulan || 'semua'}.pdf`,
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
    XLSX.writeFile(wb, `laporan-kehadiran-${periodMode === 'date' ? filters.tarikh : filters.bulan || 'semua'}.xlsx`);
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

    // Apply styling to worksheet
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
    const colCount = range.e.c + 1;
    const rowCount = range.e.r + 1;

    // Set column widths
    ws['!cols'] = [];
    ws['!cols'][0] = { wch: 6 }; // Bil
    ws['!cols'][1] = { wch: 35 }; // Nama
    ws['!cols'][2] = { wch: 25 }; // Jawatan

    for (let i = 3; i < colCount; i++) {
      ws['!cols'][i] = { wch: 8 }; // Day columns
    }

    // Style header rows (first two rows)
    for (let col = 0; col <= range.e.c; col++) {
      const cellAddress = XLSX.utils.encode_cell({ r: 0, c: col });
      if (ws[cellAddress]) {
        ws[cellAddress].s = {
          fill: { fgColor: { rgb: '1F4E78' } }, // Dark blue
          font: { bold: true, color: { rgb: 'FFFFFF' } }, // White bold text
          alignment: { horizontal: 'center', vertical: 'center' },
          border: {
            top: { style: 'thin', color: { auto: 1 } },
            bottom: { style: 'thin', color: { auto: 1 } },
            left: { style: 'thin', color: { auto: 1 } },
            right: { style: 'thin', color: { auto: 1 } },
          },
        };
      }

      const cellAddress2 = XLSX.utils.encode_cell({ r: 1, c: col });
      if (ws[cellAddress2]) {
        ws[cellAddress2].s = {
          fill: { fgColor: { rgb: '1F4E78' } },
          font: { bold: true, color: { rgb: 'FFFFFF' } },
          alignment: { horizontal: 'center', vertical: 'center' },
          border: {
            top: { style: 'thin', color: { auto: 1 } },
            bottom: { style: 'thin', color: { auto: 1 } },
            left: { style: 'thin', color: { auto: 1 } },
            right: { style: 'thin', color: { auto: 1 } },
          },
        };
      }
    }

    // Style data rows with zebra striping, borders, and conditional formatting
    for (let row = 2; row < rowCount; row++) {
      const isEven = row % 2 === 0;
      for (let col = 0; col <= range.e.c; col++) {
        const cellAddress = XLSX.utils.encode_cell({ r: row, c: col });
        if (ws[cellAddress]) {
          const cellValue = ws[cellAddress].v;
          const cellStyle: any = {
            border: {
              top: { style: 'thin', color: { auto: 1 } },
              bottom: { style: 'thin', color: { auto: 1 } },
              left: { style: 'thin', color: { auto: 1 } },
              right: { style: 'thin', color: { auto: 1 } },
            },
            alignment: {
              horizontal: col === 1 ? 'left' : 'center', // Left align for name, center for others
              vertical: 'center',
            },
          };

          // Zebra striping
          if (isEven) {
            cellStyle.fill = { fgColor: { rgb: 'F2F2F2' } };
          }

          // Conditional formatting for attendance status
          if (typeof cellValue === 'string') {
            // Check for CUTI or TUGAS
            if (cellValue === 'CUTI') {
              cellStyle.fill = { fgColor: { rgb: 'E7E6E6' } }; // Light gray for leave
              cellStyle.font = { color: { rgb: '000000' } };
            } else if (cellValue === 'TUGAS') {
              cellStyle.fill = { fgColor: { rgb: 'D9E1F2' } }; // Light blue for official duty
              cellStyle.font = { color: { rgb: '000000' } };
            } else if (cellValue === '-') {
              cellStyle.fill = { fgColor: { rgb: 'E0E0E0' } }; // Gray for no record
              cellStyle.font = { color: { rgb: '666666' } };
            } else if (cellValue.match(/^\d{2}:\d{2}$/)) {
              // Time format - check if it's late (after 7:30 AM for IN)
              const [hours, minutes] = cellValue.split(':').map(Number);
              const isMorning = hours < 12;
              const isLate = isMorning && (hours > 7 || (hours === 7 && minutes > 30));
              
              if (isLate) {
                cellStyle.fill = { fgColor: { rgb: 'FFF2CC' } }; // Light yellow for late
                cellStyle.font = { color: { rgb: '000000' } };
              } else {
                cellStyle.fill = { fgColor: { rgb: 'E2EFDA' } }; // Light green for on time
                cellStyle.font = { color: { rgb: '000000' } };
              }
            }
          }

          ws[cellAddress].s = cellStyle;
        }
      }
    }

    // Style summary row (last row)
    const lastRow = rowCount - 1;
    for (let col = 0; col <= range.e.c; col++) {
      const cellAddress = XLSX.utils.encode_cell({ r: lastRow, c: col });
      if (ws[cellAddress]) {
        ws[cellAddress].s = {
          fill: { fgColor: { rgb: '1F4E78' } },
          font: { bold: true, color: { rgb: 'FFFFFF' } },
          alignment: { horizontal: 'center', vertical: 'center' },
          border: {
            top: { style: 'thin', color: { auto: 1 } },
            bottom: { style: 'thin', color: { auto: 1 } },
            left: { style: 'thin', color: { auto: 1 } },
            right: { style: 'thin', color: { auto: 1 } },
          },
        };
      }
    }

    // Set print area and page setup
    ws['!pageSetup'] = {
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9, // A4
      margins: {
        left: 0.25,
        right: 0.25,
        top: 0.25,
        bottom: 0.25,
        header: 0.3,
        footer: 0.3,
      },
    };

    ws['!printArea'] = ws['!ref'];

    // Set freeze panes (freeze first 3 columns and first 2 rows)
    ws['!freeze'] = { xSplit: 3, ySplit: 2 };

    // Enable auto filter on header row
    if (ws['!ref']) {
      const filterRef = ws['!ref'];
      ws['!autofilter'] = { ref: filterRef };
    }

    // Set row heights
    ws['!rows'] = [];
    ws['!rows'][0] = { hpt: 20 }; // Header row 1
    ws['!rows'][1] = { hpt: 18 }; // Header row 2 (day names)
    for (let i = 2; i < rowCount; i++) {
      ws['!rows'][i] = { hpt: 18 }; // Data rows
    }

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
                <div className="space-y-2">
                  <div>
                    <p className="text-sm font-medium">Tempoh laporan</p>
                    <p className="text-xs text-gray-500">Pilih sama ada laporan sebulan penuh atau satu tarikh sahaja.</p>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Jenis tempoh laporan">
                    <button
                      type="button"
                      aria-pressed={periodMode === 'month'}
                      onClick={() => updatePeriodMode('month')}
                      className={`rounded-lg border p-3 text-left transition-colors ${periodMode === 'month' ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-gray-200 hover:bg-gray-50'}`}
                    >
                      <span className="block text-sm font-medium">Sebulan penuh</span>
                      <span className="mt-1 block text-xs text-gray-500">Lihat rekod bagi bulan yang dipilih.</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={periodMode === 'date'}
                      onClick={() => updatePeriodMode('date')}
                      className={`rounded-lg border p-3 text-left transition-colors ${periodMode === 'date' ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-gray-200 hover:bg-gray-50'}`}
                    >
                      <span className="block text-sm font-medium">Satu tarikh</span>
                      <span className="mt-1 block text-xs text-gray-500">Lihat rekod pada satu hari tertentu.</span>
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {periodMode === 'month' ? (
                    <div>
                      <label htmlFor="report-month" className="text-sm font-medium">Pilih bulan</label>
                      <Input id="report-month" type="month" value={filters.bulan} onChange={e => updateFilter('bulan', e.target.value)} />
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="report-date" className="text-sm font-medium">Pilih tarikh</label>
                      <Input id="report-date" type="date" value={filters.tarikh} onChange={e => updateFilter('tarikh', e.target.value)} />
                    </div>
                  )}
                  <div>
                    <label htmlFor="report-category" className="text-sm font-medium">Kategori warga sekolah</label>
                    <select id="report-category" value={filters.kategori} onChange={e => updateFilter('kategori', e.target.value)} className="flex h-10 w-full rounded-lg border px-3 text-sm">
                      <option value="">Semua kategori</option>
                      <option value="guru">Guru</option>
                      <option value="akp">AKP</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="report-status" className="text-sm font-medium">Status kehadiran</label>
                    <select id="report-status" value={filters.status} onChange={e => updateFilter('status', e.target.value)} className="flex h-10 w-full rounded-lg border px-3 text-sm">
                      <option value="">Semua status</option>
                      <option value="hadir">Hadir</option>
                      <option value="lewat">Lewat</option>
                      <option value="luar_radius">Luar Radius</option>
                      <option value="awal">Keluar Awal</option>
                    </select>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 mt-4">
                  <Button onClick={loadReport} disabled={loading || (periodMode === 'date' ? !filters.tarikh : !filters.bulan)}>
                    {loading ? 'Memuatkan...' : 'Jana laporan'}
                  </Button>
                  <Button variant="outline" onClick={exportPDF} disabled={!reportGenerated || !filtered.length}><FileDown className="h-4 w-4" /> Eksport PDF</Button>
                  <Button variant="outline" onClick={exportExcel} disabled={!reportGenerated || !filtered.length}><Download className="h-4 w-4" /> Eksport Excel</Button>
                </div>
                <p className="text-xs text-gray-500">Tetapkan tempoh dan penapis dahulu, kemudian tekan “Jana laporan”. Eksport hanya tersedia selepas laporan dijana.</p>
              </TabsContent>

              <TabsContent value="matrix" className="space-y-4">
                <p className="text-sm text-gray-500">Matrix menunjukkan rekod harian bagi satu bulan penuh. Pilih bulan dan kategori, kemudian jana matrix.</p>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="matrix-month" className="text-sm font-medium">Pilih bulan</label>
                    <Input id="matrix-month" type="month" value={filters.bulan} onChange={e => updateFilter('bulan', e.target.value)} />
                  </div>
                  <div>
                    <label htmlFor="matrix-category" className="text-sm font-medium">Kategori warga sekolah</label>
                    <select id="matrix-category" value={filters.kategori} onChange={e => updateFilter('kategori', e.target.value)} className="flex h-10 w-full rounded-lg border px-3 text-sm">
                      <option value="">Semua kategori</option>
                      <option value="guru">Guru</option>
                      <option value="akp">AKP</option>
                    </select>
                  </div>
                  <div className="flex items-end">
                    <Button onClick={loadMatrixReport} disabled={loading || !filters.bulan} className="w-full">
                      {loading ? 'Memuatkan...' : 'Jana matrix'}
                    </Button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 mt-4">
                  <Button variant="outline" onClick={exportMatrixExcel} disabled={!matrixData}><Download className="h-4 w-4" /> Eksport Excel</Button>
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {activeTab === 'senarai' && reportGenerated && records.length === 0 && (
          <Card>
            <CardContent className="py-8 text-center">
              <p className="font-medium">Tiada rekod untuk penapis ini.</p>
              <p className="mt-1 text-sm text-gray-500">Cuba tempoh, kategori atau status yang lain.</p>
            </CardContent>
          </Card>
        )}

        {activeTab === 'senarai' && reportGenerated && records.length > 0 && (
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
