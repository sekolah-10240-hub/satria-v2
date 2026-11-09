'use client';

import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { deleteAdminLeave, getAdminLeaveRecords, saveAdminLeave, updateAdminLeave } from '@/lib/leave-api';
import { getAdminUser } from '@/lib/auth';
import { LEAVE_LABELS } from '@/lib/utils';
import type { LeaveRecord } from '@/types';

type GroupLeaveType = 'cuti_guru_sahaja' | 'cuti_peristiwa_ppd';
type LeaveScope = 'guru' | 'akp' | 'pentadbir';
type GroupLeave = LeaveRecord & { leave_group_id: string };

const GROUPS: { value: LeaveScope; label: string }[] = [
  { value: 'guru', label: 'Guru' },
  { value: 'akp', label: 'AKP' },
  { value: 'pentadbir', label: 'Pengetua/Guru Besar' },
];
const EMPTY = {
  jenis: 'cuti_peristiwa_ppd' as GroupLeaveType,
  tarikh_mula: '',
  tarikh_tamat: '',
  sebab: '',
};

function showDate(value: string) {
  return value.split('-').reverse().join('/');
}

export function GroupLeaveManager() {
  const [records, setRecords] = useState<GroupLeave[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [scope, setScope] = useState<LeaveScope[]>(['guru', 'akp', 'pentadbir']);
  const [editing, setEditing] = useState<GroupLeave | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const canManage = ['system_admin', 'admin'].includes(getAdminUser()?.role || '');

  const load = useCallback(async () => {
    const response = await getAdminLeaveRecords();
    const seen = new Set<string>();
    const groups = (response.data as LeaveRecord[])
      .filter((record): record is GroupLeave => Boolean(record.leave_group_id))
      .filter((record) => {
        if (seen.has(record.leave_group_id)) return false;
        seen.add(record.leave_group_id);
        return true;
      })
      .sort((a, b) => a.tarikh_mula.localeCompare(b.tarikh_mula));
    setRecords(groups);
  }, []);

  useEffect(() => {
    load().catch((error) => setMessage(error instanceof Error ? error.message : 'Gagal memuatkan cuti PPD.'));
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setForm(EMPTY);
    setScope(['guru', 'akp', 'pentadbir']);
    setMessage('');
    setShowForm(true);
  };

  const openEdit = (record: GroupLeave) => {
    setEditing(record);
    setForm({
      jenis: record.jenis as GroupLeaveType,
      tarikh_mula: record.tarikh_mula,
      tarikh_tamat: record.tarikh_tamat,
      sebab: record.sebab || '',
    });
    setScope(record.leave_scope || ['guru']);
    setMessage('');
    setShowForm(true);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const selectedScope = form.jenis === 'cuti_guru_sahaja' ? ['guru'] : scope;
      if (!selectedScope.length) throw new Error('Pilih sekurang-kurangnya satu kumpulan warga sekolah.');
      const payload = {
        ...form,
        leave_scope: selectedScope,
        ...(editing ? { leave_group_id: editing.leave_group_id } : {}),
      };
      if (editing) await updateAdminLeave(editing.id, payload);
      else await saveAdminLeave(payload);
      await load();
      setShowForm(false);
      setEditing(null);
      setForm(EMPTY);
      setMessage('Cuti PPD berjaya disimpan.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Gagal menyimpan cuti PPD.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (record: GroupLeave) => {
    if (!confirm(`Padam ${LEAVE_LABELS[record.jenis]} ${showDate(record.tarikh_mula)} hingga ${showDate(record.tarikh_tamat)}?`)) return;
    try {
      await deleteAdminLeave(record.id, record.leave_group_id);
      await load();
      setMessage('Cuti PPD dipadam.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Gagal memadam cuti PPD.');
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <div>
          <CardTitle>Cuti Khas PPD</CardTitle>
          <p className="mt-2 text-sm text-gray-600">Cuti Guru Sahaja dan Cuti Peristiwa PPD. Rekod ini berasingan daripada cuti Kementerian/negeri dan cuti individu.</p>
        </div>
        {canManage && <Button type="button" size="sm" onClick={openNew}><Plus className="h-4 w-4" /> Tambah Cuti PPD</Button>}
      </CardHeader>
      <CardContent className="space-y-4">
        {!canManage && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Penetapan cuti PPD hanya boleh dibuat oleh Admin Sistem.</p>}
        {showForm && canManage && (
          <form onSubmit={save} className="grid gap-4 rounded-lg border p-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <label className="text-sm font-medium">Jenis cuti PPD</label>
              <select
                value={form.jenis}
                onChange={(event) => {
                  const jenis = event.target.value as GroupLeaveType;
                  setForm((current) => ({ ...current, jenis }));
                  if (jenis === 'cuti_guru_sahaja') setScope(['guru']);
                  else setScope(['guru', 'akp', 'pentadbir']);
                }}
                className="mt-1 flex h-10 w-full rounded-lg border px-3 text-sm"
              >
                <option value="cuti_guru_sahaja">Cuti Guru Sahaja</option>
                <option value="cuti_peristiwa_ppd">Cuti Peristiwa PPD</option>
              </select>
            </div>
            <div><label className="text-sm font-medium">Tarikh mula</label><Input type="date" value={form.tarikh_mula} onChange={(event) => setForm({ ...form, tarikh_mula: event.target.value })} required /></div>
            <div><label className="text-sm font-medium">Tarikh tamat</label><Input type="date" value={form.tarikh_tamat} min={form.tarikh_mula} onChange={(event) => setForm({ ...form, tarikh_tamat: event.target.value })} required /></div>
            <div className="md:col-span-2">
              <span className="text-sm font-medium">Kumpulan terlibat</span>
              <div className="mt-2 flex flex-wrap gap-4">
                {GROUPS.map((group) => (
                  <label key={group.value} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={scope.includes(group.value)}
                      disabled={form.jenis === 'cuti_guru_sahaja' && group.value !== 'guru'}
                      onChange={(event) => setScope((current) => event.target.checked
                        ? [...current, group.value]
                        : current.filter((value) => value !== group.value))}
                    />
                    {group.label}
                  </label>
                ))}
              </div>
            </div>
            <div className="md:col-span-2"><label className="text-sm font-medium">Catatan (pilihan)</label><Input value={form.sebab} onChange={(event) => setForm({ ...form, sebab: event.target.value })} placeholder="Contoh: Kelulusan PPD / nombor surat" /></div>
            <div className="flex gap-2 md:col-span-2">
              <Button type="submit" disabled={saving}>{saving ? 'Menyimpan…' : editing ? 'Kemaskini' : 'Simpan Cuti PPD'}</Button>
              <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Batal</Button>
            </div>
          </form>
        )}
        {records.length === 0 ? <p className="text-sm text-gray-500">Belum ada cuti PPD direkodkan.</p> : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50"><tr><th className="p-3">Jenis cuti</th><th className="p-3">Tarikh</th><th className="p-3">Kumpulan</th><th className="p-3">Catatan</th>{canManage && <th className="p-3 text-right">Tindakan</th>}</tr></thead>
              <tbody>{records.map((record) => (
                <tr key={record.leave_group_id} className="border-t">
                  <td className="p-3 font-medium">{LEAVE_LABELS[record.jenis]}</td>
                  <td className="p-3 whitespace-nowrap">{showDate(record.tarikh_mula)} – {showDate(record.tarikh_tamat)}</td>
                  <td className="p-3">{(record.leave_scope || []).map((value) => GROUPS.find((group) => group.value === value)?.label || value).join(', ')}</td>
                  <td className="p-3">{record.sebab || '—'}</td>
                  {canManage && <td className="p-3 text-right whitespace-nowrap"><Button type="button" size="sm" variant="outline" onClick={() => openEdit(record)}><Pencil className="h-4 w-4" /> Edit</Button>{' '}<Button type="button" size="sm" variant="outline" onClick={() => remove(record)}><Trash2 className="h-4 w-4" /> Padam</Button></td>}
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        {message && <p className="rounded-lg border border-primary/20 bg-primary-50 p-3 text-sm">{message}</p>}
      </CardContent>
    </Card>
  );
}
