const { supabaseRequest, requireAdmin, isSchoolScopedAdmin, json, cors, handleError } = require('../_lib/supabase-admin');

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
      const year = Number(req.query?.year || new Date().getFullYear());
      if (!Number.isInteger(year) || year < 2000 || year > 2100) return json(res, 400, { error: 'Tahun tidak sah.' });
      const schoolScope = isSchoolScopedAdmin(admin) ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';
      const calendar = await supabaseRequest(`school_calendar?select=*&year=eq.${year}${schoolScope}&order=calendar_date.asc`);
      return json(res, 200, { calendar });
    }
    const body = parseBody(req);
    const schoolScope = isSchoolScopedAdmin(admin) ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';
    if (req.method === 'DELETE') {
      if (!body.calendar_date) return json(res, 400, { error: 'Tarikh diperlukan.' });
      await supabaseRequest(`school_calendar?calendar_date=eq.${encodeURIComponent(body.calendar_date)}${schoolScope}`, { method: 'DELETE' });
      return json(res, 200, { ok: true });
    }
    if (req.method !== 'PUT') return json(res, 405, { error: 'Method tidak disokong.' });
    const allowed = ['working_day', 'non_working_day', 'public_holiday', 'school_holiday', 'special_holiday', 'event_day', 'other'];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.calendar_date) || !allowed.includes(body.day_type)) {
      return json(res, 400, { error: 'Tarikh atau jenis hari tidak sah.' });
    }
    const row = {
      calendar_date: body.calendar_date,
      day_type: body.day_type,
      is_working_day: Boolean(body.is_working_day),
      description: String(body.description || '').trim().slice(0, 500) || null,
      updated_by: admin.id,
      updated_at: new Date().toISOString(),
      ...(isSchoolScopedAdmin(admin) ? { school_id: admin.school_id } : {}),
    };
    await supabaseRequest('school_calendar', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(row),
    });
    await supabaseRequest('audit_logs', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        user_id: admin.id,
        ...(isSchoolScopedAdmin(admin) ? { school_id: admin.school_id } : {}),
        aktiviti: 'Kemaskini takwim sekolah',
        metadata: row,
      }),
    });
    return json(res, 200, { ok: true });
  } catch (error) {
    return handleError(res, error);
  }
};