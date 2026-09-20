'use client';

import { useEffect, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Button } from '@/components/ui/button';
import { adminRequest, type AccountRequest } from '@/lib/account-requests-api';

const labels = { pending: 'Menunggu semakan', approved: 'Diluluskan', rejected: 'Ditolak' };

export default function AccountRequestsPage() {
  const [status, setStatus] = useState<AccountRequest['status']>('pending');
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState<AccountRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState<AccountRequest | null>(null);
  const [note, setNote] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true); setError(''); setRows([]);
    adminRequest<{ data: AccountRequest[] }>(`/api/admin/account-requests?status=${status}&offset=${offset}`)
      .then(result => { if (active) setRows(result.data); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Gagal memuatkan permohonan.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status, offset, refresh]);

  async function review(decision: 'approved' | 'rejected') {
    if (!selected || saving) return;
    if (decision === 'rejected' && !note.trim()) { setError('Isi sebab penolakan dahulu.'); return; }
    if (!confirm(`${decision === 'approved' ? 'Luluskan akaun guru' : 'Tolak permohonan'} untuk ${selected.nama}?`)) return;
    setSaving(true); setError(''); setMessage('');
    try {
      await adminRequest('/api/admin/account-requests', { id: selected.id, decision, note });
      setMessage(decision === 'approved' ? 'Akaun guru diluluskan. Maklumkan kepada pemohon bahawa mereka boleh log masuk.' : 'Permohonan ditolak. Maklumkan keputusan kepada pemohon.');
      setSelected(null); setNote(''); setRefresh(value => value + 1);
    } catch (err) { setError(err instanceof Error ? err.message : 'Semakan gagal.'); }
    finally { setSaving(false); }
  }

  return <>
    <Header title="Permohonan Akaun" subtitle="Semak identiti pemohon sebelum meluluskan akaun guru baharu." />
    <main className="p-6 space-y-5">
      <div className="flex flex-wrap gap-3 items-center">
        <label htmlFor="request-status">Status</label>
        <select id="request-status" className="border rounded-lg p-2" value={status} disabled={saving}
          onChange={e => { setStatus(e.target.value as AccountRequest['status']); setOffset(0); setSelected(null); setMessage(''); }}>
          {Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <Button variant="outline" disabled={loading || saving} onClick={() => setRefresh(value => value + 1)}>Muat semula</Button>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}
      {message && <p role="status" className="rounded-lg bg-green-50 p-4 text-green-800">{message}</p>}
      {loading ? <p role="status">Memuatkan permohonan…</p> : !error && rows.length === 0 ? <p>Tiada permohonan pada halaman ini.</p> : null}
      {selected && <section aria-label="Semakan pemohon" className="border rounded-xl bg-white p-5 space-y-3">
        <h2 className="text-lg font-semibold">Semak: {selected.nama}</h2>
        <p>No. KP: {selected.no_kp} · Jawatan: {selected.jawatan || 'Tidak dinyatakan'}</p>
        <p>Telefon: {selected.telefon || '—'} · Emel: {selected.emel || '—'}</p>
        <p>Pastikan pemohon benar-benar guru yang berkenaan. Kelulusan mencipta akaun guru aktif; akaun sedia ada tidak ditulis semula.</p>
        <label className="block" htmlFor="review-note">Catatan semakan (wajib jika ditolak)</label>
        <textarea id="review-note" className="border rounded-lg p-3 w-full" maxLength={1000} rows={3} value={note} disabled={saving} onChange={e => setNote(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Button disabled={saving} onClick={() => review('approved')}>{saving ? 'Memproses…' : 'Sahkan & luluskan'}</Button>
          <Button variant="outline" disabled={saving} onClick={() => review('rejected')}>Tolak</Button>
          <Button variant="outline" disabled={saving} onClick={() => { setSelected(null); setNote(''); }}>Batal</Button>
        </div>
      </section>}
      {rows.length > 0 && <div className="overflow-x-auto border rounded-xl bg-white">
        <table className="w-full text-sm text-left">
          <thead><tr>{['Pemohon', 'Hubungan', 'Tarikh', 'Semakan'].map(label => <th key={label} className="p-4">{label}</th>)}</tr></thead>
          <tbody>{rows.map(row => <tr key={row.id} className="border-t">
            <td className="p-4"><strong>{row.nama}</strong><br />{row.no_kp}<br />{row.jawatan}</td>
            <td className="p-4">{row.telefon || '—'}<br />{row.emel || '—'}</td>
            <td className="p-4">{new Date(row.created_at).toLocaleString('ms-MY')}</td>
            <td className="p-4">{row.status === 'pending'
              ? <Button variant="outline" disabled={saving} onClick={() => { setSelected(row); setNote(''); setError(''); setMessage(''); }}>Semak</Button>
              : <>{labels[row.status]}<br />{row.reviewed_at && new Date(row.reviewed_at).toLocaleString('ms-MY')}<br />{row.review_note || '—'}</>}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      <div className="flex gap-3 items-center">
        <Button variant="outline" disabled={offset === 0 || loading || saving} onClick={() => { setOffset(value => Math.max(0, value - 50)); setSelected(null); }}>Sebelum</Button>
        <span>Halaman {Math.floor(offset / 50) + 1}</span>
        <Button variant="outline" disabled={rows.length < 50 || loading || saving} onClick={() => { setOffset(value => value + 50); setSelected(null); }}>Seterusnya</Button>
      </div>
    </main>
  </>;
}
