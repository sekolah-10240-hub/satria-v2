'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Header } from '@/components/layout/sidebar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { adminRequest, adminRequestBlob } from '@/lib/account-requests-api';
import { formatDateTime } from '@/lib/utils';
import type { EmergencyRequest } from '@/types';
import { AlertTriangle, Check, ChevronLeft, ChevronRight, RefreshCw, X } from 'lucide-react';

const PAGE_SIZE = 50;
type RequestFilter = 'all' | EmergencyRequest['status'];

const STATUS_LABELS: Record<EmergencyRequest['status'], string> = {
  menunggu_pengesahan: 'Menunggu pengesahan',
  diluluskan: 'Diluluskan',
  ditolak: 'Ditolak',
};

const STATUS_VARIANTS: Record<EmergencyRequest['status'], 'warning' | 'success' | 'danger'> = {
  menunggu_pengesahan: 'warning',
  diluluskan: 'success',
  ditolak: 'danger',
};
const PUNCH_LABELS: Record<NonNullable<EmergencyRequest['punch_type']>, string> = {
  masuk_sekolah: 'Punch Masuk',
  keluar_sekolah: 'Punch Keluar',
};

function hasValidPunchType(value: EmergencyRequest['punch_type']): value is NonNullable<EmergencyRequest['punch_type']> {
  return value === 'masuk_sekolah' || value === 'keluar_sekolah';
}

export default function EmergencyRequestsPage() {
  const [requests, setRequests] = useState<EmergencyRequest[]>([]);
  const [filter, setFilter] = useState<RequestFilter>('menunggu_pengesahan');
  const [offset, setOffset] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savingPunchId, setSavingPunchId] = useState<string | null>(null);
  const [punchTypeSelections, setPunchTypeSelections] = useState<Record<string, NonNullable<EmergencyRequest['punch_type']>>>({});
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionNote, setRejectionNote] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selfieUrls, setSelfieUrls] = useState<Record<string, string>>({});
  const [loadingSelfieId, setLoadingSelfieId] = useState<string | null>(null);
  const selfieObjectUrls = useRef(new Set<string>());

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ action: 'emergency-requests', offset: String(offset) });
      if (filter !== 'all') params.set('status', filter);
      const result = await adminRequest<{ data: EmergencyRequest[] }>(`/api/admin/users?${params}`);
      setRequests(result.data);
      setPunchTypeSelections({});
      setHasNextPage(result.data.length === PAGE_SIZE);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Permohonan kecemasan gagal dimuatkan.');
    } finally {
      setLoading(false);
    }
  }, [filter, offset]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  useEffect(() => () => {
    selfieObjectUrls.current.forEach(url => URL.revokeObjectURL(url));
  }, []);

  async function showSelfie(request: EmergencyRequest) {
    if (selfieUrls[request.id]) return;
    setLoadingSelfieId(request.id);
    setError('');
    try {
      const params = new URLSearchParams({ action: 'emergency-selfie', id: request.id });
      const blob = await adminRequestBlob(`/api/admin/users?${params}`);
      const url = URL.createObjectURL(blob);
      selfieObjectUrls.current.add(url);
      setSelfieUrls(current => ({ ...current, [request.id]: url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Selfie gagal dimuatkan.');
    } finally {
      setLoadingSelfieId(null);
    }
  }

  async function decide(request: EmergencyRequest, decision: 'diluluskan' | 'ditolak') {
    const note = rejectionNote.trim();
    if (decision === 'diluluskan' && !hasValidPunchType(request.punch_type)) {
      setError('Permohonan ini tiada jenis punch yang sah dan tidak boleh diluluskan.');
      return;
    }
    if (decision === 'ditolak' && !note) {
      setError('Sila nyatakan sebab penolakan.');
      return;
    }

    setSavingId(request.id);
    setError('');
    try {
      await adminRequest('/api/admin/users?action=emergency-requests', {
        id: request.id,
        decision,
        ...(decision === 'ditolak' ? { note } : {}),
      });
      setNotice(decision === 'diluluskan'
        ? `${PUNCH_LABELS[request.punch_type!]} diluluskan dan direkodkan dalam kehadiran.`
        : 'Permohonan kecemasan ditolak.');
      setRejectingId(null);
      setRejectionNote('');
      await loadRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Keputusan permohonan gagal disimpan.');
    } finally {
      setSavingId(null);
    }
  }

  async function updatePunchType(request: EmergencyRequest) {
    const punchType = punchTypeSelections[request.id] ?? request.punch_type;
    if (!hasValidPunchType(punchType) || punchType === request.punch_type) return;

    setSavingPunchId(request.id);
    setError('');
    try {
      const result = await adminRequest<{ data: Pick<EmergencyRequest, 'id' | 'status' | 'punch_type'> }>(
        '/api/admin/users?action=emergency-requests',
        { id: request.id, operation: 'update-punch-type', punch_type: punchType },
      );
      setRequests(current => current.map(item => (
        item.id === request.id ? { ...item, punch_type: result.data.punch_type } : item
      )));
      setPunchTypeSelections(current => {
        const next = { ...current };
        delete next[request.id];
        return next;
      });
      setNotice(`Jenis punch permohonan dikemaskini kepada ${PUNCH_LABELS[result.data.punch_type!]}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Jenis punch permohonan gagal dikemaskini.');
    } finally {
      setSavingPunchId(null);
    }
  }

  function changeFilter(value: RequestFilter) {
    setFilter(value);
    setOffset(0);
  }

  return (
    <div>
      <Header title="Permohonan Kecemasan" subtitle="Semak dan urus permohonan kecemasan kakitangan." />
      <div className="space-y-6 p-4 lg:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm font-medium">
            Status permohonan
            <select
              aria-label="Tapis status permohonan"
              className="h-10 rounded-lg border bg-white px-3"
              value={filter}
              onChange={event => changeFilter(event.target.value as RequestFilter)}
            >
              <option value="menunggu_pengesahan">Menunggu pengesahan</option>
              <option value="diluluskan">Diluluskan</option>
              <option value="ditolak">Ditolak</option>
              <option value="all">Semua</option>
            </select>
          </label>
          <Button variant="outline" size="sm" onClick={() => void loadRequests()} disabled={loading}>
            <RefreshCw className="h-4 w-4" /> Muat semula
          </Button>
        </div>

        {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{error}</p>}
        {notice && <p role="status" className="rounded-lg bg-green-50 p-4 text-sm text-green-800">{notice}</p>}

        <Card>
          <CardContent className="p-0">
            {loading ? (
              <div role="status" className="py-12 text-center text-sm text-gray-500">Memuatkan permohonan...</div>
            ) : requests.length === 0 ? (
              <div className="py-12 text-center text-sm text-gray-500">
                Tiada permohonan {filter === 'all' ? '' : `berstatus ${STATUS_LABELS[filter] || ''}`}.
              </div>
            ) : (
              <div className="divide-y">
                {requests.map(request => {
                  const isRejecting = rejectingId === request.id;
                  const isSaving = savingId === request.id;
                  const isSavingPunch = savingPunchId === request.id;
                  const selectedPunchType = punchTypeSelections[request.id] ?? request.punch_type;
                  const hasUnsavedPunchChange = selectedPunchType !== request.punch_type;
                  return (
                    <article key={request.id} className="space-y-4 p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h2 className="font-semibold text-gray-900">{request.users?.nama || 'Pengguna tidak diketahui'}</h2>
                          <p className="text-sm text-gray-500">
                            {[request.users?.jawatan, request.users?.no_kp].filter(Boolean).join(' · ') || 'Butiran pengguna tiada'}
                          </p>
                          <p className="mt-1 text-xs text-gray-500">
                            {Number.isFinite(Date.parse(request.created_at)) ? formatDateTime(request.created_at) : 'Tarikh tidak tersedia'}
                          </p>
                          <p className="mt-1 text-sm font-medium text-gray-700">
                            Jenis punch: {hasValidPunchType(request.punch_type) ? PUNCH_LABELS[request.punch_type] : 'Tidak dinyatakan / tidak sah'}
                          </p>
                        </div>
                        <Badge variant={STATUS_VARIANTS[request.status]}>{STATUS_LABELS[request.status]}</Badge>
                      </div>

                      <div className="rounded-lg bg-gray-50 p-4">
                        <div className="mb-2 flex items-center gap-2 text-sm font-medium text-gray-700">
                          <AlertTriangle className="h-4 w-4" /> Sebab permohonan
                        </div>
                        <p className="whitespace-pre-wrap text-sm text-gray-700">{request.sebab}</p>
                      </div>

                      {request.selfie_available ? (
                        <div className="space-y-2">
                          <Button variant="outline" size="sm" onClick={() => void showSelfie(request)} disabled={loadingSelfieId === request.id}>
                            {loadingSelfieId === request.id ? 'Memuatkan selfie...' : 'Lihat selfie'}
                          </Button>
                          {selfieUrls[request.id] && (
                            <img className="max-h-80 rounded-lg" src={selfieUrls[request.id]} alt={`Selfie ${request.users?.nama || 'guru'}`} />
                          )}
                        </div>
                      ) : request.selfie_url ? (
                        <a className="text-sm font-medium text-primary underline" href={request.selfie_url} target="_blank" rel="noreferrer">
                          Lihat gambar sokongan
                        </a>
                      ) : <p className="text-sm text-gray-500">Selfie tidak tersedia.</p>}

                      {request.ulasan_admin && (
                        <p className="text-sm text-gray-600"><span className="font-medium">Ulasan admin:</span> {request.ulasan_admin}</p>
                      )}

                      {request.status === 'menunggu_pengesahan' && (
                        <div className="space-y-3">
                          {hasValidPunchType(request.punch_type) && (
                            <div className="flex flex-wrap items-end gap-2">
                              <label htmlFor={`punch-type-${request.id}`} className="text-sm font-medium">
                                Jenis punch permohonan
                                <select
                                  id={`punch-type-${request.id}`}
                                  aria-label={`Jenis punch permohonan ${request.users?.nama || ''}`}
                                  className="mt-1 block h-10 rounded-lg border bg-white px-3"
                                  value={selectedPunchType}
                                  onChange={event => setPunchTypeSelections(current => ({
                                    ...current,
                                    [request.id]: event.target.value as NonNullable<EmergencyRequest['punch_type']>,
                                  }))}
                                  disabled={isSavingPunch || isSaving}
                                >
                                  <option value="masuk_sekolah">Punch Masuk</option>
                                  <option value="keluar_sekolah">Punch Keluar</option>
                                </select>
                              </label>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => void updatePunchType(request)}
                                disabled={isSavingPunch || isSaving || selectedPunchType === request.punch_type}
                              >
                                {isSavingPunch ? 'Menyimpan...' : 'Simpan jenis punch'}
                              </Button>
                            </div>
                          )}
                          {isRejecting && (
                            <div>
                              <label htmlFor={`rejection-note-${request.id}`} className="mb-1 block text-sm font-medium">
                                Sebab penolakan
                              </label>
                              <textarea
                                id={`rejection-note-${request.id}`}
                                maxLength={1000}
                                rows={3}
                                value={rejectionNote}
                                onChange={event => setRejectionNote(event.target.value)}
                                placeholder="Nyatakan sebab penolakan (wajib)."
                                disabled={isSaving}
                                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm disabled:bg-gray-100"
                              />
                            </div>
                          )}
                          <div className="flex flex-wrap gap-2">
                            {!isRejecting ? (
                              <>
                                <Button size="sm" onClick={() => void decide(request, 'diluluskan')} disabled={isSaving || isSavingPunch || hasUnsavedPunchChange || !hasValidPunchType(request.punch_type)}>
                                  <Check className="h-4 w-4" /> Luluskan
                                </Button>
                                <Button size="sm" variant="destructive" onClick={() => { setError(''); setRejectingId(request.id); }} disabled={isSaving || isSavingPunch}>
                                  <X className="h-4 w-4" /> Tolak
                                </Button>
                              </>
                            ) : (
                              <>
                                <Button size="sm" variant="destructive" onClick={() => void decide(request, 'ditolak')} disabled={isSaving || isSavingPunch}>
                                  <X className="h-4 w-4" /> {isSaving ? 'Menyimpan...' : 'Sahkan penolakan'}
                                </Button>
                                <Button size="sm" variant="outline" onClick={() => { setRejectingId(null); setRejectionNote(''); }} disabled={isSaving}>
                                  Batal
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex items-center justify-between">
          <Button variant="outline" size="sm" onClick={() => setOffset(value => Math.max(0, value - PAGE_SIZE))} disabled={loading || offset === 0}>
            <ChevronLeft className="h-4 w-4" /> Sebelumnya
          </Button>
          <span className="text-sm text-gray-500">Halaman {Math.floor(offset / PAGE_SIZE) + 1}</span>
          <Button variant="outline" size="sm" onClick={() => setOffset(value => value + PAGE_SIZE)} disabled={loading || !hasNextPage}>
            Seterusnya <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
