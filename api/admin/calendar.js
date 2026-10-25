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
    if (req.method === 'POST' && body.action === 'bulk-import') {
      if (scoped) return json(res, 403, { error: 'Import pukal hanya untuk Super Admin.' });
      const dateRe = /^\d{4}-\d{2}-\d{2}$/;
      const entries = Array.isArray(body.entries) ? body.entries : [];
      if (!entries.length || entries.length > 500) return json(res, 400, { error: 'Bilangan baris mesti antara 1 dan 500.' });
      const byDate = new Map();
      for (const [index, entry] of entries.entries()) {
        const start = entry?.start;
        const end = entry?.end || entry?.start;
        const valid = dateRe.test(start) && dateRe.test(end)
          && new Date(`${start}T00:00:00Z`).toISOString().slice(0, 10) === start
          && new Date(`${end}T00:00:00Z`).toISOString().slice(0, 10) === end && end >= start;
        if (!valid) return json(res, 400, { error: `Baris ${index + 1}: tarikh tidak sah.` });
        const type = String(entry.holiday_type || '').trim().slice(0, 120);
        if (!type) return json(res, 400, { error: `Baris ${index + 1}: jenis cuti diperlukan.` });
        const working = Boolean(entry.is_working_day);
        const cursor = new Date(`${start}T00:00:00Z`);
        const last = new Date(`${end}T00:00:00Z`);
        while (cursor <= last) {
          if (byDate.size >= 2000) return json(res, 400, { error: 'Jumlah hari melebihi had 2000.' });
          byDate.set(cursor.toISOString().slice(0, 10), {
            calendar_date: cursor.toISOString().slice(0, 10),
            day_type: working ? 'event_day' : 'public_holiday',
            is_working_day: working,
            holiday_type: working ? null : type,
            description: String(entry.description || (working ? type : '')).trim().slice(0, 500) || null,
            updated_by: admin.id,
            updated_at: new Date().toISOString(),
            school_id: null,
          });
          cursor.setUTCDate(cursor.getUTCDate() + 1);
        }
      }
      const rows = [...byDate.values()];
      for (let i = 0; i < rows.length; i += 200) {
        const chunk = rows.slice(i, i + 200);
        await supabaseRequest(`school_calendar?calendar_date=in.(${chunk.map((r) => r.calendar_date).join(',')})&school_id=is.null`, { method: 'DELETE' });
        await supabaseRequest('school_calendar', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(chunk) });
      }
      await supabaseRequest('audit_logs', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ user_id: admin.id, aktiviti: 'Import pukal cuti Kementerian', metadata: { baris: entries.length, hari: rows.length } }),
      });
      return json(res, 200, { ok: true, rows: entries.length, days: rows.length });
    }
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