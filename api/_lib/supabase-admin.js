const { normalizeSupabaseUrl } = require('./supabase-url');
const SUPABASE_URL = normalizeSupabaseUrl(process.env.SUPABASE_URL || 'https://nwteasmqpclaequuzdbl.supabase.co');
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

function requireServiceKey() {
  if (!SUPABASE_SERVICE_ROLE_KEY) throw new Error('SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi.');
}

async function supabaseRequest(path, options = {}) {
  requireServiceKey();

  for (let attempt = 1; attempt <= 3; attempt++) {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      ...options,
      signal: options.signal || AbortSignal.timeout(8000),
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });

    const text = await response.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = text; }

    if (response.ok) return body;

    const message = body?.message || body?.hint || body?.details || text || `Supabase HTTP ${response.status}`;
    const jwtIssuedAtFuture = response.status === 401 && /JWT issued at future/i.test(message);

    if (jwtIssuedAtFuture && attempt < 3) {
      await new Promise(resolve => setTimeout(resolve, attempt * 1000));
      continue;
    }

    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
}

async function supabaseStorageRequest(path, options = {}) {
  requireServiceKey();
  const response = await fetch(`${SUPABASE_URL}/storage/v1/${path}`, {
    ...options,
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!response.ok) {
    const message = body?.message || body?.error || text || `Supabase Storage HTTP ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    if (typeof body?.code === 'string') error.code = body.code;
    throw error;
  }
  return body;
}

async function requireAdmin(req) {
  const token = req.headers['x-satria-admin-session'];
  if (!token) {
    const error = new Error('Sesi admin diperlukan.');
    error.status = 401;
    throw error;
  }
  const sessions = await supabaseRequest(`sessions?select=user_id,expires_at&token=eq.${encodeURIComponent(token)}&limit=1`);
  const session = sessions?.[0];
  if (!session || new Date(session.expires_at) <= new Date()) {
    const error = new Error('Sesi admin telah luput.');
    error.status = 401;
    throw error;
  }
  const users = await supabaseRequest(`users?select=id,nama,role,status,school_id,school_admin_access&id=eq.${encodeURIComponent(session.user_id)}&limit=1`);
  const user = users?.[0];
  if (!user || (!['admin', 'school_admin', 'system_admin', 'super_admin'].includes(user.role)
    && (user.role === 'admin_school' || user.school_admin_access !== true)) || user.status !== 'aktif') {
    const error = new Error('Akses admin diperlukan.');
    error.status = 403;
    throw error;
  }
  const contextSchool = await applySchoolContext(req, user);
  if (contextSchool) return contextSchool;
  if (user.role !== 'super_admin' && !user.school_id) {
    const error = new Error('Akaun admin belum dipautkan kepada sekolah.');
    error.status = 403;
    throw error;
  }
  if (user.role !== 'super_admin') {
    const schools = await supabaseRequest(`schools?select=id,status&id=eq.${encodeURIComponent(user.school_id)}&limit=1`);
    if (!schools?.[0] || schools[0].status !== 'active') {
      const error = new Error('Akses sekolah tidak aktif.');
      error.status = 403;
      throw error;
    }
  }
  return user.role === 'school_admin' || (user.school_admin_access === true && user.role !== 'admin_school')
    ? { ...user, role: 'system_admin' }
    : user;
}


async function requireSchoolAdmin(req) {
  const token = req.headers['x-satria-admin-session'];
  if (!token) {
    const error = new Error('Sesi pentadbir diperlukan.');
    error.status = 401;
    throw error;
  }
  const sessions = await supabaseRequest(`sessions?select=user_id,expires_at&token=eq.${encodeURIComponent(token)}&limit=1`);
  const session = sessions?.[0];

  if (!session || new Date(session.expires_at) <= new Date()) {
    const error = new Error('Sesi pentadbir telah luput.');
    error.status = 401;
    throw error;
  }

  const users = await supabaseRequest(`users?select=id,nama,role,status,school_id,school_admin_access&id=eq.${encodeURIComponent(session.user_id)}&limit=1`);
  const user = users?.[0];
  const allowed = user && user.status === 'aktif' && (
    ['admin', 'admin_school', 'school_admin', 'system_admin', 'super_admin'].includes(user.role)
    || user.school_admin_access === true
  );
  if (!allowed) {
    const error = new Error('Akses Pentadbir Sekolah diperlukan.');
    error.status = 403;
    throw error;
  }
  const contextSchool = await applySchoolContext(req, user);
  if (contextSchool) return contextSchool;
  if (isRestrictedSchoolAdmin(user) && !user.school_id) {
    const error = new Error('Akaun pentadbir belum dipautkan kepada sekolah.');
    error.status = 403;
    throw error;
  }
  if (user.role !== 'super_admin' && !user.school_id) {
    const error = new Error('Akaun admin belum dipautkan kepada sekolah.');
    error.status = 403;
    throw error;
  }
  if (user.role !== 'super_admin') {
    const schools = await supabaseRequest(`schools?select=id,status&id=eq.${encodeURIComponent(user.school_id)}&limit=1`);
    if (!schools?.[0] || schools[0].status !== 'active') {
      const error = new Error('Akses sekolah tidak aktif.');
      error.status = 403;
      throw error;
    }
  }

  return user.role === 'school_admin' || (user.school_admin_access === true && user.role !== 'admin_school')
    ? { ...user, role: 'system_admin' }
    : user;
}

async function applySchoolContext(req, user) {
  const requestedSchoolId = req.headers['x-satria-school-context'];
  if (!requestedSchoolId) return null;
  if (user.role !== 'super_admin') {
    const error = new Error('Hanya Super Admin boleh memilih konteks sekolah.');
    error.status = 403;
    throw error;
  }
  if (typeof requestedSchoolId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestedSchoolId)) {
    const error = new Error('Sekolah yang dipilih tidak sah.');
    error.status = 400;
    throw error;
  }
  const schools = await supabaseRequest(`schools?select=id,name,status&id=eq.${encodeURIComponent(requestedSchoolId)}&limit=1`);
  if (!schools?.length) {
    const error = new Error('Sekolah yang dipilih tidak ditemui.');
    error.status = 404;
    throw error;
  }
  return { ...user, school_id: schools[0].id, school_context: true, school_name: schools[0].name };
}

function json(res, status, body) {
  res.setHeader('Content-Type', 'application/json');
  res.status(status).json(body);
}

function cors(req, res) {
  const origin = req.headers.origin;
  const allowedOrigin = process.env.ADMIN_PANEL_ORIGIN;
  if (origin) {
    if (
      (allowedOrigin && origin === allowedOrigin)
      || origin === 'https://satria-admin-panel.vercel.app'
      || origin === 'https://satria-v2-admin-panel-smksdfirst.vercel.app'
      || origin === 'https://satria-v2-one.vercel.app'
      || origin === 'https://satria-admin-panel-beryl.vercel.app'
      || origin.endsWith('.vercel.app')
      || origin.startsWith('http://localhost:')
      || origin.startsWith('http://127.0.0.1:')
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
    }
  }
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, apikey, Authorization, x-client-info, accept-profile, content-profile, range, range-unit, prefer, x-admin-user-id, x-satria-session, x-satria-admin-session, x-satria-school-context');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, PUT, POST, PATCH, DELETE, OPTIONS');
}

function handleError(res, error) {
  console.error(error);
  json(res, error.status || 500, { error: error.message || 'Ralat server.' });
}

function isRestrictedSchoolAdmin(user) {
  return Boolean(user?.role === 'admin_school');
}

function isSchoolScopedAdmin(user) {
  return Boolean(user && (user.school_context === true || user.role !== 'super_admin'));
}

module.exports = { supabaseRequest, supabaseStorageRequest, requireAdmin, requireSchoolAdmin, isRestrictedSchoolAdmin, isSchoolScopedAdmin, json, cors, handleError };
