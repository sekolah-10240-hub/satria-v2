const { supabaseRequest, requireAdmin, requireSchoolAdmin, json, cors } = require('../_lib/supabase-admin');
const { body, fail, errorResponse } = require('../_lib/account-requests');

module.exports = async (req, res) => {
  cors(req, res);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  try {
    if (req.method === 'GET' && req.query?.mode === 'access') {
      const user = await requireSchoolAdmin(req);
      return json(res, 200, { user });
    }
    await requireAdmin(req);
    if (req.method !== 'POST') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
    const input = body(req);
    const restore = input.mode === 'restore';
    if (!['create', 'restore'].includes(input.mode)) fail('Operasi tidak sah.');
    const rows = restore ? input.users : [input.user];
    if (!Array.isArray(rows) || !rows.length || rows.length > 100) fail('Hantar 1 hingga 100 pengguna sahaja.');
    for (const user of rows) {
      if (!user || typeof user !== 'object' || Array.isArray(user) || typeof user.nama !== 'string' || !user.nama.trim() || user.nama.length > 255 || !/^\d{12}$/.test(user.no_kp || '')) fail('Nama atau No. KP pengguna tidak sah.');
      if (user.role !== undefined && !['guru','admin'].includes(user.role)) fail('Peranan tidak sah.');
      if (user.status !== undefined && !['aktif','tidak_aktif'].includes(user.status)) fail('Status tidak sah.');
      // Reject unexpected keys instead of silently dropping backup fields.
      const fields = ['id','nama','no_kp','jawatan','role','status','kategori','bahagian','telefon','emel','avatar_url','jabatan','biometric_exemption','school_admin_access','arkib_pada','sebab_arkib','arkib_oleh','created_at','updated_at'];
      if (Object.keys(user).some(key => !fields.includes(key))) fail('Medan pengguna tidak dikenali.');
    }
    const data = await supabaseRequest('users', {
      method: 'POST', headers: { Prefer: restore ? 'resolution=merge-duplicates,return=representation' : 'return=representation' },
      body: JSON.stringify(restore ? rows : rows[0]),
    });
    return json(res, 200, { data: restore ? data : data?.[0] });
  } catch (error) {
    if (error.status === 409) error.message = 'Pengguna sudah wujud. Sila semak No. KP.';
    return errorResponse(res, error);
  }
};
