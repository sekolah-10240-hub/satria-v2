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
        supabaseRequest('notification_settings?select=*&order=created_at.asc'),
        supabaseRequest('notification_weekly_schedule?select=*&order=day_of_week.asc'),
      ]);
      const users = await supabaseRequest('users?select=id,nama,kategori,role&status=eq.aktif&role=neq.admin&order=nama.asc');
      return json(res, 200, { settings, schedule, users });
    }

    if (req.method === 'DELETE') {
      const body = parseBody(req);
      if (!body.id) return json(res, 400, { error: 'ID reminder diperlukan.' });

      await supabaseRequest(
        `notification_settings?id=eq.${encodeURIComponent(body.id)}&notification_type=eq.scheduled_reminder`,
        { method: 'DELETE', headers: { Prefer: 'return=minimal' } }
      );
      return json(res, 200, { ok: true });
    }

    if (req.method !== 'PUT') {
      return json(res, 405, { error: 'Method tidak disokong.' });
    }

    const body = parseBody(req);
    const schedule = Array.isArray(body.schedule) ? body.schedule : [];

    if (schedule.length !== 7) {
      return json(res, 400, { error: 'Konfigurasi reminder tidak lengkap.' });
    }

    if (body.setting) {
      const setting = body.setting;

      if (
        !['individu', 'semua', 'guru', 'akp'].includes(setting.recipient_mode) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(setting.reminder_time) ||
        !String(setting.message || '').trim()
      ) {
        return json(res, 400, { error: 'Penerima, masa atau mesej reminder tidak sah.' });
      }

      if (setting.recipient_mode === 'individu' && !setting.recipient_user_id) {
        return json(res, 400, { error: 'Pilih seorang penerima.' });
      }

      const reminderRow = {
        role: 'guru',
        notification_type: 'scheduled_reminder',
        reminder_time: setting.reminder_time,
        message: String(setting.message).trim().slice(0, 2000),
        enabled: Boolean(setting.enabled),
        recipient_mode: setting.recipient_mode,
        recipient_user_id: setting.recipient_mode === 'individu' ? setting.recipient_user_id : null,
        updated_by: admin.id,
        updated_at: new Date().toISOString(),
      };

      if (setting.id && !String(setting.id).startsWith('new-')) {
        await supabaseRequest(
          `notification_settings?id=eq.${encodeURIComponent(setting.id)}&notification_type=eq.scheduled_reminder`,
          {
            method: 'PATCH',
            headers: { Prefer: 'return=minimal' },
            body: JSON.stringify(reminderRow),
          }
        );
      } else {
        await supabaseRequest('notification_settings', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify(reminderRow),
        });
      }
      } else if (Array.isArray(body.settings) && body.settings.length) {
        for (const item of body.settings) {
          if (
            !['guru', 'akp'].includes(item.role) ||
            item.notification_type !== 'punch_in_reminder' ||
            !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.reminder_time)
          ) {
            return json(res, 400, { error: 'Tetapan punch-in reminder tidak sah.' });
          }

          const reminderRow = {
            role: item.role,
            notification_type: 'punch_in_reminder',
            reminder_time: item.reminder_time,
            message: String(item.message || '').trim().slice(0, 2000),
            enabled: Boolean(item.enabled),
            updated_by: admin.id,
            updated_at: new Date().toISOString(),
          };

          let existingId = null;

          if (item.id && !String(item.id).startsWith('new-')) {
            existingId = item.id;
          } else {
            const existing = await supabaseRequest(
              `notification_settings?select=id&role=eq.${encodeURIComponent(item.role)}&notification_type=eq.punch_in_reminder&limit=1`
            );
            existingId = existing?.[0]?.id || null;
          }

          if (existingId) {
            await supabaseRequest(
              `notification_settings?id=eq.${encodeURIComponent(existingId)}&notification_type=eq.punch_in_reminder`,
              {
                method: 'PATCH',
                headers: { Prefer: 'return=minimal' },
                body: JSON.stringify(reminderRow),
              }
            );
          } else {
            await supabaseRequest('notification_settings', {
              method: 'POST',
              headers: { Prefer: 'return=minimal' },
              body: JSON.stringify(reminderRow),
            });
          }
        }
    } else {
      return json(res, 400, { error: 'Tetapan reminder tidak diberikan.' });
    }

    for (const item of schedule) {
      const day = Number(item.day_of_week);
      if (!Number.isInteger(day) || day < 0 || day > 6) {
        return json(res, 400, { error: 'Hari reminder tidak sah.' });
      }

      await supabaseRequest(`notification_weekly_schedule?day_of_week=eq.${day}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          enabled: Boolean(item.enabled),
          updated_by: admin.id,
          updated_at: new Date().toISOString(),
        }),
      });
    }

    await supabaseRequest('audit_logs', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        user_id: admin.id,
        aktiviti: 'Kemaskini reminder push',
        metadata: {
          setting: body.setting || null,
          settings: Array.isArray(body.settings) ? body.settings : null,
          schedule,
        },
      }),
    });

    return json(res, 200, { ok: true });
  } catch (error) {
    return handleError(res, error);
  }
};
