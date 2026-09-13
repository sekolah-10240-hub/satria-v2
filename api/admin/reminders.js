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
    if (req.method === 'GET') {
      const [settings, schedule] = await Promise.all([
        supabaseRequest('notification_settings?select=*&order=role.asc'),
        supabaseRequest('notification_weekly_schedule?select=*&order=day_of_week.asc'),
      ]);
      const users = await supabaseRequest('users?select=id,nama,kategori&status=eq.aktif&role=neq.admin&order=nama.asc');
      return json(res, 200, { settings, schedule, users });
    }
    if (req.method !== 'PUT') return json(res, 405, { error: 'Method tidak disokong.' });

    const body = parseBody(req);
    const settings = Array.isArray(body.settings) ? body.settings : [];
    const schedule = Array.isArray(body.schedule) ? body.schedule : [];
    if (!settings.length || schedule.length !== 7) {
      return json(res, 400, { error: 'Konfigurasi reminder tidak lengkap.' });
    }

    for (const item of settings) {
      if (!['guru', 'akp'].includes(item.role) || !item.notification_type || !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.reminder_time)) {
        return json(res, 400, { error: 'Role atau masa reminder tidak sah.' });
      }
      await supabaseRequest('notification_settings', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          role: item.role,
          notification_type: String(item.notification_type).trim().slice(0, 50),
          reminder_time: item.reminder_time,
          message: String(item.message || '').trim().slice(0, 2000),
          enabled: Boolean(item.enabled),
          updated_by: admin.id,
          updated_at: new Date().toISOString(),
        }),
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
      body: JSON.stringify({ user_id: admin.id, aktiviti: 'Kemaskini reminder push', metadata: { settings, schedule } }),
    });
    return json(res, 200, { ok: true });
  } catch (error) {
    return handleError(res, error);
  }
};