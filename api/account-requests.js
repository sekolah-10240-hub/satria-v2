const { createHmac } = require('node:crypto');
const { supabaseRequest, json } = require('./_lib/supabase-admin');
const { enabled, body, applicant, errorResponse, fail } = require('./_lib/account-requests');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return json(res, 200, { enabled: enabled() });
  if (req.method !== 'POST') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
  try {
    if (!enabled()) fail('Permohonan akaun belum dibuka. Sila hubungi admin.', 503);
    const data = applicant(body(req));
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!secret) fail('Perkhidmatan belum tersedia.', 503);
    // Vercel overwrites this header. Locally use the actual socket peer.
    const ip = process.env.VERCEL === '1'
      ? String(req.headers['x-vercel-forwarded-for'] || '').split(',')[0].trim()
      : req.socket?.remoteAddress;
    const source = createHmac('sha256', secret).update(ip || 'unknown').digest('hex');
    const result = await supabaseRequest('rpc/submit_account_request', {
      method: 'POST', body: JSON.stringify({ p_data: data, p_source: source }),
    });
    if (result?.limited) fail('Terlalu banyak permohonan. Sila cuba semula selepas satu jam.', 429);
    return json(res, 202, { message: 'Permintaan telah diterima. Jika maklumat ini layak untuk akaun baharu, admin akan menyemaknya. Hubungi admin untuk keputusan sebelum log masuk.' });
  } catch (error) { return errorResponse(res, error); }
};
