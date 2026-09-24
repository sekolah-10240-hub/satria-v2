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
    const users = await supabaseRequest(`users?select=id,nama,no_kp,jawatan,role,status,school_admin_access&no_kp=eq.${clean}&status=eq.aktif&limit=1`);
    const user = users?.[0];
    if (!user || (user.role !== 'admin' && user.school_admin_access !== true)) {
      return json(res, 401, { error: 'Akaun pentadbir tidak dijumpai atau tidak aktif.' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    await supabaseRequest('sessions', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ user_id: user.id, device_id: 'admin-panel', token, expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() }),
    });
    return json(res, 200, { user: { id: user.id, nama: user.nama, no_kp: user.no_kp, jawatan: user.jawatan, role: user.role, school_admin_access: user.school_admin_access === true }, token });
  } catch (error) {
    return handleError(res, error);
  }
};