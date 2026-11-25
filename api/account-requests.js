const { createHmac } = require('node:crypto');
const { supabaseRequest, json, cors } = require('./_lib/supabase-admin');
const { enabled, body, applicant, errorResponse, fail } = require('./_lib/account-requests');

module.exports = async (req, res) => {
  cors(req, res);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET') {
    try {
      const [schools, settings] = await Promise.all([
        supabaseRequest('schools?select=id,name&status=eq.active&order=name.asc&limit=500'),
        supabaseRequest('school_registration_settings?select=require_approval&id=eq.true&limit=1'),
      ]);
      if (!settings?.length) fail('Tetapan pendaftaran sekolah belum dikonfigurasi.', 503);
      return json(res, 200, {
        enabled: enabled(),
        school_registration_enabled: true,
        system_admin_approval_required: settings[0].require_approval,
        schools,
      });
    } catch (error) {
      return errorResponse(res, error);
    }
  }
  if (req.method !== 'POST') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
  try {
    const input = body(req);
    if (input.type === 'school') {
      const data = {
        school_name: typeof input.school_name === 'string' ? input.school_name.trim().slice(0, 255) : '',
        registration_no: typeof input.registration_no === 'string' ? input.registration_no.trim().slice(0, 100) || null : null,
        nama: typeof input.nama === 'string' ? input.nama.trim().slice(0, 255) : '',
        no_kp: typeof input.no_kp === 'string' ? input.no_kp.replace(/\D/g, '') : '',
        jawatan: typeof input.jawatan === 'string' ? input.jawatan.trim().slice(0, 255) || null : null,
        telefon: typeof input.telefon === 'string' ? input.telefon.trim().slice(0, 20) || null : null,
        emel: typeof input.emel === 'string' ? input.emel.trim().slice(0, 255) || null : null,
        password: typeof input.password === 'string' ? input.password : '',
      };
      if (!data.school_name || !data.nama || !/^\d{12}$/.test(data.no_kp)) fail('Nama sekolah, nama pemohon atau No. KP tidak sah.');
      if (data.password.length < 12 || data.password.length > 1024) fail('Kata laluan Admin Sistem mesti sekurang-kurangnya 12 aksara.');
      const result = await supabaseRequest('rpc/submit_system_admin_request', {
        method: 'POST', body: JSON.stringify({ p_data: data }),
      });
      if (result?.duplicate) fail('Sekolah ini sudah berdaftar atau mempunyai permohonan.', 409);
      return json(res, 202, {
        status: result?.status || 'pending',
        message: result?.status === 'approved'
          ? 'Pendaftaran sekolah dan Admin Sistem diluluskan secara automatik. Anda boleh log masuk.'
          : 'Permohonan sekolah diterima untuk semakan Super Admin.',
      });
    }
    if (!enabled()) fail('Permohonan akaun belum dibuka. Sila hubungi admin.', 503);
    const { school_id: requestedSchoolId, ...applicantInput } = input;
    const data = applicant(applicantInput);
    data.school_id = typeof requestedSchoolId === 'string' ? requestedSchoolId.trim() : '';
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
