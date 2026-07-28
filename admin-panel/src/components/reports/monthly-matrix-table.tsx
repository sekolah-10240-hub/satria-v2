'use client';

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { Printer } from 'lucide-react';
import { MatrixData, MatrixCell } from '@/lib/matrix-report';

interface MonthlyMatrixTableProps {
  data: MatrixData;
}

const STATUS_COLORS = {
  hadir: 'bg-green-100 text-green-800',
  lewat: 'bg-orange-100 text-orange-800',
  luar_radius: 'bg-red-100 text-red-800',
  cuti: 'bg-blue-100 text-blue-800',
  tugas_luar: 'bg-purple-100 text-purple-800',
  default: 'bg-gray-100 text-gray-800',
};

export function MonthlyMatrixTable({ data }: MonthlyMatrixTableProps) {
  const getCellColor = (cell: MatrixCell, type: 'in' | 'out') => {
    if (cell.leave) {
      if (cell.leave.type.includes('cuti')) return STATUS_COLORS.cuti;
      return STATUS_COLORS.tugas_luar;
    }
    
    const punch = type === 'in' ? cell.in : cell.out;
    if (!punch) return STATUS_COLORS.default;
    
    if (punch.status === 'hadir') return STATUS_COLORS.hadir;
    if (punch.status === 'lewat') return STATUS_COLORS.lewat;
    if (punch.status === 'luar_radius') return STATUS_COLORS.luar_radius;
    
    return STATUS_COLORS.default;
  };

  const getCellContent = (cell: MatrixCell, type: 'in' | 'out') => {
    if (cell.leave) {
      if (cell.leave.type.includes('cuti')) return 'CUTI';
      return 'TUGAS';
    }
    
    const punch = type === 'in' ? cell.in : cell.out;
    return punch?.time || '--';
  };

  const renderTooltip = (cell: MatrixCell, type: 'in' | 'out', day: number) => {
    if (cell.leave) {
      const isCuti = cell.leave.type.includes('cuti');
      return (
        <div className="text-sm space-y-1">
          <p className="font-semibold">Hari: {day} ({data.dayNames[day - 1]})</p>
          <p>Status: {isCuti ? 'Cuti' : 'Tugas Rasmi'}</p>
          <p>Jenis: {cell.leave.type}</p>
          {cell.leave.reason && <p>Sebab: {cell.leave.reason}</p>}
        </div>
      );
    }

    const punch = type === 'in' ? cell.in : cell.out;
    if (!punch) {
      return (
        <div className="text-sm space-y-1">
          <p className="font-semibold">Hari: {day} ({data.dayNames[day - 1]})</p>
          <p>Status: Tiada Punch</p>
        </div>
      );
    }

    return (
      <div className="text-sm space-y-1">
        <p className="font-semibold">Hari: {day} ({data.dayNames[day - 1]})</p>
        <p>Masa: {punch.time}</p>
        <p>Status: {punch.status}</p>
        {punch.location && <p>Lokasi: {punch.location}</p>}
        {punch.distance !== null && <p>Jarak: {punch.distance.toFixed(0)}m</p>}
        {punch.device && <p>Peranti: {punch.device.slice(0, 8)}...</p>}
      </div>
    );
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <TooltipProvider>
      <div className="space-y-4 no-print">
        {/* Print Button */}
        <div className="flex justify-end">
          <Button onClick={handlePrint} variant="outline" size="sm">
            <Printer className="h-4 w-4 mr-2" />
            Cetak Laporan
          </Button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
          <div className="bg-blue-50 p-4 rounded-lg">
            <p className="text-sm text-blue-600">Jumlah Guru</p>
            <p className="text-2xl font-bold text-blue-700">{data.summary.total_guru}</p>
          </div>
          <div className="bg-purple-50 p-4 rounded-lg">
            <p className="text-sm text-purple-600">Jumlah AKP</p>
            <p className="text-2xl font-bold text-purple-700">{data.summary.total_akp}</p>
          </div>
          <div className="bg-green-50 p-4 rounded-lg">
            <p className="text-sm text-green-600">Jumlah Hadir</p>
            <p className="text-2xl font-bold text-green-700">{data.summary.total_hadir}</p>
          </div>
          <div className="bg-orange-50 p-4 rounded-lg">
            <p className="text-sm text-orange-600">Jumlah Lewat</p>
            <p className="text-2xl font-bold text-orange-700">{data.summary.total_lewat}</p>
          </div>
          <div className="bg-red-50 p-4 rounded-lg">
            <p className="text-sm text-red-600">Tidak Hadir</p>
            <p className="text-2xl font-bold text-red-700">{data.summary.total_tidak_hadir}</p>
          </div>
          <div className="bg-cyan-50 p-4 rounded-lg">
            <p className="text-sm text-cyan-600">Jumlah Cuti</p>
            <p className="text-2xl font-bold text-cyan-700">{data.summary.total_cuti}</p>
          </div>
          <div className="bg-pink-50 p-4 rounded-lg">
            <p className="text-sm text-pink-600">Bertugas Luar</p>
            <p className="text-2xl font-bold text-pink-700">{data.summary.total_tugas_luar}</p>
          </div>
        </div>

        {/* Matrix Table */}
        <div className="overflow-x-auto border rounded-lg print:overflow-visible">
          <table className="w-full text-xs print:text-xs print-matrix-table">
            <thead className="bg-gray-100 sticky top-0 z-10">
              <tr>
                <th className="border px-2 py-2 text-left font-semibold bg-gray-100" rowSpan={2}>Bil</th>
                <th className="border px-2 py-2 text-left font-semibold bg-gray-100" rowSpan={2}>Nama</th>
                <th className="border px-2 py-2 text-left font-semibold bg-gray-100" rowSpan={2}>Jawatan</th>
                {Array.from({ length: data.daysInMonth }, (_, i) => i + 1).map(day => (
                  <th key={day} className="border px-1 py-1 text-center font-semibold bg-gray-100" colSpan={2}>
                    <div>{day}</div>
                    <div className="text-xs text-gray-500">{data.dayNames[day - 1]}</div>
                  </th>
                ))}
                <th className="border px-2 py-2 text-center font-semibold bg-gray-100" rowSpan={2}>Jumlah Hadir</th>
                <th className="border px-2 py-2 text-center font-semibold bg-gray-100" rowSpan={2}>Lewat</th>
                <th className="border px-2 py-2 text-center font-semibold bg-gray-100" rowSpan={2}>Tidak Hadir</th>
              </tr>
              <tr>
                {Array.from({ length: data.daysInMonth }, (_, i) => i + 1).map(day => (
                  <>
                    <th key={`${day}-in`} className="border px-1 py-1 text-center font-semibold bg-gray-50 text-xs">IN</th>
                    <th key={`${day}-out`} className="border px-1 py-1 text-center font-semibold bg-gray-50 text-xs">OUT</th>
                  </>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map(row => (
                <tr key={row.bil} className="hover:bg-gray-50 print:hover:bg-white">
                  <td className="border px-2 py-1 text-center">{row.bil}</td>
                  <td className="border px-2 py-1 font-medium">{row.nama}</td>
                  <td className="border px-2 py-1">{row.jawatan || '-'}</td>
                  {row.days.map((cell, dayIndex) => (
                    <>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <td className={`border px-1 py-1 text-center ${getCellColor(cell, 'in')}`}>
                            {getCellContent(cell, 'in')}
                          </td>
                        </TooltipTrigger>
                        <TooltipContent>
                          {renderTooltip(cell, 'in', dayIndex + 1)}
                        </TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <td className={`border px-1 py-1 text-center ${getCellColor(cell, 'out')}`}>
                            {getCellContent(cell, 'out')}
                          </td>
                        </TooltipTrigger>
                        <TooltipContent>
                          {renderTooltip(cell, 'out', dayIndex + 1)}
                        </TooltipContent>
                      </Tooltip>
                    </>
                  ))}
                  <td className="border px-2 py-1 text-center font-semibold text-green-700">{row.statistics.hadir}</td>
                  <td className="border px-2 py-1 text-center font-semibold text-orange-700">{row.statistics.lewat}</td>
                  <td className="border px-2 py-1 text-center font-semibold text-red-700">{row.statistics.tidak_hadir}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </TooltipProvider>
  );
}
