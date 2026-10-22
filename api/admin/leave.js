const { supabaseRequest, requireSchoolAdmin, isRestrictedSchoolAdmin, json, cors, handleError } = require('../_lib/supabase-admin');

const FIELDS = ['user_id', 'jenis', 'tarikh_mula', 'tarikh_tamat', 'sebab', 'status'];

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

module.exports = async (req, res) => {
  try {
    cors(req, res);
    if (req.method === 'OPTIONS') return res.status(204).end();
    const admin = await requireSchoolAdmin(req);
    const body = parseBody(req);
    const restrictedSchoolAdmin = isRestrictedSchoolAdmin(admin);
    const schoolFilter = restrictedSchoolAdmin ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';

    if (req.method === 'GET') {
      const data = await supabaseRequest(`leave_records?select=*,users!leave_records_user_id_fkey(nama,kategori,jawatan,role)&order=created_at.desc${schoolFilter}`);
      return json(res, 200, { data });
    }

    if (req.method === 'POST') {
      const payload = cleanPayload(body);
      payload.status = 'pemakluman';
      if (!payload.user_id || !payload.jenis || !payload.tarikh_mula || !payload.tarikh_tamat) {
        return json(res, 400, { error: 'Maklumat cuti/tugas rasmi tidak lengkap.' });
      }
      if (restrictedSchoolAdmin) {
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
      const data = await supabaseRequest(`leave_records?id=eq.${id}${schoolFilter}`, {
        method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(payload),
      });
      return json(res, 200, { data: Array.isArray(data) ? data[0] : data });
    }

    if (req.method === 'DELETE') {
      const id = encodeURIComponent(body.id || '');
      if (!id) return json(res, 400, { error: 'ID pemakluman diperlukan.' });
      await supabaseRequest(`leave_records?id=eq.${id}${schoolFilter}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      return json(res, 200, { ok: true });
    }

    return json(res, 405, { error: 'Method tidak disokong.' });
  } catch (error) {
    return handleError(res, error);
  }
};
