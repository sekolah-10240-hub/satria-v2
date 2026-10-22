const webpush = require('web-push');
const { supabaseRequest, requireAdmin, isSchoolScopedAdmin, json, cors, handleError } = require('../_lib/supabase-admin');

async function handlePushNotification(req, res) {
  try {
    cors(req, res);
    if (req.method === 'OPTIONS') return res.status(204).end();
    const admin = await requireAdmin(req);
    if (req.method !== 'POST') return json(res, 405, { error: 'Method tidak disokong.' });
    if (!process.env.VAPID_PRIVATE_KEY || !process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_SUBJECT) return json(res, 503, { error: 'VAPID push belum dikonfigurasi.' });
    const body = req.body && typeof req.body === 'object' ? req.body : JSON.parse(req.body || '{}');
    const requestedIds = Array.isArray(body.user_ids) ? [...new Set(body.user_ids.filter(Boolean))] : [];
    if (requestedIds.some(id => typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id))) {
      return json(res, 400, { error: 'Senarai penerima tidak sah.' });
    }
    const userIds = requestedIds;
    if (!userIds.length || !body.title || !body.message) return json(res, 400, { error: 'Penerima, tajuk dan mesej diperlukan.' });
    const schoolScope = isSchoolScopedAdmin(admin) ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';
    if (schoolScope) {
      const eligibleUsers = await supabaseRequest(
        `users?select=id&id=in.(${userIds.join(',')})&school_id=eq.${encodeURIComponent(admin.school_id)}&limit=${userIds.length}`,
      );
      if (eligibleUsers?.length !== userIds.length) return json(res, 403, { error: 'Penerima mesti daripada sekolah pentadbir.' });
    }
    const subscriptions = await supabaseRequest(`push_subscriptions?select=*&enabled=eq.true&user_id=in.(${userIds.join(',')})${schoolScope}`);
    webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
    let sent = 0;
    for (const subscription of subscriptions || []) {
      try {
        await webpush.sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, JSON.stringify({ title: String(body.title).slice(0, 255), body: String(body.message).slice(0, 2000) }));
        sent += 1;
      } catch (error) {
        if (error.statusCode === 404 || error.statusCode === 410) await supabaseRequest(`push_subscriptions?id=eq.${subscription.id}${schoolScope}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ enabled: false }) });
      }
    }
    return json(res, 200, { ok: true, sent, subscriptions: subscriptions?.length || 0 });
  } catch (error) { return handleError(res, error); }
};



async function handleTestReminder(req, res) {
  try {
    cors(req, res);
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') return json(res, 405, { error: 'Method tidak disokong.' });
    const admin = await requireAdmin(req);
    if (!process.env.VAPID_PRIVATE_KEY || !process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_SUBJECT) return json(res, 503, { error: 'VAPID push belum dikonfigurasi.' });
    const body = req.body && typeof req.body === 'object' ? req.body : JSON.parse(req.body || '{}');
    if (!body.user_id) return json(res, 400, { error: 'Pengguna ujian diperlukan.' });
    const schoolScope = isSchoolScopedAdmin(admin) ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';
    const [users, subscriptions] = await Promise.all([
      supabaseRequest(`users?select=id,nama,kategori,school_id&status=eq.aktif&id=eq.${encodeURIComponent(body.user_id)}${schoolScope}&limit=1`),
      supabaseRequest(`push_subscriptions?select=*&user_id=eq.${encodeURIComponent(body.user_id)}&enabled=eq.true${schoolScope}`),
    ]);
    const user = users?.[0];
    if (!user) return json(res, 404, { error: 'Pengguna tidak dijumpai.' });
    if (!subscriptions?.length) return json(res, 400, { error: 'Pengguna belum mendaftarkan push notification.' });
    webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
    const message = `Ini ialah ujian reminder untuk ${user.nama}.`;
    await supabaseRequest('notifications', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: user.id, title: 'Ujian Reminder', message, type: 'punch_in_reminder', ...(isSchoolScopedAdmin(admin) ? { school_id: admin.school_id } : {}) }) });
    for (const subscription of subscriptions) {
      await webpush.sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, JSON.stringify({ title: 'Ujian Reminder', body: message }));
    }
    await supabaseRequest('audit_logs', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: admin.id, aktiviti: 'Ujian reminder push', metadata: { target_user_id: user.id }, ...(isSchoolScopedAdmin(admin) ? { school_id: admin.school_id } : {}) }) });
    return json(res, 200, { ok: true });
  } catch (error) {
    return handleError(res, error);
  }
};

module.exports = async (req, res) => {
  const route = req.query?.admin_push_route;

  if (route === 'notification') return handlePushNotification(req, res);
  if (route === 'test-reminder') return handleTestReminder(req, res);

  return res.status(404).json({ error: 'Admin push route tidak sah.' });
};
