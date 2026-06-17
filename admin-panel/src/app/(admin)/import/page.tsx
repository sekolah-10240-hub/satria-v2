'use client';

import { useState, useRef } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Upload, Download, FileSpreadsheet, AlertCircle, CheckCircle } from 'lucide-react';
import * as XLSX from 'xlsx';
import { createUser } from '@/lib/api';

interface ImportRow {
  nama: string;
  no_kp: string;
  jawatan?: string;
  kategori?: string;
  bahagian?: string;
  telefon?: string;
  emel?: string;
}

export default function ImportPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ImportRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{ success: number; failed: number; errors: string[] } | null>(null);

  const downloadTemplate = () => {
    const template = [
      { nama: 'Ahmad Bin Ali', no_kp: '800101015432', jawatan: 'Guru Matematik', kategori: 'guru', bahagian: 'Matematik', telefon: '0123456789', emel: 'ahmad@sekolah.edu.my' },
      { nama: 'Siti AKP', no_kp: '900202015432', jawatan: 'Pembantu Tadbir', kategori: 'akp', bahagian: 'Pejabat', telefon: '0198765432', emel: 'siti@sekolah.edu.my' },
    ];
    const ws = XLSX.utils.json_to_sheet(template);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Pengguna');
    XLSX.writeFile(wb, 'template-import-pengguna.xlsx');
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setResult(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const data = new Uint8Array(ev.target?.result as ArrayBuffer);
      const wb = XLSX.read(data, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<ImportRow>(sheet);
      setPreview(rows);
    };
    reader.readAsArrayBuffer(file);
  };

  const handleImport = async () => {
    if (!preview.length) return;
    setImporting(true);
    let success = 0;
    let failed = 0;
    const errors: string[] = [];

    for (const row of preview) {
      if (!row.nama || !row.no_kp) {
        failed++;
        errors.push(`Baris tanpa nama/no_kp dilangkau`);
        continue;
      }
      const { error } = await createUser({
        nama: row.nama,
        no_kp: String(row.no_kp).replace(/\D/g, ''),
        jawatan: row.jawatan || null,
        kategori: (row.kategori as 'guru' | 'akp') || 'guru',
        bahagian: row.bahagian || null,
        telefon: row.telefon ? String(row.telefon) : null,
        emel: row.emel || null,
        role: 'guru',
        status: 'aktif',
      });
      if (error) {
        failed++;
        errors.push(`${row.nama}: ${error.message}`);
      } else {
        success++;
      }
    }

    setResult({ success, failed, errors });
    setImporting(false);
    if (success > 0) setPreview([]);
  };

  return (
    <div>
      <Header title="Import Data" subtitle="Import data pengguna dari Excel" />
      <div className="p-4 lg:p-8 space-y-6">
        <div className="grid lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Download className="h-5 w-5" /> Muat Turun Template</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-gray-600">
                Muat turun template Excel dengan format lajur: nama, no_kp, jawatan, kategori, bahagian, telefon, emel.
              </p>
              <Button variant="outline" onClick={downloadTemplate}><FileSpreadsheet className="h-4 w-4" /> Muat Turun Template</Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Upload className="h-5 w-5" /> Muat Naik Fail</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} className="hidden" />
              <div
                onClick={() => fileRef.current?.click()}
                className="border-2 border-dashed border-primary/30 rounded-xl p-8 text-center cursor-pointer hover:bg-primary-50 transition-colors"
              >
                <Upload className="h-10 w-10 text-primary mx-auto mb-3" />
                <p className="font-medium text-primary">Klik untuk pilih fail Excel</p>
                <p className="text-xs text-gray-400 mt-1">.xlsx, .xls, .csv</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {result && (
          <Card className={result.failed > 0 ? 'border-yellow-200' : 'border-green-200'}>
            <CardContent className="pt-6 flex items-start gap-3">
              {result.failed > 0 ? <AlertCircle className="h-5 w-5 text-yellow-600 shrink-0" /> : <CheckCircle className="h-5 w-5 text-green-600 shrink-0" />}
              <div>
                <p className="font-medium">Import selesai: {result.success} berjaya, {result.failed} gagal</p>
                {result.errors.length > 0 && (
                  <ul className="text-sm text-gray-600 mt-2 space-y-1 max-h-32 overflow-y-auto">
                    {result.errors.slice(0, 10).map((e, i) => <li key={i}>• {e}</li>)}
                  </ul>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {preview.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Pratonton Data ({preview.length} baris)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto mb-4">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-gray-500">
                      <th className="pb-3 font-medium">Nama</th>
                      <th className="pb-3 font-medium">No KP</th>
                      <th className="pb-3 font-medium">Jawatan</th>
                      <th className="pb-3 font-medium">Kategori</th>
                      <th className="pb-3 font-medium">Bahagian</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.slice(0, 10).map((row, i) => (
                      <tr key={i} className="border-b last:border-0">
                        <td className="py-2">{row.nama}</td>
                        <td className="py-2">{row.no_kp}</td>
                        <td className="py-2">{row.jawatan || '-'}</td>
                        <td className="py-2"><Badge variant="info">{row.kategori || 'guru'}</Badge></td>
                        <td className="py-2">{row.bahagian || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {preview.length > 10 && <p className="text-xs text-gray-400 mt-2">...dan {preview.length - 10} lagi</p>}
              </div>
              <Button onClick={handleImport} disabled={importing}>
                {importing ? 'Mengimport...' : `Import ${preview.length} Rekod`}
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
