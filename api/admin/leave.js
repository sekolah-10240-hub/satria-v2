const { supabaseRequest, requireSchoolAdmin, isSchoolScopedAdmin, json, cors, handleError } = require('../_lib/supabase-admin');

const FIELDS = ['user_id', 'jenis', 'tarikh_mula', 'tarikh_tamat', 'sebab', 'status', 'leave_group_id', 'leave_scope'];
const GROUP_TYPES = new Set(['cuti_guru_sahaja', 'cuti_peristiwa_ppd']);
const GROUP_SCOPES = new Set(['guru', 'akp', 'pentadbir']);

function parseBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}

function cleanPayload(body, includeUser = true) {
  const payload = {};
  for (const field of FIELDS) {
    if (body[field] !== undefined && (includeUser || field !== 'user_id')) payload[field] = body[field];
  }
  return payload;
}

function canCreateGroupLeave(admin) {
  return admin.role === 'system_admin' || admin.role === 'admin';
}

async function getGroupRows(admin, body, schoolId) {
  if (!GROUP_TYPES.has(body.jenis)) return null;
  if (!canCreateGroupLeave(admin)) {
    throw Object.assign(new Error('Hanya Admin Sistem boleh menetapkan cuti kumpulan.'), { status: 403 });
  }

  let scopes = Array.isArray(body.leave_scope)
    ? [...new Set(body.leave_scope)].filter((scope) => GROUP_SCOPES.has(scope))
    : [];

  if (body.jenis === 'cuti_guru_sahaja' && scopes.some((scope) => scope !== 'guru')) {
    throw Object.assign(new Error('Cuti Guru Sahaja hanya boleh melibatkan Guru.'), { status: 400 });
  }
  if (body.jenis === 'cuti_guru_sahaja') scopes = ['guru'];
  if (!scopes.length) throw Object.assign(new Error('Pilih sekurang-kurangnya satu kumpulan warga sekolah.'), { status: 400 });
  if (!body.tarikh_mula || !body.tarikh_tamat) throw Object.assign(new Error('Maklumat cuti/tugas rasmi tidak lengkap.'), { status: 400 });
  if (body.tarikh_tamat < body.tarikh_mula) throw Object.assign(new Error('Tarikh tamat tidak boleh sebelum tarikh mula.'), { status: 400 });

  const users = await supabaseRequest(
    `users?select=id,kategori&school_id=eq.${encodeURIComponent(schoolId)}&status=eq.aktif`
  );
  const targets = (users || []).filter((user) => scopes.includes(user.kategori));
  if (!targets.length) throw Object.assign(new Error('Tiada pengguna aktif dalam kumpulan yang dipilih.'), { status: 400 });

  const groupId = globalThis.crypto?.randomUUID?.() || require('crypto').randomUUID();
  return targets.map((user) => ({
    user_id: user.id,
    jenis: body.jenis,
    tarikh_mula: body.tarikh_mula,
    tarikh_tamat: body.tarikh_tamat,
    sebab: typeof body.sebab === 'string' ? body.sebab : null,
    status: 'pemakluman',
    school_id: schoolId,
    leave_group_id: groupId,
    leave_scope: scopes,
  }));
}

module.exports = async (req, res) => {
  try {
    cors(req, res);
    if (req.method === 'OPTIONS') return res.status(204).end();
    const admin = await requireSchoolAdmin(req);
    const body = parseBody(req);
    const schoolScopedAdmin = isSchoolScopedAdmin(admin);
    const schoolFilter = schoolScopedAdmin ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';

    if (req.method === 'GET') {
      const data = await supabaseRequest(`leave_records?select=*,leave_group_id,leave_scope,users!leave_records_user_id_fkey(nama,kategori,jawatan,role)&order=created_at.desc${schoolFilter}`);
      return json(res, 200, { data });
    }

    if (req.method === 'POST') {
      const payload = cleanPayload(body);
      payload.status = 'pemakluman';
      if (!payload.jenis || !payload.tarikh_mula || !payload.tarikh_tamat) {
        return json(res, 400, { error: 'Maklumat cuti/tugas rasmi tidak lengkap.' });
      }
      if (payload.tarikh_tamat < payload.tarikh_mula) {
        return json(res, 400, { error: 'Tarikh tamat tidak boleh sebelum tarikh mula.' });
      }
      if (GROUP_TYPES.has(payload.jenis)) {
        if (!schoolScopedAdmin && !admin.school_context) {
          return json(res, 403, { error: 'Pilih sekolah sebelum menambah cuti berkumpulan.' });
        }
        const schoolId = admin.school_id || admin.school_context?.school_id;
        if (!schoolId) return json(res, 403, { error: 'Sekolah admin tidak ditemui.' });
        const rows = await getGroupRows(admin, payload, schoolId);
        const data = await supabaseRequest('leave_records', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(rows),
        });
        return json(res, 200, { data });
      }
      if (!payload.user_id) {
        return json(res, 400, { error: 'Pegawai cuti individu diperlukan.' });
      }
      if (schoolScopedAdmin) {
        const users = await supabaseRequest(
          `users?select=id&id=eq.${encodeURIComponent(payload.user_id)}&school_id=eq.${encodeURIComponent(admin.school_id)}&limit=1`,
        );
        if (!users?.length) return json(res, 403, { error: 'Tidak dibenarkan mengurus pemakluman pengguna sekolah lain.' });
        payload.school_id = admin.school_id;
      }
      const data = await supabaseRequest('leave_records', {
        method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(payload),
      });
      return json(res, 200, { data: Array.isArray(data) ? data[0] : data });
    }

    if (req.method === 'PATCH') {
      const id = encodeURIComponent(body.id || '');
      if (!id) return json(res, 400, { error: 'ID pemakluman diperlukan.' });
      const payload = cleanPayload(body, false);
      payload.status = 'pemakluman';
      if (body.leave_group_id) {
        if (!canCreateGroupLeave(admin)) return json(res, 403, { error: 'Hanya Admin Sistem boleh mengubah cuti kumpulan.' });
        const schoolId = admin.school_id;
        if (!schoolId) return json(res, 403, { error: 'Sekolah admin tidak ditemui.' });
        const existing = await supabaseRequest(
          `leave_records?select=leave_group_id&leave_group_id=eq.${encodeURIComponent(body.leave_group_id)}${schoolScopedAdmin ? `&school_id=eq.${encodeURIComponent(schoolId)}` : ''}&limit=1`
        );
        if (!existing?.length) return json(res, 404, { error: 'Rekod cuti kumpulan tidak ditemui.' });
        const rows = await getGroupRows(admin, body, schoolId);
        await supabaseRequest(
          `leave_records?leave_group_id=eq.${encodeURIComponent(body.leave_group_id)}${schoolScopedAdmin ? `&school_id=eq.${encodeURIComponent(schoolId)}` : ''}`,
          { method: 'DELETE', headers: { Prefer: 'return=minimal' } }
        );
        const data = await supabaseRequest('leave_records', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(rows),
        });
        return json(res, 200, { data });
      }
      const data = await supabaseRequest(`leave_records?id=eq.${id}${schoolFilter}`, {
        method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(payload),
      });
      return json(res, 200, { data: Array.isArray(data) ? data[0] : data });
    }

    if (req.method === 'DELETE') {
      const id = encodeURIComponent(body.id || '');
      if (!id) return json(res, 400, { error: 'ID pemakluman diperlukan.' });
      if (body.leave_group_id) {
        if (!canCreateGroupLeave(admin)) return json(res, 403, { error: 'Hanya Admin Sistem boleh memadam cuti kumpulan.' });
        await supabaseRequest(
          `leave_records?leave_group_id=eq.${encodeURIComponent(body.leave_group_id)}${schoolFilter}`,
          { method: 'DELETE', headers: { Prefer: 'return=minimal' } }
        );
        return json(res, 200, { ok: true });
      }
      await supabaseRequest(`leave_records?id=eq.${id}${schoolFilter}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      return json(res, 200, { ok: true });
    }

    return json(res, 405, { error: 'Method tidak disokong.' });
  } catch (error) {
    return handleError(res, error);
  }
};
