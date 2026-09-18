const crypto = require('crypto');
const { supabaseRequest, json, cors, handleError } = require('./_lib/supabase-admin');

module.exports = async (req, res) => {
  try {
    cors(req, res);

    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') return json(res, 405, { error: 'Method tidak disokong.' });

    const body = req.body && typeof req.body === 'object'
      ? req.body
      : JSON.parse(req.body || '{}');

    const userId = String(body.userId || '').trim();
    const deviceId = String(body.deviceId || '').trim();

    if (!userId || !deviceId) {
      return json(res, 400, { error: 'Maklumat pengguna/peranti tidak lengkap.' });
    }

    const users = await supabaseRequest(
      `users?select=id,status,role&id=eq.${encodeURIComponent(userId)}&limit=1`
    );

    const user = users?.[0];

    if (!user || user.status !== 'aktif') {
      return json(res, 401, { error: 'Akaun pengguna tidak sah atau tidak aktif.' });
    }

    const token = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const created = await supabaseRequest('sessions', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        user_id: userId,
        device_id: deviceId,
        token,
        expires_at: expiresAt,
      }),
    });

    const session = Array.isArray(created) ? created[0] : created;

    if (!session || session.user_id !== userId || session.token !== token) {
      return json(res, 500, { error: 'Sesi gagal dicipta dengan betul.' });
    }

    return json(res, 200, { token, expiresAt });
  } catch (error) {
    return handleError(res, error);
  }
};
