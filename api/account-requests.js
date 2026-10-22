const { createHmac } = require('node:crypto');
const { supabaseRequest, json, cors } = require('./_lib/supabase-admin');
const { enabled, body, applicant, errorResponse, fail } = require('./_lib/account-requests');

module.exports = async (req, res) => {
  cors(req, res);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET') {
    try {
      const schools = await supabaseRequest('schools?select=id,name&status=eq.active&order=name.asc&limit=500');
      return json(res, 200, { enabled: enabled(), school_registration_enabled: true, schools });
    } catch {
      return json(res, 503, { error: 'Senarai sekolah tidak dapat dimuatkan.' });
    }
  }
  if (req.method !== 'POST') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
  try {
    const input = body(req);
    if (input.type === 'school') {
      const data = {
        school_name: String(input.school_name || '').trim().slice(0, 255),
        registration_no: String(input.registration_no || '').trim().slice(0, 100) || null,
        nama: String(input.nama || '').trim().slice(0, 255),
        no_kp: String(input.no_kp || '').replace(/\D/g, ''),
        jawatan: String(input.jawatan || '').trim().slice(0, 255) || null,
        telefon: String(input.telefon || '').trim().slice(0, 20) || null,
        emel: String(input.emel || '').trim().slice(0, 255) || null,
        password: String(input.password || ''),
      };
      if (!data.school_name || !data.nama || !/^\d{12}$/.test(data.no_kp)) fail('Nama sekolah, nama pemohon atau No. KP tidak sah.');
      if (data.password.length < 12 || data.password.length > 1024) fail('Kata laluan Admin Sistem mesti sekurang-kurangnya 12 aksara.');
      const result = await supabaseRequest('rpc/submit_school_admin_request', { method: 'POST', body: JSON.stringify({ p_data: data }) });
      if (result?.duplicate) fail('Sekolah ini sudah berdaftar atau mempunyai permohonan.', 409);
      return json(res, 202, { message: 'Permohonan sekolah diterima untuk semakan Super Admin.' });
    }
    if (!enabled()) fail('Permohonan akaun belum dibuka. Sila hubungi admin.', 503);
    const data = applicant(input);
    data.school_id = String(input.school_id || '').trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.school_id)) fail('Pilih sekolah tempat anda berkhidmat.');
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
