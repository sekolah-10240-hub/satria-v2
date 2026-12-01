const webpush = require('web-push');
const { supabaseRequest, json, cors, handleError } = require('./_lib/supabase-admin');
const { getActiveLeaveUserIds } = require('./_lib/reminder-exclusions');
const { deleteSelfies, SELFIE_RETENTION_MS } = require('./_lib/supabase-storage');

const TIME_ZONE = 'Asia/Kuala_Lumpur';
const MAX_REMINDER_DELAY_MINUTES = 15;
const SELFIE_CLEANUP_BATCH_SIZE = 100;

function malaysiaNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date()).reduce((acc, part) => ({ ...acc, [part.type]: part.value }), {});
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  return { date, time: `${parts.hour}:${parts.minute}`, day: new Date(`${date}T00:00:00Z`).getUTCDay() };
}

function renderMessage(template, user, time, date) {
  const role = user.kategori || user.role;
  return String(template)
    .replaceAll('{nama}', user.nama || '')
    .replaceAll('{role}', role || '')
    .replaceAll('{masa}', time)
    .replaceAll('{tarikh}', date);
}

function validCron(req) {
  const secret = process.env.REMINDER_CRON_SECRET?.trim();
  const auth = req.headers.authorization?.trim();

  if (!secret || !auth) return false;

  const match = auth.match(/^Bearer\s+(.+)$/i);
  return Boolean(match) && match[1].trim() === secret;
}

async function handleReminders(req, res) {
  try {
    if (req.method !== 'GET') return json(res, 405, { error: 'Method tidak disokong.' });
    if (!process.env.REMINDER_CRON_SECRET) return json(res, 503, { error: 'REMINDER_CRON_SECRET belum dikonfigurasi.' });
    if (!validCron(req)) return json(res, 401, { error: 'Cron authorization gagal.' });
    if (!process.env.VAPID_PRIVATE_KEY || !process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_SUBJECT) {
      return json(res, 503, { error: 'VAPID push belum dikonfigurasi.' });
    }
    webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);

    const now = malaysiaNow();
    const [settings, weekly, calendar, nationalHoliday] = await Promise.all([
      supabaseRequest('notification_settings?select=*&notification_type=eq.scheduled_reminder&enabled=eq.true'),
      supabaseRequest(`notification_weekly_schedule?select=*&day_of_week=eq.${now.day}&limit=1`),
      supabaseRequest(`school_calendar?select=*&calendar_date=eq.${now.date}&school_id=not.is.null&limit=1`),
      supabaseRequest(`school_calendar?select=id&calendar_date=eq.${now.date}&school_id=is.null&is_working_day=eq.false&limit=1`),
    ]);
    if (nationalHoliday?.length) return json(res, 200, { ok: true, sent: 0, skipped: 'public_holiday', date: now.date });

    const dayIsWorking = calendar?.[0] ? calendar[0].is_working_day : Boolean(weekly?.[0]?.enabled);
    if (!dayIsWorking) return json(res, 200, { ok: true, sent: 0, skipped: 'non_working_day', date: now.date });

    const currentMinutes = Number(now.time.slice(0, 2)) * 60 + Number(now.time.slice(3, 5));
    const activeSettings = settings.filter((item) => {
      const reminderTime = String(item.reminder_time).slice(0, 5);
      const reminderMinutes = Number(reminderTime.slice(0, 2)) * 60 + Number(reminderTime.slice(3, 5));
      const delayMinutes = currentMinutes - reminderMinutes;
      return delayMinutes >= 0 && delayMinutes < MAX_REMINDER_DELAY_MINUTES;
    });
    if (!activeSettings.length) return json(res, 200, { ok: true, sent: 0, skipped: 'no_schedule', date: now.date });

    const users = await supabaseRequest('users?select=id,nama,role,kategori,status&status=eq.aktif');
    const targetMap = new Map();
    for (const setting of activeSettings) {
      for (const user of users) {
        const matches = setting.recipient_mode === 'semua'
          || (setting.recipient_mode === 'individu' && user.id === setting.recipient_user_id)
          || (setting.recipient_mode === 'guru' && (user.kategori || user.role) === 'guru')
          || (setting.recipient_mode === 'akp' && (user.kategori || user.role) === 'akp');
        if (matches) targetMap.set(`${setting.id}:${user.id}`, { setting, user });
      }
    }
    const targets = [...targetMap.values()];
    if (!targets.length) return json(res, 200, { ok: true, sent: 0, skipped: 'no_users', date: now.date });

    const userIds = [...new Set(targets.map(({ user }) => user.id))];
    const [attendance, subscriptions, leaveRecords] = await Promise.all([
      supabaseRequest(`attendance?select=user_id&tarikh=eq.${now.date}&punch_type=eq.masuk_sekolah&user_id=in.(${userIds.join(',')})`),
      supabaseRequest(`push_subscriptions?select=*&enabled=eq.true&user_id=in.(${userIds.join(',')})`),
      supabaseRequest(`leave_records?select=user_id,jenis,status,tarikh_mula,tarikh_tamat&user_id=in.(${userIds.join(',')})&tarikh_mula=lte.${now.date}&tarikh_tamat=gte.${now.date}`),
    ]);
    const punched = new Set((attendance || []).map((item) => item.user_id));
    const onLeave = getActiveLeaveUserIds(leaveRecords || [], now.date);
    const subscriptionsByUser = new Map();
    for (const subscription of subscriptions || []) {
      const list = subscriptionsByUser.get(subscription.user_id) || [];
      list.push(subscription);
      subscriptionsByUser.set(subscription.user_id, list);
    }

    if (req.query?.dry_run === '1') {
      return json(res, 200, {
        ok: true,
        dry_run: true,
        date: now.date,
        time: now.time,
        recipient_modes: activeSettings.map((item) => item.recipient_mode),
        eligible_users: targets.filter(({ user }) => !punched.has(user.id) && !onLeave.has(user.id) && (subscriptionsByUser.get(user.id) || []).length).length,
      });
    }

    let sent = 0;
    for (const { setting, user } of targets) {
      if (punched.has(user.id)) continue;
      if (onLeave.has(user.id)) continue;
      const userSubscriptions = subscriptionsByUser.get(user.id) || [];
      if (!userSubscriptions.length) continue;
      const claimed = await supabaseRequest('reminder_deliveries?on_conflict=user_id,reminder_date,notification_type', {
        method: 'POST',
        headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
        body: JSON.stringify({ user_id: user.id, reminder_date: now.date, notification_type: `scheduled_reminder:${setting.id}` }),
      });
      if (!claimed?.length) continue;

      const message = renderMessage(setting.message, user, String(setting.reminder_time).slice(0, 5), now.date);
      const isPunchOutReminder = /punch\s*out/i.test(message);
      const notificationTitle = isPunchOutReminder ? 'Peringatan Punch Out' : 'Peringatan Punch In';
      await supabaseRequest('notifications', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ user_id: user.id, title: notificationTitle, message, type: isPunchOutReminder ? 'punch_out_reminder' : 'punch_in_reminder' }),
      });

      for (const subscription of userSubscriptions) {
        try {
          await webpush.sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } }, JSON.stringify({ title: notificationTitle, body: message }));
        } catch (error) {
          if (error.statusCode === 404 || error.statusCode === 410) {
            await supabaseRequest(`push_subscriptions?id=eq.${subscription.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ enabled: false }) });
          } else {
            console.error('Push gagal:', error.message);
          }
        }
      }
      sent += 1;
    }
    return json(res, 200, { ok: true, sent, date: now.date, time: now.time });
  } catch (error) {
    return handleError(res, error);
  }
};

async function handleEmergencySelfieCleanup(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
  if (!process.env.REMINDER_CRON_SECRET?.trim()) {
    return json(res, 503, { error: 'REMINDER_CRON_SECRET belum dikonfigurasi.' });
  }
  if (!validCron(req)) return json(res, 401, { error: 'Cron authorization gagal.' });

  try {
    const cutoff = new Date(Date.now() - SELFIE_RETENTION_MS).toISOString();
    const expired = await supabaseRequest(
      `emergency_requests?select=id,selfie_storage_path&created_at=lte.${encodeURIComponent(cutoff)}&selfie_storage_path=not.is.null&order=created_at.asc&limit=${SELFIE_CLEANUP_BATCH_SIZE}`,
    );
    if (!Array.isArray(expired)) throw new Error('Respons senarai selfie tamat tempoh tidak sah.');
    if (!expired.length) return json(res, 200, { ok: true, deleted: 0 });

    for (const row of expired) {
      if (typeof row.id !== 'string' || typeof row.selfie_storage_path !== 'string' || !row.selfie_storage_path) {
        throw new Error('Rekod selfie tamat tempoh tidak sah.');
      }
    }

    await deleteSelfies(expired.map(row => row.selfie_storage_path));
    const requestIds = expired.map(row => encodeURIComponent(row.id)).join(',');
    await supabaseRequest(
      `emergency_requests?id=in.(${requestIds})&selfie_storage_path=not.is.null`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ selfie_storage_path: null }),
      },
    );

    return json(res, 200, { ok: true, deleted: expired.length });
  } catch (error) {
    console.error('Pembersihan selfie kecemasan gagal:', error);
    return json(res, 503, { error: 'Selfie tamat tempoh belum dapat dipadam. Scheduler akan mencuba semula.' });
  }
}

async function handlePushConfig(req, res) {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return json(res, 405, { error: 'Method tidak disokong.' });
  if (!process.env.VAPID_PUBLIC_KEY) return json(res, 503, { error: 'Push notification belum dikonfigurasi.' });
  return json(res, 200, { publicKey: process.env.VAPID_PUBLIC_KEY });
}

async function handlePushSubscription(req, res) {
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
    await supabaseRequest('push_subscriptions?on_conflict=user_id,endpoint', {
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
}

module.exports = async (req, res) => {
  const route = req.query?.push_route;

  if (route === 'config') return handlePushConfig(req, res);
  if (route === 'subscription') return handlePushSubscription(req, res);
  if (route === 'reminders') return handleReminders(req, res);
  if (route === 'cleanup-emergency-selfies') return handleEmergencySelfieCleanup(req, res);

  return json(res, 404, { error: 'Push route tidak sah.' });
};
