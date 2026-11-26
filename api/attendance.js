const { supabaseRequest, json, cors, handleError } = require('./_lib/supabase-admin');

const ATTENDANCE_FIELDS = [
  'tarikh',
  'masa',
  'latitude',
  'longitude',
  'accuracy',
  'distance',
  'lokasi',
  'location_id',
  'punch_type',
  'status',
  'approval_type',
  'approval_status',
  'selfie_url',
  'device_id',
  'is_offline',
];
const ATTENDANCE_STATUSES = new Set([
  'hadir',
  'lewat',
  'luar_radius',
  'menunggu_pengesahan',
  'ditolak',
  'awal',
]);
const APPROVAL_TYPES = new Set(['luar_kawasan', 'offline', 'offline_luar_kawasan']);

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function parseBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try {
    const body = JSON.parse(req.body || '{}');
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

async function getSessionUser(req) {
  const token = req.headers['x-satria-session'];
  if (typeof token !== 'string' || !token.trim()) {
    return { error: { status: 401, message: 'Sesi SATRIA diperlukan.' } };
  }

  const sessions = await supabaseRequest(
    `sessions?select=user_id,expires_at&token=eq.${encodeURIComponent(token)}&limit=1`
  );
  const session = sessions?.[0];
  const expiresAt = session?.expires_at ? Date.parse(session.expires_at) : NaN;
  if (!session || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    return { error: { status: 401, message: 'Sesi SATRIA telah luput.' } };
  }

  const users = await supabaseRequest(
    `users?select=id,status,school_id&id=eq.${encodeURIComponent(session.user_id)}&limit=1`
  );
  const user = users?.[0];
  if (!user || user.status !== 'aktif') {
    return { error: { status: 403, message: 'Akaun tidak aktif.' } };
  }
  return { user };
}

function validateAttendance(input) {
  if (!isValidDate(input.tarikh)
    || typeof input.masa !== 'string'
    || !/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(input.masa)
    || !['masuk_sekolah', 'keluar_sekolah'].includes(input.punch_type)
    || !ATTENDANCE_STATUSES.has(input.status)) {
    return 'Maklumat punch tidak sah.';
  }

  for (const field of ['latitude', 'longitude', 'accuracy', 'distance']) {
    if (input[field] !== undefined && input[field] !== null
      && (typeof input[field] !== 'number' || !Number.isFinite(input[field]))) {
      return 'Maklumat lokasi punch tidak sah.';
    }
  }
  if (input.latitude != null && (input.latitude < -90 || input.latitude > 90)) {
    return 'Latitude punch tidak sah.';
  }
  if (input.longitude != null && (input.longitude < -180 || input.longitude > 180)) {
    return 'Longitude punch tidak sah.';
  }
  if (input.approval_type != null && !APPROVAL_TYPES.has(input.approval_type)) {
    return 'Jenis pengesahan punch tidak sah.';
  }
  if (input.approval_status != null && input.approval_status !== 'pending') {
    return 'Status pengesahan punch tidak sah.';
  }
  if (input.is_offline !== undefined && typeof input.is_offline !== 'boolean') {
    return 'Status offline punch tidak sah.';
  }
  return null;
}

module.exports = async (req, res) => {
  cors(req, res);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (!['GET', 'POST'].includes(req.method)) {
    return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
  }

  try {
    const { user, error: sessionError } = await getSessionUser(req);
    if (sessionError) return json(res, sessionError.status, { error: sessionError.message });

    if (req.method === 'GET') {
      const { date, month } = req.query || {};
      if ((date && month) || (!date && !month)) {
        return json(res, 400, { error: 'Pilih tarikh atau bulan rekod.' });
      }

      let dateFilter;
      if (date) {
        if (!isValidDate(date)) return json(res, 400, { error: 'Tarikh rekod tidak sah.' });
        dateFilter = `&tarikh=eq.${encodeURIComponent(date)}`;
      } else {
        if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
          return json(res, 400, { error: 'Bulan rekod tidak sah.' });
        }
        const [year, monthNumber] = month.split('-').map(Number);
        const end = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
        dateFilter = `&tarikh=gte.${month}-01&tarikh=lte.${month}-${String(end).padStart(2, '0')}`;
      }

      const records = await supabaseRequest(
        `attendance?select=*&user_id=eq.${encodeURIComponent(user.id)}${dateFilter}&order=tarikh.desc,masa.desc&limit=1000`
      );
      return json(res, 200, { data: records || [] });
    }

    const input = parseBody(req);
    if (!input) return json(res, 400, { error: 'Format data punch tidak sah.' });
    const validationError = validateAttendance(input);
    if (validationError) return json(res, 400, { error: validationError });

    const record = {};
    for (const field of ATTENDANCE_FIELDS) {
      if (input[field] !== undefined) record[field] = input[field];
    }
    record.user_id = user.id;
    if (user.school_id) record.school_id = user.school_id;

    const created = await supabaseRequest('attendance?select=*', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(record),
    });
    const saved = Array.isArray(created) ? created[0] : created;
    if (!saved) return json(res, 500, { error: 'Rekod punch tidak berjaya disimpan.' });
    return json(res, 200, { data: saved });
  } catch (error) {
    return handleError(res, error);
  }
};