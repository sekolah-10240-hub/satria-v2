const crypto = require('crypto');
const { supabaseRequest, json, cors, handleError } = require('../_lib/supabase-admin');

module.exports = async (req, res) => {
  try {
    cors(req, res);
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') return json(res, 405, { error: 'Method tidak disokong.' });
    const body = req.body && typeof req.body === 'object' ? req.body : JSON.parse(req.body || '{}');
    const clean = String(body.no_kp || '').replace(/\D/g, '');
    if (clean.length !== 12) return json(res, 400, { error: 'Nombor kad pengenalan tidak sah.' });
    const portal = body.portal === 'super_admin' || body.portal === 'school_admin' ? body.portal : body.portal === 'teacher' ? 'teacher' : 'auto';
    // Teacher/staff login remains IC-only. Resolve the school on the trusted server
    // so the browser does not need a global users SELECT policy just to log in.
    if (portal === 'teacher') {
      const users = await supabaseRequest(`users?select=id,nama,no_kp,jawatan,role,status,school_id,avatar_url&no_kp=eq.${encodeURIComponent(clean)}&limit=2`);
      if (!Array.isArray(users) || users.length !== 1) return json(res, users?.length > 1 ? 409 : 401, { error: users?.length > 1 ? 'No. KP ini dikaitkan dengan lebih daripada satu akaun. Hubungi pentadbir.' : 'Akaun belum didaftarkan atau tidak aktif.' });
      const user = users[0];
      if (user.status !== 'aktif') return json(res, 403, { error: 'Akaun tidak aktif. Sila hubungi admin untuk semakan.' });
      if (!user.school_id) return json(res, 403, { error: 'Akaun pengguna belum dipautkan kepada sekolah.' });
      const schools = await supabaseRequest(`schools?select=id,status&id=eq.${encodeURIComponent(user.school_id)}&limit=1`);
      if (!schools?.[0] || schools[0].status !== 'active') return json(res, 403, { error: 'Sekolah belum diluluskan atau aksesnya digantung.' });
      return json(res, 200, { user });
    }
    const users = await supabaseRequest(`users?select=id,nama,no_kp,jawatan,role,status,school_id&no_kp=eq.${encodeURIComponent(clean)}&limit=2`);
    if (!Array.isArray(users) || users.length !== 1) return json(res, users?.length > 1 ? 409 : 401, { error: users?.length > 1 ? 'No. KP ini dikaitkan dengan lebih daripada satu akaun. Hubungi pentadbir.' : 'Akaun pentadbir tidak dijumpai.' });
    const user = users[0];
    if (user.status !== 'aktif') return json(res, 403, { error: 'Akaun pentadbir tidak aktif. Sila hubungi pentadbir sistem.' });
    if (!['admin', 'admin_school', 'school_admin', 'super_admin'].includes(user.role)) return json(res, 403, { error: 'Akaun ini bukan akaun pentadbir.' });
    if (portal === 'super_admin' && user.role !== 'super_admin') return json(res, 403, { error: 'Akaun ini bukan Super Admin.' });
    if (portal === 'school_admin' && !['admin', 'admin_school', 'school_admin'].includes(user.role)) return json(res, 403, { error: 'Akaun ini bukan Admin Sistem Sekolah.' });
    if (user.role !== 'super_admin') {
      if (!user.school_id) return json(res, 403, { error: 'Akaun pentadbir belum dipautkan kepada sekolah.' });
      const schools = await supabaseRequest(`schools?select=id,status&id=eq.${encodeURIComponent(user.school_id)}&limit=1`);
      if (!schools?.[0] || schools[0].status !== 'active') return json(res, 403, { error: 'Sekolah belum diluluskan atau aksesnya digantung.' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    await supabaseRequest('sessions', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ user_id: user.id, school_id: user.school_id || null, device_id: 'admin-panel', token, expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() }),
    });
    return json(res, 200, { user: { id: user.id, nama: user.nama, no_kp: user.no_kp, jawatan: user.jawatan, role: user.role, school_id: user.school_id }, token });
  } catch (error) {
    return handleError(res, error);
  }
};
