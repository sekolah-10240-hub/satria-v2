const { supabaseRequest, requireSchoolAdmin, cors } = require('./supabase-admin');
const { normalizeSupabaseUrl } = require('./supabase-url');

const SUPABASE_URL = normalizeSupabaseUrl(process.env.SUPABASE_URL || 'https://nwteasmqpclaequuzdbl.supabase.co');
const ALLOWED_TABLES = new Set([
  'users', 'attendance', 'audit_logs', 'emergency_requests', 'settings', 'locations',
  'devices', 'biometric_credentials', 'notifications', 'work_schedules', 'leave_records',
  'announcements', 'backup_logs', 'teacher_locations',
]);

function send(res, response, tablePath) {
  res.statusCode = response.status;
  for (const name of ['content-type', 'content-range', 'content-location', 'preference-applied']) {
    const value = response.headers.get(name);
    if (value) res.setHeader(name, value);
  }
  const expose = 'Content-Range, Content-Location, Preference-Applied';
  res.setHeader('Access-Control-Expose-Headers', expose);
  return response.text().then(text => {
    // Password hashes are never part of the admin browser payload, including
    // legacy pages that request users with select=*.
    if (tablePath === 'users' && text) {
      try {
        const payload = JSON.parse(text);
        const rows = Array.isArray(payload) ? payload : [payload];
        for (const row of rows) if (row && typeof row === 'object') delete row.admin_password_hash;
        text = JSON.stringify(payload);
      } catch { /* preserve upstream error bodies */ }
    }
    return res.end(text);
  });
}

function normalizeRows(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') return [value];
  return null;
}

module.exports = async (req, res) => {
  cors(req, res);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    const admin = await requireSchoolAdmin(req);
    if (!['GET', 'HEAD', 'POST', 'PATCH', 'DELETE'].includes(req.method)) {
      res.status(405).json({ error: 'Kaedah tidak dibenarkan.' });
      return;
    }

    const rawPath = String(req.query?.data_path || req.query?.path || '');
    const queryStart = rawPath.indexOf('?');
    const tablePath = queryStart < 0 ? rawPath : rawPath.slice(0, queryStart);
    if (!/^[a-z_][a-z0-9_]*$/.test(tablePath) || !ALLOWED_TABLES.has(tablePath)) {
      res.status(400).json({ error: 'Jadual tidak dibenarkan.' });
      return;
    }

    const params = new URLSearchParams(queryStart < 0 ? '' : rawPath.slice(queryStart + 1));
    const isLimitedSchoolAdmin = admin.role === 'admin_school'
      || admin.role === 'school_admin'
      || (admin.role !== 'admin' && admin.role !== 'super_admin' && admin.school_admin_access === true);
    if (isLimitedSchoolAdmin) {
      const readableTables = new Set(['users', 'attendance', 'work_schedules', 'teacher_locations', 'locations', 'leave_records', 'devices']);
      const canRead = ['GET', 'HEAD'].includes(req.method) && readableTables.has(tablePath);
      const canManageLeave = tablePath === 'leave_records' && ['POST', 'PATCH', 'DELETE'].includes(req.method);
      if (!canRead && !canManageLeave) {
        res.status(403).json({ error: 'Pentadbir Sekolah tidak dibenarkan untuk fungsi ini.' });
        return;
      }
    }
    if (admin.role !== 'super_admin' && admin.school_id) {
      params.delete('school_id');
      params.set('school_id', `eq.${admin.school_id}`);
    } else if (admin.role !== 'super_admin' && admin.role !== 'admin') {
      res.status(403).json({ error: 'Akaun pentadbir belum dipautkan kepada sekolah.' });
      return;
    }

    let body;
    if (['POST', 'PATCH'].includes(req.method)) {
      try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; }
      catch { res.status(400).json({ error: 'Format data tidak sah.' }); return; }
      const rows = normalizeRows(body);
      if (!rows?.length) { res.status(400).json({ error: 'Data tidak sah.' }); return; }
      if (admin.role !== 'super_admin') {
        for (const row of rows) {
          if (!row || typeof row !== 'object') { res.status(400).json({ error: 'Data tidak sah.' }); return; }
          if (tablePath === 'users' && Object.hasOwn(row, 'admin_password_hash')) {
            res.status(403).json({ error: 'Hash kata laluan hanya boleh diurus melalui fungsi pengesahan khusus.' });
            return;
          }
          if (Object.hasOwn(row, 'school_id') && row.school_id && row.school_id !== admin.school_id) {
            res.status(403).json({ error: 'Tidak dibenarkan mengubah sekolah rekod.' });
            return;
          }
          if (tablePath === 'users' && Object.hasOwn(row, 'role') && !['guru', 'admin'].includes(row.role)) {
            res.status(403).json({ error: 'Tidak dibenarkan menetapkan peranan tersebut.' });
            return;
          }
          for (const field of ['user_id', 'updated_by', 'arkib_oleh']) {
            const linkedUser = row[field];
            if (typeof linkedUser === 'string' && linkedUser) {
              const matches = await supabaseRequest(
                `users?select=id&id=eq.${encodeURIComponent(linkedUser)}&school_id=eq.${encodeURIComponent(admin.school_id)}&limit=1`,
              );
              if (!matches?.length) {
                res.status(403).json({ error: 'Tidak dibenarkan menghubungkan rekod kepada pengguna sekolah lain.' });
                return;
              }
            }
          }
          if (req.method === 'POST') row.school_id = admin.school_id;
          else delete row.school_id;
        }
        body = Array.isArray(body) ? rows : rows[0];
      } else if (tablePath === 'users' && req.method === 'PATCH') {
        for (const row of rows) {
          if (!row || typeof row !== 'object') { res.status(400).json({ error: 'Data tidak sah.' }); return; }
          if (Object.keys(row).some(field => field !== 'school_id')) {
            res.status(400).json({ error: 'Super Admin hanya boleh mengubah pautan sekolah melalui operasi ini.' });
            return;
          }
          if (row.school_id !== null && (typeof row.school_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(row.school_id))) {
            res.status(400).json({ error: 'ID sekolah tidak sah.' });
            return;
          }
          if (row.school_id && !(await supabaseRequest(`schools?select=id&id=eq.${encodeURIComponent(row.school_id)}&limit=1`))?.length) {
            res.status(400).json({ error: 'Sekolah yang dipilih tidak ditemui.' });
            return;
          }
        }
      }
    }

    const upstreamHeaders = new Headers({
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY || ''}`,
    });
    for (const name of ['accept', 'content-type', 'prefer', 'range', 'accept-profile', 'content-profile', 'range-unit']) {
      if (req.headers[name]) upstreamHeaders.set(name, req.headers[name]);
    }
    const url = `${SUPABASE_URL}/rest/v1/${tablePath}${params.size ? `?${params}` : ''}`;
    const upstream = await fetch(url, {
      method: req.method,
      headers: upstreamHeaders,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      cache: 'no-store',
    });
    return send(res, upstream, tablePath);
  } catch (error) {
    const status = error.status || 500;
    res.status(status).json({ error: status >= 500 ? 'Permintaan data admin gagal diproses.' : error.message });
  }
};
