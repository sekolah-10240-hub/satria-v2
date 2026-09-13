const { supabaseRequest, json, cors, handleError } = require('./_lib/supabase-admin');

module.exports = async (req, res) => {
  try {
    cors(req, res);
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') return json(res, 405, { error: 'Method tidak disokong.' });
    const token = req.headers['x-satria-session'];
    if (!token) return json(res, 401, { error: 'Sesi SATRIA diperlukan.' });
    const sessions = await supabaseRequest(`sessions?select=user_id,expires_at&token=eq.${encodeURIComponent(token)}&limit=1`);
    const session = sessions?.[0];
    if (!session || new Date(session.expires_at) <= new Date()) return json(res, 401, { error: 'Sesi SATRIA telah luput.' });
    const body = req.body && typeof req.body === 'object' ? req.body : JSON.parse(req.body || '{}');
    if (!body.endpoint || !body.keys?.p256dh || !body.keys?.auth) return json(res, 400, { error: 'Subscription tidak lengkap.' });
    await supabaseRequest('push_subscriptions', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        user_id: session.user_id,
        endpoint: body.endpoint,
        p256dh: body.keys.p256dh,
        auth: body.keys.auth,
        user_agent: req.headers['user-agent'] || null,
        enabled: true,
        updated_at: new Date().toISOString(),
      }),
    });
    return json(res, 200, { ok: true });
  } catch (error) {
    return handleError(res, error);
  }
};