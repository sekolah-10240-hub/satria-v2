const webpush = require('web-push');
const { supabaseRequest, requireAdmin, json, cors, handleError } = require('../_lib/supabase-admin');

module.exports = async (req, res) => {
  try {
    cors(req, res);
    if (req.method === 'OPTIONS') return res.status(204).end();
    const admin = await requireAdmin(req);
    if (admin.role === 'admin_school') return json(res, 403, { error: 'Pentadbir Sekolah tidak dibenarkan menghantar notifikasi admin.' });
    if (req.method !== 'POST') return json(res, 405, { error: 'Method tidak disokong.' });
    if (!process.env.VAPID_PRIVATE_KEY || !process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_SUBJECT) return json(res, 503, { error: 'VAPID push belum dikonfigurasi.' });
    const body = req.body && typeof req.body === 'object' ? req.body : JSON.parse(req.body || '{}');
    const userIds = Array.isArray(body.user_ids) ? [...new Set(body.user_ids.filter(Boolean))] : [];
    if (!userIds.length || !body.title || !body.message) return json(res, 400, { error: 'Penerima, tajuk dan mesej diperlukan.' });
    const subscriptions = await supabaseRequest(`push_subscriptions?select=*&enabled=eq.true&user_id=in.(${userIds.join(',')})`);
    webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
    let sent = 0;
    for (const subscription of subscriptions || []) {
      try {
        await webpush.sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, JSON.stringify({ title: String(body.title).slice(0, 255), body: String(body.message).slice(0, 2000) }));
        sent += 1;
      } catch (error) {
        if (error.statusCode === 404 || error.statusCode === 410) await supabaseRequest(`push_subscriptions?id=eq.${subscription.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ enabled: false }) });
      }
    }
    return json(res, 200, { ok: true, sent, subscriptions: subscriptions?.length || 0 });
  } catch (error) { return handleError(res, error); }
};
