const { supabaseRequest, requireSchoolAdmin, json, cors } = require('../_lib/supabase-admin');
const { enabled, body, text, fail, errorResponse } = require('../_lib/account-requests');

module.exports = async (req, res) => {
  cors(req, res);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  try {
    const admin = await requireSchoolAdmin(req);
    if (!enabled()) return json(res, 503, { error: 'Permohonan akaun belum dibuka.' });
    if (req.method === 'GET') {
      const status = req.query?.status || 'pending';
      if (!['pending', 'approved', 'rejected'].includes(status)) fail('Status tidak sah.');
      const offset = Number(req.query?.offset || 0);
      if (!Number.isSafeInteger(offset) || offset < 0) fail('Halaman tidak sah.');
      const data = await supabaseRequest(`account_requests?select=id,nama,no_kp,jawatan,telefon,emel,status,created_at,reviewed_at,reviewed_by,review_note,created_user_id&status=eq.${status}&order=created_at.asc,id.asc&limit=50&offset=${offset}`);
      return json(res, 200, { data });
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
    const input = body(req);
    if (typeof input.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.id)) fail('Permohonan tidak sah.');
    if (!['approved', 'rejected'].includes(input.decision)) fail('Keputusan tidak sah.');
    const note = text(input.note, 1000, input.decision === 'rejected');
    const result = await supabaseRequest('rpc/review_account_request', { method: 'POST', body: JSON.stringify({
      p_id: input.id, p_admin: admin.id, p_decision: input.decision, p_note: note,
    }) });
    if (result?.error) fail(result.error, 409);
    return json(res, 200, { data: result });
  } catch (error) { return errorResponse(res, error); }
};
