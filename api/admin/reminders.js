const { supabaseRequest, requireAdmin, json, cors, handleError } = require('../_lib/supabase-admin');

function parseBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}

module.exports = async (req, res) => {
  try {
    cors(req, res);
    if (req.method === 'OPTIONS') return res.status(204).end();
    const admin = await requireAdmin(req);
    if (admin.role === 'admin_school') return json(res, 403, { error: 'Pentadbir Sekolah tidak dibenarkan mengurus reminder.' });
    if (req.method === 'GET') {
      const [settings, schedule] = await Promise.all([
        supabaseRequest('notification_settings?select=*&notification_type=eq.scheduled_reminder&order=created_at.asc'),
        supabaseRequest('notification_weekly_schedule?select=*&order=day_of_week.asc'),
      ]);
      const users = await supabaseRequest('users?select=id,nama,kategori,role&status=eq.aktif&order=nama.asc');
      return json(res, 200, { settings, schedule, users });
    }
    if (req.method === 'DELETE') {
      const body = parseBody(req);
      if (!body.id) return json(res, 400, { error: 'ID reminder diperlukan.' });
      await supabaseRequest(`notification_settings?id=eq.${encodeURIComponent(body.id)}`, {
        method: 'DELETE',
        headers: { Prefer: 'return=minimal' },
      });
      return json(res, 200, { ok: true });
    }
    if (req.method !== 'PUT') return json(res, 405, { error: 'Method tidak disokong.' });

    const body = parseBody(req);
    const setting = body.setting;
    const schedule = Array.isArray(body.schedule) ? body.schedule : [];
    if (!setting || schedule.length !== 7) {
      return json(res, 400, { error: 'Konfigurasi reminder tidak lengkap.' });
    }

    if (!['individu', 'semua', 'guru', 'akp'].includes(setting.recipient_mode)
      || !/^([01]\d|2[0-3]):[0-5]\d$/.test(setting.reminder_time)
      || !String(setting.message || '').trim()) {
      return json(res, 400, { error: 'Penerima, masa atau mesej reminder tidak sah.' });
    }
    if (setting.recipient_mode === 'individu' && !setting.recipient_user_id) return json(res, 400, { error: 'Pilih seorang penerima.' });

    const reminderRow = {
      role: 'guru', notification_type: 'scheduled_reminder',
      reminder_time: setting.reminder_time,
      message: String(setting.message).trim().slice(0, 2000),
      enabled: Boolean(setting.enabled), recipient_mode: setting.recipient_mode,
      recipient_user_id: setting.recipient_mode === 'individu' ? setting.recipient_user_id : null,
      updated_by: admin.id, updated_at: new Date().toISOString(),
    };
    if (setting.id && !String(setting.id).startsWith('new-')) {
      await supabaseRequest(`notification_settings?id=eq.${encodeURIComponent(setting.id)}`, {
        method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(reminderRow),
      });
    } else {
      await supabaseRequest('notification_settings', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(reminderRow),
      });
    }

    for (const item of schedule) {
      const day = Number(item.day_of_week);
      if (!Number.isInteger(day) || day < 0 || day > 6) return json(res, 400, { error: 'Hari reminder tidak sah.' });
      await supabaseRequest(`notification_weekly_schedule?day_of_week=eq.${day}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ enabled: Boolean(item.enabled), updated_by: admin.id, updated_at: new Date().toISOString() }),
      });
    }

    await supabaseRequest('audit_logs', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ user_id: admin.id, aktiviti: 'Kemaskini reminder push', metadata: { setting, schedule } }),
    });
    return json(res, 200, { ok: true });
  } catch (error) {
    return handleError(res, error);
  }
};
