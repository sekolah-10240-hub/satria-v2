const { supabaseRequest, json, cors, handleError } = require('./_lib/supabase-admin');
const handleAttendance = require('./_lib/attendance');

const ALLOWED_FIELDS = ['jenis', 'tarikh_mula', 'tarikh_tamat', 'sebab'];

module.exports = async (req, res) => {
  if (req.query?.route === 'attendance') return handleAttendance(req, res);

  try {
    cors(req, res);
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') return json(res, 405, { error: 'Method tidak disokong.' });

    const token = req.headers['x-satria-session'];
    if (!token) return json(res, 401, { error: 'Sesi SATRIA diperlukan.' });

    const sessions = await supabaseRequest(`sessions?select=user_id,expires_at&token=eq.${encodeURIComponent(token)}&limit=1`);
    const session = sessions?.[0];
    if (!session || new Date(session.expires_at) <= new Date()) {
      return json(res, 401, { error: 'Sesi SATRIA telah luput.' });
    }

    const users = await supabaseRequest(`users?select=id,status&id=eq.${encodeURIComponent(session.user_id)}&limit=1`);
    const user = users?.[0];
    if (!user || user.status !== 'aktif') {
      return json(res, 403, { error: 'Akaun tidak aktif.' });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : JSON.parse(req.body || '{}');
    const payload = {};
    for (const field of ALLOWED_FIELDS) {
      if (body[field] !== undefined) payload[field] = body[field];
    }
    payload.user_id = user.id;
    payload.status = 'pemakluman';

    if (!payload.jenis || !payload.tarikh_mula || !payload.tarikh_tamat) {
      return json(res, 400, { error: 'Maklumat cuti/tugas rasmi tidak lengkap.' });
    }

    const inserted = await supabaseRequest('leave_records', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(payload),
    });

    return json(res, 200, { data: Array.isArray(inserted) ? inserted[0] : inserted });
  } catch (error) {
    return handleError(res, error);
  }
};
