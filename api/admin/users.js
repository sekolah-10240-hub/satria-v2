const { supabaseRequest, requireAdmin, requireSchoolAdmin, isSchoolScopedAdmin, json, cors } = require('../_lib/supabase-admin');
const { body, fail, errorResponse } = require('../_lib/account-requests');
const handleAdminData = require('../_lib/admin-data');

module.exports = async (req, res) => {
  if (req.query?.data_path !== undefined || req.query?.path !== undefined) return handleAdminData(req, res);
  cors(req, res);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  try {
    if (req.method === 'GET' && req.query?.mode === 'access') {
      const user = await requireSchoolAdmin(req);
      return json(res, 200, { user });
    }
    const admin = await requireAdmin(req);
    if (req.method === 'GET' && req.query?.type === 'school-directory') {
      const path = admin.role === 'super_admin' && !admin.school_context
        ? 'schools?select=id,name&order=name.asc&limit=500'
        : admin.school_id
          ? `schools?select=id,name&id=eq.${encodeURIComponent(admin.school_id)}&limit=1`
          : null;
      if (!path) return json(res, 403, { error: 'Akaun admin belum dipautkan kepada sekolah.' });
      return json(res, 200, { data: await supabaseRequest(path) });
    }
    if (req.method === 'GET' && req.query?.type === 'school-users') {
      if (admin.role !== 'super_admin') return json(res, 403, { error: 'Akses Super Admin diperlukan.' });
      const schoolScope = isSchoolScopedAdmin(admin) ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';
      const data = await supabaseRequest(`users?select=id,nama,role,status,school_id,created_at&order=nama.asc&limit=1000${schoolScope}`);
      return json(res, 200, { data });
    }
    if (req.method === 'GET' && req.query?.action === 'emergency-requests') {
      const status = req.query.status ?? '';
      const offsetValue = req.query.offset ?? '0';
      if (typeof status !== 'string' || (status && !['menunggu_pengesahan', 'diluluskan', 'ditolak'].includes(status))) {
        fail('Status permohonan kecemasan tidak sah.');
      }
      if (typeof offsetValue !== 'string' || !/^\d+$/.test(offsetValue) || !Number.isSafeInteger(Number(offsetValue))) {
        fail('Halaman permohonan kecemasan tidak sah.');
      }
      const statusFilter = status ? `&status=eq.${encodeURIComponent(status)}` : '';
      const schoolScope = isSchoolScopedAdmin(admin) ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';
      const data = await supabaseRequest(
        `emergency_requests?select=*,users!emergency_requests_user_id_fkey(nama,no_kp,jawatan)&order=created_at.desc&limit=50&offset=${Number(offsetValue)}${statusFilter}${schoolScope}`,
      );
      return json(res, 200, { data });
    }
    if (req.method === 'GET') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
    if (req.method !== 'POST') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
    const input = body(req);
    if (req.query?.action === 'emergency-requests') {
      const validId = typeof input.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.id);
      if (!validId || !['diluluskan', 'ditolak'].includes(input.decision)) fail('Maklumat keputusan permohonan tidak sah.');
      if (Object.keys(input).some(key => !['id', 'decision', 'note'].includes(key))) fail('Medan permohonan tidak dibenarkan.');
      const note = input.note ?? '';
      if (typeof note !== 'string' || note.trim().length > 1000 || (input.decision === 'ditolak' && !note.trim())) {
        fail('Ulasan penolakan diperlukan dan tidak boleh melebihi 1000 aksara.');
      }
      const schoolScope = isSchoolScopedAdmin(admin) ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';
      const data = await supabaseRequest(
        `emergency_requests?id=eq.${encodeURIComponent(input.id)}&status=eq.menunggu_pengesahan${schoolScope}&select=id,status,ulasan_admin,reviewed_by,reviewed_at`,
        {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({
            status: input.decision,
            ulasan_admin: input.decision === 'ditolak' ? note.trim() : null,
            reviewed_by: admin.id,
            reviewed_at: new Date().toISOString(),
          }),
        },
      );
      if (!data?.length) fail('Permohonan tidak ditemui atau telah diproses.', 404);
      return json(res, 200, { data: data[0] });
    }
    if (req.query?.action === 'edit-school-user') {
      if (admin.role !== 'super_admin') return json(res, 403, { error: 'Akses Super Admin diperlukan.' });
      if (typeof input.id !== 'string' || !input.id || typeof input.nama !== 'string' || !input.nama.trim() || input.nama.length > 255
        || (input.school_id !== null && (typeof input.school_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.school_id)))) {
        fail('Maklumat pengguna atau sekolah tidak sah.');
      }
      if (input.school_id && !(await supabaseRequest(`schools?select=id&id=eq.${encodeURIComponent(input.school_id)}&limit=1`))?.length) {
        fail('Sekolah yang dipilih tidak ditemui.');
      }
      if (isSchoolScopedAdmin(admin) && input.school_id !== admin.school_id) {
        fail('Tidak dibenarkan mengubah pautan ke sekolah lain.');
      }
      const schoolScope = isSchoolScopedAdmin(admin) ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';
      const data = await supabaseRequest(`users?id=eq.${encodeURIComponent(input.id)}${schoolScope}&select=id,nama,role,status,school_id`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ nama: input.nama.trim(), school_id: isSchoolScopedAdmin(admin) ? admin.school_id : input.school_id }),
      });
      if (!data?.length) fail('Pengguna tidak ditemui.', 404);
      return json(res, 200, { data: data[0] });
    }
    if (req.query?.action === 'update-user') {
      if (!['admin', 'school_admin', 'super_admin'].includes(admin.role)) return json(res, 403, { error: 'Hanya Admin Sistem boleh mengubah pengguna.' });
      if (typeof input.id !== 'string' || !input.id || !input.user || typeof input.user !== 'object' || Array.isArray(input.user)) {
        fail('Maklumat pengguna tidak sah.');
      }
      const updates = input.user;
      const allowed = ['nama', 'jawatan', 'kategori', 'bahagian', 'telefon', 'emel', 'role', 'status', 'biometric_exemption', 'school_admin_access'];
      if (Object.keys(updates).some(key => !allowed.includes(key))) fail('Medan kemas kini tidak dibenarkan.');
      if (updates.role !== undefined && !['guru', 'admin', 'admin_school', 'school_admin'].includes(updates.role)) fail('Peranan tidak sah.');
      if (admin.role !== 'super_admin' && ['admin', 'school_admin', 'super_admin'].includes(updates.role)) {
        fail('Hanya Super Admin boleh melantik pentadbir sistem.');
      }
      const schoolScope = isSchoolScopedAdmin(admin) ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';
      const existing = await supabaseRequest(`users?select=id,role,school_id&id=eq.${encodeURIComponent(input.id)}${schoolScope}&limit=1`);
      if (!existing?.length) {
        fail('Pengguna tidak ditemui di sekolah ini.', 404);
      }
      if (admin.role !== 'super_admin' && ['admin', 'admin_school', 'school_admin', 'super_admin'].includes(existing[0].role)) {
        fail('Hanya Super Admin boleh mengubah akaun pentadbir sistem.');
      }
      const schoolFilter = isSchoolScopedAdmin(admin) ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';
      const data = await supabaseRequest(`users?id=eq.${encodeURIComponent(input.id)}${schoolFilter}&select=id,nama,role,status,school_id`, {
        method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(updates),
      });
      if (!data?.length) fail('Pengguna tidak ditemui di sekolah ini.', 404);
      return json(res, 200, { data: data[0] });
    }
    const restore = input.mode === 'restore';
    if (!['create', 'restore'].includes(input.mode)) fail('Operasi tidak sah.');
    const rows = restore ? input.users : [input.user];
    if (!Array.isArray(rows) || !rows.length || rows.length > 100) fail('Hantar 1 hingga 100 pengguna sahaja.');
    for (const user of rows) {
      if (!user || typeof user !== 'object' || Array.isArray(user) || typeof user.nama !== 'string' || !user.nama.trim() || user.nama.length > 255 || !/^\d{12}$/.test(user.no_kp || '')) fail('Nama atau No. KP pengguna tidak sah.');
      if (user.role !== undefined && !['guru','admin','admin_school','school_admin'].includes(user.role)) fail('Peranan tidak sah.');
      if (user.status !== undefined && !['aktif','tidak_aktif'].includes(user.status)) fail('Status tidak sah.');
      // Reject unexpected keys instead of silently dropping backup fields.
      const fields = ['id','nama','no_kp','jawatan','role','status','kategori','bahagian','telefon','emel','avatar_url','jabatan','biometric_exemption','school_admin_access','school_id','arkib_pada','sebab_arkib','arkib_oleh','created_at','updated_at'];
      if (Object.keys(user).some(key => !fields.includes(key))) fail('Medan pengguna tidak dikenali.');
      if (admin.role !== 'super_admin') {
        if (user.role === 'admin_school' || user.role === 'school_admin' || user.role === 'super_admin') fail('Hanya Super Admin boleh menetapkan peranan ini.');
        if (admin.school_id) user.school_id = admin.school_id;
      } else if (isSchoolScopedAdmin(admin)) {
        if (user.school_id && user.school_id !== admin.school_id) fail('Tidak dibenarkan menghubungkan pengguna ke sekolah lain.');
        if (user.id) {
          const existing = await supabaseRequest(`users?select=id&id=eq.${encodeURIComponent(user.id)}&school_id=neq.${encodeURIComponent(admin.school_id)}&limit=1`);
          if (existing?.length) fail('Pengguna sedia ada bukan daripada sekolah yang dipilih.');
        }
        user.school_id = admin.school_id;
      }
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
