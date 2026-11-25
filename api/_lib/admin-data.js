const { supabaseRequest, requireSchoolAdmin, isRestrictedSchoolAdmin, isSchoolScopedAdmin, cors } = require('./supabase-admin');
const { normalizeSupabaseUrl } = require('./supabase-url');

const SUPABASE_URL = normalizeSupabaseUrl(process.env.SUPABASE_URL || 'https://nwteasmqpclaequuzdbl.supabase.co');
const ALLOWED_TABLES = new Set([
  'users', 'attendance', 'audit_logs', 'emergency_requests', 'settings', 'locations',
  'devices', 'biometric_credentials', 'notifications', 'work_schedules', 'leave_records',
  'announcements', 'backup_logs', 'teacher_locations',
]);
const READ_CACHE_TTL_MS = 15_000;
const readCache = new Map();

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
    const isLimitedSchoolAdmin = isRestrictedSchoolAdmin(admin);
    const isScopedToSchool = isSchoolScopedAdmin(admin);
    if (isLimitedSchoolAdmin) {
      const readableTables = new Set(['users', 'attendance', 'work_schedules', 'teacher_locations', 'leave_records']);
      const canRead = ['GET', 'HEAD'].includes(req.method) && readableTables.has(tablePath);
      const canManageLeave = tablePath === 'leave_records' && ['POST', 'PATCH', 'DELETE'].includes(req.method);
      if (!canRead && !canManageLeave) {
        res.status(403).json({ error: 'Pentadbir Sekolah tidak dibenarkan untuk fungsi ini.' });
        return;
      }
    }
    if (isScopedToSchool && tablePath === 'devices') {
      params.delete('school_id');
      const schoolUsers = await supabaseRequest(
        `users?select=id&school_id=eq.${encodeURIComponent(admin.school_id)}&limit=1000`,
      );
      const userIds = (schoolUsers || []).map(user => user.id).filter(Boolean);
      if (!userIds.length) {
        if (['GET', 'HEAD'].includes(req.method)) {
          res.setHeader('Content-Range', '*/0');
          return res.status(200).end('[]');
        }
        res.status(403).json({ error: 'Tiada akaun pengguna dalam sekolah ini untuk mengurus peranti.' });
        return;
      }
      params.set('user_id', `in.(${userIds.map(encodeURIComponent).join(',')})`);
    } else if (isScopedToSchool) {
      params.delete('school_id');
      params.set('school_id', `eq.${admin.school_id}`);
    }

    let body;
    if (['POST', 'PATCH'].includes(req.method)) {
      try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; }
      catch { res.status(400).json({ error: 'Format data tidak sah.' }); return; }
      const rows = normalizeRows(body);
      if (!rows?.length) { res.status(400).json({ error: 'Data tidak sah.' }); return; }
      if (tablePath === 'users') {
        for (const row of rows) {
          if (row.role === 'system_admin') {
            res.status(403).json({ error: 'Gunakan fungsi Lantik System Admin untuk memberikan peranan ini.' });
            return;
          }
          if (row.role !== undefined && admin.role !== 'super_admin' && row.role !== 'guru') {
            res.status(403).json({ error: 'Hanya Super Admin boleh menetapkan peranan pentadbir.' });
            return;
          }
          if (row.school_admin_access === true && admin.role !== 'super_admin') {
            res.status(403).json({ error: 'Akses pentadbir sekolah hanya boleh diberikan melalui kebenaran khusus.' });
            return;
          }
        }
      }
      if (isScopedToSchool) {
        for (const row of rows) {
          if (!row || typeof row !== 'object') { res.status(400).json({ error: 'Data tidak sah.' }); return; }
          if (isLimitedSchoolAdmin && tablePath === 'users' && Object.hasOwn(row, 'admin_password_hash')) {
            res.status(403).json({ error: 'Hash kata laluan hanya boleh diurus melalui fungsi pengesahan khusus.' });
            return;
          }
          if (Object.hasOwn(row, 'school_id') && row.school_id && row.school_id !== admin.school_id) {
            res.status(403).json({ error: 'Tidak dibenarkan mengubah sekolah rekod.' });
            return;
          }
          if (isLimitedSchoolAdmin && tablePath === 'users' && Object.hasOwn(row, 'role') && !['guru', 'admin'].includes(row.role)) {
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
          if (req.method === 'POST' && tablePath !== 'devices') row.school_id = admin.school_id;
          else delete row.school_id;
        }
        body = Array.isArray(body) ? rows : rows[0];
      } else if (tablePath === 'users' && req.method === 'PATCH' && admin.role === 'super_admin') {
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
    if (['GET', 'HEAD'].includes(req.method)) {
      const cacheKey = `${req.headers['x-satria-admin-session']}:${url}`;
      const cached = readCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.setHeader('Cache-Control', 'private, max-age=15, stale-while-revalidate=30');
        res.statusCode = cached.status;
        for (const [name, value] of Object.entries(cached.headers)) res.setHeader(name, value);
        let body = cached.body;
        if (tablePath === 'users' && body) {
          try {
            const payload = JSON.parse(body);
            const rows = Array.isArray(payload) ? payload : [payload];
            for (const row of rows) if (row && typeof row === 'object') delete row.admin_password_hash;
            body = JSON.stringify(payload);
          } catch { /* preserve upstream error bodies */ }
        }
        return res.end(body);
      }
    }
    const upstream = await fetch(url, {
      method: req.method,
      headers: upstreamHeaders,
      signal: AbortSignal.timeout(8000),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      cache: 'no-store',
    });
    if (!['GET', 'HEAD'].includes(req.method)) {
      readCache.clear();
    }
    if (['GET', 'HEAD'].includes(req.method) && upstream.ok) {
      const text = await upstream.text();
      const cacheKey = `${req.headers['x-satria-admin-session']}:${url}`;
      const headers = {};
      for (const name of ['content-type', 'content-range', 'content-location', 'preference-applied']) {
        const value = upstream.headers.get(name);
        if (value) headers[name] = value;
      }
      readCache.set(cacheKey, { expiresAt: Date.now() + READ_CACHE_TTL_MS, status: upstream.status, headers, body: text });
      res.setHeader('Cache-Control', 'private, max-age=15, stale-while-revalidate=30');
      return send(res, new Response(text, { status: upstream.status, headers }), tablePath);
    }
    return send(res, upstream, tablePath);
  } catch (error) {
    const status = error.status || 500;
    res.status(status).json({ error: status >= 500 ? 'Permintaan data admin gagal diproses.' : error.message });
  }
};
