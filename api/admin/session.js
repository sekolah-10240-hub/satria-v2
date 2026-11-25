const crypto = require('crypto');
const { supabaseRequest, json, cors, handleError } = require('../_lib/supabase-admin');

module.exports = async (req, res) => {
  try {
    cors(req, res);
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') return json(res, 405, { error: 'Method tidak disokong.' });
    const body = req.body && typeof req.body === 'object' ? req.body : JSON.parse(req.body || '{}');
    const clean = String(body.no_kp || '').replace(/\D/g, '');
    const portal = ['system_admin', 'super_admin'].includes(body.portal) ? body.portal : 'auto';
    if (clean.length !== 12) return json(res, 400, { error: 'Nombor kad pengenalan tidak sah.' });
    const users = await supabaseRequest(`users?select=id,nama,no_kp,jawatan,role,status,school_admin_access,school_id&no_kp=eq.${encodeURIComponent(clean)}&status=eq.aktif&limit=2`);
    if (users?.length > 1) return json(res, 409, { error: 'No. KP ini dikaitkan dengan lebih daripada satu akaun. Hubungi pentadbir.' });
    const user = users?.[0];
    if (!user) return json(res, 401, { error: 'Akaun pentadbir tidak dijumpai atau tidak aktif.' });
    const roles = ['admin', 'admin_school', 'school_admin', 'system_admin', 'super_admin'];
    const isSuperAdmin = user?.role === 'super_admin';
    const isSchoolAdmin = user && (
      ['admin', 'admin_school', 'school_admin', 'system_admin'].includes(user.role)
      || user.school_admin_access === true
    );
    if (!roles.includes(user.role) && user.school_admin_access !== true) {
      return json(res, 403, { error: 'Akaun ini bukan akaun pentadbir.' });
    }
    if (portal === 'super_admin' && !isSuperAdmin) {
      return json(res, 403, { error: 'Akaun ini bukan Super Admin.' });
    }
    if (portal === 'system_admin' && !isSchoolAdmin) {
      return json(res, 403, { error: 'Akaun ini bukan Admin Sistem Sekolah.' });
    }
    if (!isSuperAdmin && !user.school_id) {
      return json(res, 403, { error: 'Akaun pentadbir belum dipautkan kepada sekolah.' });
    }
    if (!isSuperAdmin) {
      const schools = await supabaseRequest(`schools?select=id,status&id=eq.${encodeURIComponent(user.school_id)}&limit=1`);
      if (!schools?.[0] || schools[0].status !== 'active') return json(res, 403, { error: 'Sekolah belum diluluskan atau aksesnya digantung.' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    await supabaseRequest('sessions', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ user_id: user.id, ...(user.school_id ? { school_id: user.school_id } : {}), device_id: 'admin-panel', token, expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() }),
    });
    const role = user.role === 'school_admin'
      || (user.school_admin_access === true && user.role !== 'admin_school')
      ? 'system_admin'
      : user.role;
    return json(res, 200, { user: { id: user.id, nama: user.nama, no_kp: user.no_kp, jawatan: user.jawatan, role, school_id: user.school_id || null, school_admin_access: user.school_admin_access === true }, token });
  } catch (error) {
    return handleError(res, error);
  }
};