const webpush = require('web-push');
const { supabaseRequest, requireAdmin, json, cors, handleError } = require('../_lib/supabase-admin');

module.exports = async (req, res) => {
  try {
    cors(req, res);
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') return json(res, 405, { error: 'Method tidak disokong.' });
    const admin = await requireAdmin(req);
    if (admin.role === 'admin_school') return json(res, 403, { error: 'Pentadbir Sekolah tidak dibenarkan menghantar ujian reminder.' });
    if (!process.env.VAPID_PRIVATE_KEY || !process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_SUBJECT) return json(res, 503, { error: 'VAPID push belum dikonfigurasi.' });
    const body = req.body && typeof req.body === 'object' ? req.body : JSON.parse(req.body || '{}');
    if (!body.user_id) return json(res, 400, { error: 'Pengguna ujian diperlukan.' });
    const [users, subscriptions] = await Promise.all([
      supabaseRequest(`users?select=id,nama,kategori&status=eq.aktif&id=eq.${encodeURIComponent(body.user_id)}&limit=1`),
      supabaseRequest(`push_subscriptions?select=*&user_id=eq.${encodeURIComponent(body.user_id)}&enabled=eq.true`),
    ]);
    const user = users?.[0];
    if (!user) return json(res, 404, { error: 'Pengguna tidak dijumpai.' });
    if (!subscriptions?.length) return json(res, 400, { error: 'Pengguna belum mendaftarkan push notification.' });
    webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
    const message = `Ini ialah ujian reminder untuk ${user.nama}.`;
    await supabaseRequest('notifications', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: user.id, title: 'Ujian Reminder', message, type: 'punch_in_reminder' }) });
    for (const subscription of subscriptions) {
      await webpush.sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, JSON.stringify({ title: 'Ujian Reminder', body: message }));
    }
    await supabaseRequest('audit_logs', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: admin.id, aktiviti: 'Ujian reminder push', metadata: { target_user_id: user.id } }) });
    return json(res, 200, { ok: true });
  } catch (error) {
    return handleError(res, error);
  }
};
