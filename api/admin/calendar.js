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
    const scoped = isSchoolScopedAdmin(admin);
    // Super admin menguruskan cuti Kementerian (school_id NULL); school admin hanya cuti sekolahnya.
    const ownScope = scoped ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '&school_id=is.null';
    if (req.method === 'GET') {
      const year = Number(req.query?.year || new Date().getFullYear());
      if (!Number.isInteger(year) || year < 2000 || year > 2100) return json(res, 400, { error: 'Tahun tidak sah.' });
      const visible = scoped ? `&or=(school_id.is.null,school_id.eq.${encodeURIComponent(admin.school_id)})` : '&school_id=is.null';
      const calendar = await supabaseRequest(`school_calendar?select=*&year=eq.${year}${visible}&order=calendar_date.asc`);
      return json(res, 200, { calendar });
    }
    const body = parseBody(req);
    const dateRe = /^\d{4}-\d{2}-\d{2}$/;
    const start = body.calendar_date;
    const end = body.end_date || body.calendar_date;
    const dates = [];
    if (dateRe.test(start) && dateRe.test(end)) {
      const cursor = new Date(`${start}T00:00:00Z`);
      const last = new Date(`${end}T00:00:00Z`);
      while (cursor <= last && dates.length <= 366) {
        dates.push(cursor.toISOString().slice(0, 10));
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }
    }
    if (!dates.length || dates.length > 366) return json(res, 400, { error: 'Julat tarikh tidak sah (maksimum 366 hari).' });
    const rangeFilter = `calendar_date=in.(${dates.join(',')})${ownScope}`;
    if (req.method === 'DELETE') {
      await supabaseRequest(`school_calendar?${rangeFilter}`, { method: 'DELETE' });
      return json(res, 200, { ok: true });
    }
    if (req.method !== 'PUT') return json(res, 405, { error: 'Method tidak disokong.' });
    const allowed = ['working_day', 'non_working_day', 'public_holiday', 'school_holiday', 'special_holiday', 'event_day', 'other'];
    if (!allowed.includes(body.day_type)) {
      return json(res, 400, { error: 'Jenis hari tidak sah.' });
    }
    const rows = dates.map((date) => ({
      calendar_date: date,
      day_type: body.day_type,
      is_working_day: Boolean(body.is_working_day),
      holiday_type: String(body.holiday_type || '').trim().slice(0, 120) || null,
      description: String(body.description || '').trim().slice(0, 500) || null,
      updated_by: admin.id,
      updated_at: new Date().toISOString(),
      school_id: scoped ? admin.school_id : null,
    }));
    await supabaseRequest(`school_calendar?${rangeFilter}`, { method: 'DELETE' });
    await supabaseRequest('school_calendar', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(rows),
    });
    await supabaseRequest('audit_logs', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        user_id: admin.id,
        ...(isSchoolScopedAdmin(admin) ? { school_id: admin.school_id } : {}),
        aktiviti: scoped ? 'Kemaskini takwim sekolah' : 'Kemaskini takwim cuti Kementerian',
        metadata: { ...rows[0], hari: rows.length },
      }),
    });
    return json(res, 200, { ok: true });
  } catch (error) {
    return handleError(res, error);
  }
};