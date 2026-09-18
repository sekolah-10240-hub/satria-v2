'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Save, Trash2 } from 'lucide-react';
import { Header } from '@/components/layout/sidebar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { deleteCalendarEntry, getCalendar, saveCalendarEntry, type CalendarEntry } from '@/lib/reminder-api';

const TYPES = [
  ['working_day', 'Hari bekerja', true], ['non_working_day', 'Hari tidak bekerja', false],
  ['public_holiday', 'Cuti umum', false], ['school_holiday', 'Cuti sekolah', false],
  ['special_holiday', 'Cuti khas', false], ['event_day', 'Hari kejadian/program', true], ['other', 'Lain-lain', false],
] as const;
const MONTHS = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];

function isoDate(year: number, month: number, day: number) { return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`; }

export default function CalendarPage() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [entries, setEntries] = useState<CalendarEntry[]>([]);
  const [selected, setSelected] = useState<CalendarEntry | null>(null);
  const [form, setForm] = useState({ calendar_date: '', day_type: 'working_day', is_working_day: true, description: '' });
  const [message, setMessage] = useState('');

  const load = () => getCalendar(year).then((data) => setEntries(data.calendar)).catch((error) => setMessage(error.message));
  useEffect(() => { void load(); }, [year]);
  const byDate = useMemo(() => new Map(entries.map((entry) => [entry.calendar_date, entry])), [entries]);

  const selectDate = (date: string) => {
    const existing = byDate.get(date);
    setSelected(existing || null);
    setForm(existing ? { calendar_date: existing.calendar_date, day_type: existing.day_type, is_working_day: existing.is_working_day, description: existing.description || '' } : { calendar_date: date, day_type: 'working_day', is_working_day: new Date(`${date}T00:00:00Z`).getUTCDay() >= 1 && new Date(`${date}T00:00:00Z`).getUTCDay() <= 5, description: '' });
    setMessage('');
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    try { await saveCalendarEntry(form); setMessage('Tarikh berjaya disimpan.'); await load(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Gagal menyimpan tarikh.'); }
  };
  const remove = async () => { if (!form.calendar_date || !confirm('Padam tetapan tarikh ini?')) return; await deleteCalendarEntry(form.calendar_date); setSelected(null); setMessage('Tetapan tarikh dipadam.'); await load(); };

  return <div><Header title="Pengurusan Takwim" subtitle="Takwim tahunan dan pengecualian hari bekerja" /><div className="p-4 lg:p-8 space-y-6">
    <div className="flex items-center justify-between"><Button variant="outline" size="sm" onClick={() => setYear((value) => value - 1)}><ChevronLeft className="h-4 w-4" /></Button><h2 className="text-xl font-semibold">TAKWIM {year}</h2><Button variant="outline" size="sm" onClick={() => setYear((value) => value + 1)}><ChevronRight className="h-4 w-4" /></Button></div>
    <div className="grid gap-4 xl:grid-cols-3">{MONTHS.map((month, monthIndex) => { const days = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate(); const first = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay(); return <Card key={month}><CardHeader className="pb-2"><CardTitle className="text-base flex items-center gap-2"><CalendarDays className="h-4 w-4" />{month}</CardTitle></CardHeader><CardContent><div className="grid grid-cols-7 gap-1 text-center text-[10px] text-gray-400 mb-1">{['A', 'I', 'S', 'R', 'K', 'J', 'S'].map((day, index) => <span key={`${day}-${index}`}>{day}</span>)}</div><div className="grid grid-cols-7 gap-1">{Array.from({ length: first }).map((_, index) => <span key={`empty-${index}`} />)}{Array.from({ length: days }, (_, index) => { const date = isoDate(year, monthIndex, index + 1); const entry = byDate.get(date); const working = entry ? entry.is_working_day : new Date(`${date}T00:00:00Z`).getUTCDay() >= 1 && new Date(`${date}T00:00:00Z`).getUTCDay() <= 5; return <button type="button" key={date} onClick={() => selectDate(date)} className={`h-8 rounded text-xs ${working ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'} ${entry?.day_type === 'public_holiday' ? 'ring-2 ring-blue-400' : ''}`}>{index + 1}</button>; })}</div></CardContent></Card>; })}</div>
    <Card><CardHeader><CardTitle>Edit Tarikh</CardTitle></CardHeader><CardContent><form onSubmit={save} className="grid gap-4 md:grid-cols-2"><div><label className="text-sm font-medium">Tarikh</label><Input type="date" value={form.calendar_date} onChange={(e) => selectDate(e.target.value)} required /></div><div><label className="text-sm font-medium">Jenis</label><select value={form.day_type} onChange={(e) => { const type = TYPES.find((item) => item[0] === e.target.value); setForm({ ...form, day_type: e.target.value, is_working_day: type?.[2] ?? false }); }} className="mt-1 flex h-10 w-full rounded-lg border px-3 text-sm">{TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div><div><label className="text-sm font-medium">Catatan</label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Contoh: Hari Malaysia" /></div><label className="flex items-center gap-2 text-sm md:items-end"><input type="checkbox" checked={form.is_working_day} onChange={(e) => setForm({ ...form, is_working_day: e.target.checked })} /> Hari bekerja dan reminder aktif</label><div className="flex gap-2 md:col-span-2"><Button type="submit"><Save className="h-4 w-4" /> Simpan</Button>{selected && <Button type="button" variant="outline" onClick={remove}><Trash2 className="h-4 w-4" /> Padam override</Button>}</div></form>{message && <p className="mt-4 rounded-lg border border-primary/20 bg-primary-50 p-3 text-sm">{message}</p>}</CardContent></Card>
  </div></div>;
}