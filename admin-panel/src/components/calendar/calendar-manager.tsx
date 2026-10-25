'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Download, Save, Trash2, Upload } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { parseHolidayImport, type ImportRow } from '@/lib/calendar-import';
import { deleteCalendarEntry, importCalendarBulk, getCalendar, saveCalendarEntry, type CalendarEntry } from '@/lib/reminder-api';

export const HOLIDAY_TYPES = [
  'Cuti Tahun Baru', 'Hari Keputeraan YDPB Negeri Sembilan', 'Israk dan Mikraj', 'Hari Thaipusam',
  'Hari Wilayah Persekutuan', 'Cuti Tahun Baru Cina', 'Cuti Nuzul Al-Quran', 'Cuti Hari Raya Aidilfitri',
  'Cuti Hari Keputeraan Sultan Johor', 'Hari Jadi Yang di-Pertua Negeri Sabah', 'Good Friday',
  'Cuti Hari Keputeraan Sultan Terengganu', 'Hari Pekerja', 'Cuti Hari Keputeraan Raja Perlis',
  'Cuti Hari Raya Aidiladha', 'Pesta Kaamatan', 'Hari Wesak', 'Hari Gawai',
  'Cuti Hari Keputeraan YDP Agong', 'Awal Muharram', 'Cuti Hari Keputeraan Sultan Kedah',
  'Hari Jadi Yang di-Pertua Negeri Pulau Pinang', 'Hari Sarawak', 'Hari Jadi Yang di-Pertua Negeri Melaka',
  'Maulidur Rasul', 'Hari Kebangsaan', 'Hari Malaysia', 'Cuti Hari Keputeraan Sultan Kelantan',
  'Hari Jadi Yang di-Pertua Negeri Sarawak', 'Cuti Hari Keputeraan Sultan Perak',
  'Cuti Hari Keputeraan Sultan Selangor', 'Hari Natal', 'Hari Krismas',
  'Cuti Penggal 1', 'Cuti Penggal 2', 'Cuti Penggal 3', 'Cuti Pertengahan Tahun 1', 'Cuti Akhir Tahun',
];
const ACTIVITY = 'Hari Aktiviti (Sabtu/Ahad bekerja)';
const OTHER = 'Lain-lain';
const MONTHS = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];

function isoDate(year: number, month: number, day: number) { return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`; }
function weekday(date: string) { return new Date(`${date}T00:00:00Z`).getUTCDay(); }

type Props = { national: boolean };
type HolidayRange = { start: string; end: string; entry: CalendarEntry };

function nextDay(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

// Hari berturutan dengan jenis, catatan dan skop yang sama dikira satu cuti.
function groupRanges(entries: CalendarEntry[]): HolidayRange[] {
  const sorted = [...entries].sort((a, b) => a.calendar_date.localeCompare(b.calendar_date));
  const ranges: HolidayRange[] = [];
  for (const entry of sorted) {
    const last = ranges[ranges.length - 1];
    const same = last && last.entry.school_id === entry.school_id && last.entry.is_working_day === entry.is_working_day
      && (last.entry.holiday_type || '') === (entry.holiday_type || '') && (last.entry.description || '') === (entry.description || '')
      && nextDay(last.end) === entry.calendar_date;
    if (same) last.end = entry.calendar_date;
    else ranges.push({ start: entry.calendar_date, end: entry.calendar_date, entry });
  }
  return ranges;
}

export function CalendarManager({ national }: Props) {
  const [year, setYear] = useState(new Date().getFullYear());
  const [entries, setEntries] = useState<CalendarEntry[]>([]);
  const [selected, setSelected] = useState<CalendarEntry | null>(null);
  const [form, setForm] = useState({ calendar_date: '', end_date: '', holiday_type: HOLIDAY_TYPES[0], description: '' });
  const [message, setMessage] = useState('');
  const [importRows, setImportRows] = useState<ImportRow[]>([]);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const [editingRange, setEditingRange] = useState<{ start: string; end: string } | null>(null);

  const load = () => getCalendar(year).then((data) => setEntries(data.calendar)).catch((error) => setMessage(error.message));
  useEffect(() => { void load(); }, [year]);

  // Entri sekolah mengatasi entri Kementerian pada tarikh yang sama.
  const byDate = useMemo(() => {
    const map = new Map<string, CalendarEntry>();
    for (const entry of entries) {
      const current = map.get(entry.calendar_date);
      if (!current || (entry.school_id && !current.school_id)) map.set(entry.calendar_date, entry);
    }
    return map;
  }, [entries]);

  const ranges = useMemo(() => groupRanges(entries), [entries]);
  const isReadOnly = (entry: CalendarEntry | null) => !national && !!entry && !entry.school_id;
  const isActivity = form.holiday_type === ACTIVITY;

  const selectDate = (date: string) => {
    const existing = byDate.get(date) || null;
    setSelected(existing);
    setEditingRange(null);
    setForm({
      calendar_date: date,
      end_date: '',
      holiday_type: existing ? (existing.is_working_day ? ACTIVITY : (existing.holiday_type || OTHER)) : HOLIDAY_TYPES[0],
      description: existing?.description || '',
    });
    setMessage('');
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isReadOnly(selected)) { setMessage('Cuti Kementerian hanya boleh diubah oleh super admin.'); return; }
    try {
      if (editingRange && (editingRange.start !== form.calendar_date || editingRange.end !== (form.end_date || form.calendar_date))) {
        await deleteCalendarEntry(editingRange.start, editingRange.end);
      }
      await saveCalendarEntry({
        calendar_date: form.calendar_date,
        end_date: form.end_date || undefined,
        holiday_type: isActivity ? null : form.holiday_type,
        description: form.description,
        day_type: isActivity ? 'event_day' : (national ? 'public_holiday' : 'school_holiday'),
        is_working_day: isActivity,
      });
      setMessage('Tarikh berjaya disimpan.');
      setEditingRange(null);
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Gagal menyimpan tarikh.'); }
  };

  const editRange = (range: HolidayRange) => {
    const { entry } = range;
    setSelected(entry);
    setEditingRange({ start: range.start, end: range.end });
    setForm({
      calendar_date: range.start,
      end_date: range.end === range.start ? '' : range.end,
      holiday_type: entry.is_working_day ? ACTIVITY : (entry.holiday_type || OTHER),
      description: entry.description || '',
    });
    setMessage(`Mengedit cuti ${range.start}${range.end !== range.start ? ` hingga ${range.end}` : ''}. Ubah butiran kemudian tekan Simpan.`);
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  };

  const removeRange = async (range: HolidayRange) => {
    if (!confirm(`Padam cuti ${range.start}${range.end !== range.start ? ` hingga ${range.end}` : ''}?`)) return;
    try {
      await deleteCalendarEntry(range.start, range.end);
      setSelected(null);
      setEditingRange(null);
      setMessage('Cuti dipadam.');
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Gagal memadam cuti.'); }
  };

  const remove = async () => {
    if (!form.calendar_date || isReadOnly(selected) || !confirm('Padam tetapan tarikh ini?')) return;
    await deleteCalendarEntry(form.calendar_date, form.end_date || undefined);
    setSelected(null);
    setMessage('Tetapan tarikh dipadam.');
    await load();
  };

  const onImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const result = parseHolidayImport(await file.text(), [...HOLIDAY_TYPES, OTHER]);
    setImportRows(result.rows);
    setImportErrors(result.errors);
    setMessage('');
  };

  const confirmImport = async () => {
    setImporting(true);
    try {
      const result = await importCalendarBulk(importRows.map((row) => ({ start: row.start, end: row.end, holiday_type: row.holiday_type, description: row.description, is_working_day: row.is_working_day })));
      setMessage(`Import berjaya: ${result.rows} baris (${result.days} hari).`);
      setImportRows([]);
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Import gagal.'); }
    finally { setImporting(false); }
  };

  const cellClass = (date: string) => {
    const entry = byDate.get(date);
    if (entry) {
      if (entry.is_working_day) return 'bg-blue-100 text-blue-800';
      return entry.school_id ? 'bg-orange-200 text-orange-900' : 'bg-red-200 text-red-800';
    }
    const dow = weekday(date);
    return dow === 0 || dow === 6 ? 'bg-gray-200 text-gray-600' : 'bg-green-100 text-green-800';
  };

  return <div className="p-4 lg:p-8 space-y-6">
    <p className="text-sm text-gray-600">
      {national
        ? 'Tetapkan cuti Kementerian Pendidikan Malaysia untuk semua sekolah.'
        : 'Cuti Kementerian (merah) ditetapkan oleh super admin. Anda boleh menambah cuti sekolah (jingga) atau hari aktiviti (biru).'}
      {' '}Ahad ialah cuti hujung minggu; Sabtu dikira cuti kecuali ditetapkan sebagai hari aktiviti.
    </p>
    <div className="flex items-center justify-between"><Button variant="outline" size="sm" onClick={() => setYear((value) => value - 1)}><ChevronLeft className="h-4 w-4" /></Button><h2 className="text-xl font-semibold">TAKWIM {year}</h2><Button variant="outline" size="sm" onClick={() => setYear((value) => value + 1)}><ChevronRight className="h-4 w-4" /></Button></div>
    <div className="grid gap-4 xl:grid-cols-3">{MONTHS.map((month, monthIndex) => {
      const days = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
      const first = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
      return <Card key={month}><CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><CalendarDays className="h-4 w-4" />{month}</CardTitle></CardHeader><CardContent>
        <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-gray-400 mb-1">{['A', 'I', 'S', 'R', 'K', 'J', 'S'].map((day, index) => <span key={`${day}-${index}`}>{day}</span>)}</div>
        <div className="grid grid-cols-7 gap-1">{Array.from({ length: first }).map((_, index) => <span key={`empty-${index}`} />)}
          {Array.from({ length: days }, (_, index) => {
            const date = isoDate(year, monthIndex, index + 1);
            return <button type="button" key={date} title={byDate.get(date)?.holiday_type || byDate.get(date)?.description || ''} onClick={() => selectDate(date)} className={`h-8 rounded text-xs ${cellClass(date)} ${form.calendar_date === date ? 'ring-2 ring-primary' : ''}`}>{index + 1}</button>;
          })}
        </div></CardContent></Card>;
    })}</div>
    {national && <Card><CardHeader><CardTitle>Import Cuti</CardTitle></CardHeader><CardContent className="space-y-3">
      <p className="text-sm text-gray-600">Muat naik fail teks (.txt atau .csv) mengikut format contoh. Semak pratonton sebelum mengesahkan.</p>
      <div className="flex flex-wrap gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white"><Upload className="h-4 w-4" />Import Cuti<input type="file" accept=".txt,.csv,text/plain,text/csv" className="hidden" onChange={onImportFile} /></label>
        <a href="/format-import-cuti.txt" download="format-import-cuti.txt" className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium"><Download className="h-4 w-4" />Muat turun format contoh</a>
      </div>
      {importErrors.length > 0 && <ul className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{importErrors.slice(0, 20).map((error) => <li key={error}>{error}</li>)}{importErrors.length > 20 && <li>…dan {importErrors.length - 20} ralat lagi</li>}</ul>}
      {importRows.length > 0 && <div className="space-y-2">
        <p className="text-sm font-medium">{importRows.length} baris sedia diimport{importErrors.length > 0 ? ' (baris bermasalah dilangkau)' : ''}:</p>
        <div className="max-h-64 overflow-auto rounded-lg border"><table className="w-full text-left text-sm"><thead className="bg-gray-50"><tr><th className="p-2">Mula</th><th className="p-2">Akhir</th><th className="p-2">Jenis</th><th className="p-2">Catatan</th></tr></thead><tbody>{importRows.map((row) => <tr key={row.line} className="border-t"><td className="p-2">{row.start}</td><td className="p-2">{row.end}</td><td className="p-2">{row.holiday_type}</td><td className="p-2">{row.description}</td></tr>)}</tbody></table></div>
        <div className="flex gap-2"><Button type="button" onClick={confirmImport} disabled={importing}>{importing ? 'Mengimport…' : 'Sahkan import'}</Button><Button type="button" variant="outline" onClick={() => { setImportRows([]); setImportErrors([]); }}>Batal</Button></div>
      </div>}
    </CardContent></Card>}
    <Card><CardHeader><CardTitle>Senarai Cuti {year}</CardTitle></CardHeader><CardContent>
      {ranges.length === 0 ? <p className="text-sm text-gray-500">Belum ada cuti dimasukkan untuk tahun ini.</p> : <div className="max-h-96 overflow-auto rounded-lg border"><table className="w-full text-left text-sm">
        <thead className="sticky top-0 bg-gray-50"><tr><th className="p-2">Tarikh</th><th className="p-2">Jenis</th><th className="p-2">Catatan</th><th className="p-2">Skop</th><th className="p-2 text-right">Tindakan</th></tr></thead>
        <tbody>{ranges.map((range) => {
          const readOnly = isReadOnly(range.entry);
          return <tr key={`${range.start}-${range.entry.school_id || 'n'}`} className="border-t">
            <td className="p-2 whitespace-nowrap">{range.start}{range.end !== range.start ? ` → ${range.end}` : ''}</td>
            <td className="p-2">{range.entry.is_working_day ? ACTIVITY : (range.entry.holiday_type || '-')}</td>
            <td className="p-2">{range.entry.description || '-'}</td>
            <td className="p-2">{range.entry.school_id ? 'Sekolah' : 'Kementerian'}</td>
            <td className="p-2 text-right whitespace-nowrap">{readOnly ? <span className="text-xs text-gray-400">Super admin sahaja</span> : <>
              <Button type="button" variant="outline" size="sm" onClick={() => editRange(range)}>Edit</Button>{' '}
              <Button type="button" variant="outline" size="sm" onClick={() => removeRange(range)}><Trash2 className="h-4 w-4" /></Button>
            </>}</td>
          </tr>;
        })}</tbody>
      </table></div>}
    </CardContent></Card>
    <Card><CardHeader><CardTitle>{editingRange ? 'Edit Cuti' : national ? 'Tetapkan Cuti Kementerian' : 'Tetapkan Cuti Sekolah'}</CardTitle></CardHeader><CardContent>
      <form onSubmit={save} className="grid gap-4 md:grid-cols-2">
        <div><label className="text-sm font-medium">Tarikh mula</label><Input type="date" value={form.calendar_date} onChange={(e) => (editingRange ? setForm({ ...form, calendar_date: e.target.value }) : selectDate(e.target.value))} required /></div>
        <div><label className="text-sm font-medium">Tarikh akhir (kosongkan jika sehari)</label><Input type="date" value={form.end_date} min={form.calendar_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></div>
        <div><label className="text-sm font-medium">Jenis cuti</label><select value={form.holiday_type} onChange={(e) => setForm({ ...form, holiday_type: e.target.value })} className="mt-1 flex h-10 w-full rounded-lg border px-3 text-sm">
          {HOLIDAY_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
          <option value={OTHER}>{OTHER}</option>
          <option value={ACTIVITY}>{ACTIVITY}</option>
        </select></div>
        <div><label className="text-sm font-medium">Catatan</label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Contoh: Cuti peristiwa" /></div>
        {isReadOnly(selected) && <p className="md:col-span-2 text-sm text-red-700">Tarikh ini ialah cuti Kementerian dan tidak boleh diubah di sini.</p>}
        <div className="flex gap-2 md:col-span-2"><Button type="submit" disabled={isReadOnly(selected)}><Save className="h-4 w-4" /> Simpan</Button>{selected && !isReadOnly(selected) && <Button type="button" variant="outline" onClick={remove}><Trash2 className="h-4 w-4" /> Padam</Button>}{editingRange && <Button type="button" variant="outline" onClick={() => { setEditingRange(null); setMessage(''); }}>Batal edit</Button>}</div>
      </form>
      {message && <p className="mt-4 rounded-lg border border-primary/20 bg-primary-50 p-3 text-sm">{message}</p>}
    </CardContent></Card>
  </div>;
}
