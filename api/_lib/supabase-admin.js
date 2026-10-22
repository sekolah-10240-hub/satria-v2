const SUPABASE_URL = process.env.SUPABASE_URL || 'https://nwteasmqpclaequuzdbl.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

function requireServiceKey() {
  if (!SUPABASE_SERVICE_ROLE_KEY) throw new Error('SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi.');
}

async function supabaseRequest(path, options = {}) {
  requireServiceKey();
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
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
    const message = body?.message || body?.hint || body?.details || text || `Supabase HTTP ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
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
  let sessions;
  try {
    sessions = await supabaseRequest(
      `sessions?select=user_id,expires_at,users!sessions_user_id_fkey(id,nama,role,status,school_id,schools!users_school_id_fkey(status))&token=eq.${encodeURIComponent(token)}&limit=1`,
    );
  } catch {
    // Keep compatibility with installations where the PostgREST relationship cache
    // has not yet refreshed for the new school foreign key.
    sessions = await supabaseRequest(`sessions?select=user_id,expires_at&token=eq.${encodeURIComponent(token)}&limit=1`);
  }
  const session = sessions?.[0];
  if (!session || new Date(session.expires_at) <= new Date()) {
    const error = new Error('Sesi admin telah luput.');
    error.status = 401;
    throw error;
  }
  const joinedUser = Array.isArray(session.users) ? session.users[0] : session.users;
  const users = joinedUser ? null : await supabaseRequest(`users?select=id,nama,role,status,school_id&id=eq.${encodeURIComponent(session.user_id)}&limit=1`);
  const user = joinedUser || users?.[0];
  if (!user || !['admin', 'admin_school', 'school_admin', 'super_admin'].includes(user.role) || user.status !== 'aktif') {
    const error = new Error('Akses admin diperlukan.');
    error.status = 403;
    throw error;
  }
  if (user.role !== 'super_admin') {
    if (!user.school_id) {
      const error = new Error('Akaun pentadbir belum dipautkan kepada sekolah.');
      error.status = 403;
      throw error;
    }
    const joinedSchool = Array.isArray(user.schools) ? user.schools[0] : user.schools;
    const schools = joinedSchool
      ? null
      : await supabaseRequest(`schools?select=id,status&id=eq.${encodeURIComponent(user.school_id)}&limit=1`);
    const school = joinedSchool || schools?.[0];
    if (!school || school.status !== 'active') {
      const error = new Error('Akses sekolah tidak aktif.');
      error.status = 403;
      throw error;
    }
  }
  return user;
}

function schoolFilter(user, column = 'school_id') {
  return user?.role === 'super_admin' ? '' : `&${column}=eq.${encodeURIComponent(user.school_id)}`;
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
      || origin === 'https://satria-v2-one.vercel.app'
      || origin === 'https://satria-admin-panel-beryl.vercel.app'
      || origin.endsWith('.vercel.app')
      || origin.startsWith('http://localhost:')
      || origin.startsWith('http://127.0.0.1:')
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
    }
  }
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Accept, Accept-Profile, Authorization, Content-Profile, Content-Type, Prefer, Range, Range-Unit, apikey, x-admin-user-id, x-client-info, x-satria-session, x-satria-admin-session',
  );
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, PATCH, PUT, DELETE, OPTIONS');
}

function handleError(res, error) {
  console.error(error);
  json(res, error.status || 500, { error: error.message || 'Ralat server.' });
}

module.exports = { supabaseRequest, requireAdmin, schoolFilter, json, cors, handleError };
