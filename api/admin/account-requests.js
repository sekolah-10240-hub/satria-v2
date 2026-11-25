const { supabaseRequest, supabaseStorageRequest, requireAdmin, requireSchoolAdmin, isRestrictedSchoolAdmin, isSchoolScopedAdmin, json, cors } = require('../_lib/supabase-admin');
const { enabled, body, text, fail, errorResponse } = require('../_lib/account-requests');

async function deleteSchoolSelfies(userIds) {
  for (const userId of userIds) {
    const prefix = `${userId}/`;
    const paths = [];
    let offset = 0;
    let listed;

    do {
      listed = await supabaseStorageRequest('object/list/selfies', {
        method: 'POST',
        body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }),
      });
      if (!Array.isArray(listed)) throw new Error('Unexpected Supabase Storage list response.');
      for (const object of listed) {
        if (typeof object?.name !== 'string' || !object.name || !object.id) continue;
        paths.push(object.name.startsWith(prefix) ? object.name : `${prefix}${object.name}`);
      }
      offset += listed.length;
    } while (listed.length === 1000);

    for (let index = 0; index < paths.length; index += 1000) {
      await supabaseStorageRequest('object/selfies', {
        method: 'DELETE',
        body: JSON.stringify({ prefixes: paths.slice(index, index + 1000) }),
      });
    }
  }
}

module.exports = async (req, res) => {
  cors(req, res);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  try {
    const schoolRequests = req.query?.type === 'school';
    const schoolDirectory = req.query?.type === 'schools';
    const registrationMode = req.query?.type === 'registration-mode';
    const admin = schoolRequests || schoolDirectory || registrationMode ? await requireAdmin(req) : await requireSchoolAdmin(req);
    if ((schoolRequests || schoolDirectory || registrationMode) && admin.role !== 'super_admin') {
      return json(res, 403, { error: 'Akses Super Admin diperlukan.' });
    }
    if (!schoolRequests && !schoolDirectory && !registrationMode && isRestrictedSchoolAdmin(admin)) {
      return json(res, 403, { error: 'Fungsi ini hanya tersedia untuk Admin Sistem sekolah.' });
    }
    if (admin.school_context && (registrationMode || (schoolDirectory && req.method !== 'GET'))) {
      return json(res, 403, { error: 'Operasi ini hanya tersedia di portal Super Admin.' });
    }
    if (registrationMode && req.method === 'GET') {
      const data = await supabaseRequest('school_registration_settings?select=require_approval&id=eq.true&limit=1');
      if (!data?.length) fail('Tetapan kelulusan pendaftaran belum dikonfigurasi.', 503);
      return json(res, 200, { data: data[0] });
    }
    if (registrationMode && req.method === 'POST') {
      const input = body(req);
      if (typeof input.require_approval !== 'boolean') fail('Tetapan kelulusan tidak sah.');
      const data = await supabaseRequest('school_registration_settings?id=eq.true', {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ require_approval: input.require_approval, updated_at: new Date().toISOString() }),
      });
      if (!data?.length) fail('Tetapan kelulusan tidak ditemui.', 503);
      return json(res, 200, { data: data[0] });
    }
    if (registrationMode) return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
    if (schoolDirectory && req.method === 'GET') {
      const schoolScope = isSchoolScopedAdmin(admin) ? `&id=eq.${encodeURIComponent(admin.school_id)}` : '';
      const data = await supabaseRequest(`schools?select=id,name,registration_no,status,created_at,updated_at${schoolScope}&order=name.asc&limit=500`);
      return json(res, 200, { data });
    }
    if (schoolDirectory && req.method === 'DELETE') {
      const input = body(req);
      if (typeof input.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.id)) fail('Sekolah tidak sah.');
      const existing = await supabaseRequest(`schools?select=id,status&id=eq.${encodeURIComponent(input.id)}&limit=1`);
      if (!existing?.length) fail('Sekolah tidak ditemui.', 404);
      if (['rejected', 'suspended'].includes(existing[0].status)) {
        fail('Gunakan tindakan pemadaman sekolah dan semua data untuk memadam sekolah ini.', 409);
      }
      if (existing[0].status === 'archived') fail('Pulihkan sekolah daripada arkib sebelum memadamnya.', 409);
      try {
        const data = await supabaseRequest(`schools?id=eq.${encodeURIComponent(input.id)}`, {
          method: 'DELETE',
          headers: { Prefer: 'return=representation' },
        });
        if (!data?.length) fail('Sekolah tidak ditemui.', 404);
        return json(res, 200, { data: data[0] });
      } catch (error) {
        if (/foreign key|still referenced/i.test(error.message || '')) {
          fail('Sekolah masih mempunyai pengguna atau rekod berkaitan dan tidak boleh dipadam.', 409);
        }
        throw error;
      }
    }
    if (schoolDirectory && req.method === 'POST') {
      const input = body(req);
      if (input.action === 'archive' || input.action === 'restore') {
        if (Object.keys(input).some(key => !['action', 'id'].includes(key))
          || typeof input.id !== 'string'
          || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.id)) {
          fail('Sekolah tidak sah.');
        }
        const current = await supabaseRequest(`schools?select=id,status&id=eq.${encodeURIComponent(input.id)}&limit=1`);
        if (!current?.length) fail('Sekolah tidak ditemui.', 404);
        const allowed = input.action === 'archive'
          ? ['active', 'suspended'].includes(current[0].status)
          : current[0].status === 'archived';
        if (!allowed) fail(input.action === 'archive'
          ? 'Hanya sekolah aktif atau digantung boleh diarkibkan.'
          : 'Sekolah ini bukan dalam arkib.', 409);
        const data = await supabaseRequest(`schools?id=eq.${encodeURIComponent(input.id)}&status=eq.${current[0].status}`, {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({ status: input.action === 'archive' ? 'archived' : 'active', updated_at: new Date().toISOString() }),
        });
        if (!data?.length) fail('Status sekolah berubah. Muat semula senarai dan cuba lagi.', 409);
        return json(res, 200, { data: data[0] });
      }
      if (input.action === 'delete-rejected') {
        if (Object.keys(input).some(key => !['action', 'id', 'confirm_name'].includes(key))
          || typeof input.id !== 'string'
          || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.id)) {
          fail('Sekolah tidak sah.');
        }
        const confirmName = text(input.confirm_name, 255, true);
        const result = await supabaseRequest('rpc/delete_rejected_school', {
          method: 'POST',
          body: JSON.stringify({
            p_school_id: input.id,
            p_admin: admin.id,
            p_session_token: req.headers['x-satria-admin-session'],
            p_confirm_name: confirmName,
          }),
        });
        if (result?.error) fail(result.error, 409);
        if (!result || !Array.isArray(result.deleted_user_ids)) fail('Respons pemadaman sekolah tidak sah.', 503);
        try {
          await deleteSchoolSelfies(result.deleted_user_ids);
        } catch (error) {
          console.error('Rejected-school records were deleted, but selfie storage cleanup failed.', error);
          return json(res, 503, { error: 'Rekod sekolah telah dipadam, tetapi sebahagian fail selfie belum dapat dibuang. Sila bersihkan fail dalam bucket selfies menggunakan folder ID pengguna sekolah tersebut.' });
        }
        const data = { ...result };
        delete data.deleted_user_ids;
        return json(res, 200, { data });
      }
      if (input.action === 'create' || input.action === 'update') {
        const allowedFields = input.action === 'create'
          ? ['action', 'name', 'registration_no']
          : ['action', 'id', 'name', 'registration_no'];
        if (Object.keys(input).some(key => !allowedFields.includes(key))) fail('Medan sekolah tidak sah.');
        const name = text(input.name, 255, true);
        const registrationNo = text(input.registration_no, 100) || null;
        const school = {
          name,
          normalized_name: name.toLowerCase().replace(/\s+/g, ' '),
          registration_no: registrationNo,
          updated_at: new Date().toISOString(),
        };
        try {
          let data;
          if (input.action === 'create') {
            data = await supabaseRequest('schools', {
              method: 'POST',
              headers: { Prefer: 'return=representation' },
              body: JSON.stringify({ ...school, status: 'active' }),
            });
          } else {
            if (typeof input.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.id)) fail('Sekolah tidak sah.');
            data = await supabaseRequest(`schools?id=eq.${encodeURIComponent(input.id)}`, {
              method: 'PATCH',
              headers: { Prefer: 'return=representation' },
              body: JSON.stringify(school),
            });
          }
          if (!data?.length) fail('Sekolah tidak ditemui.', 404);
          return json(res, 200, { data: data[0] });
        } catch (error) {
          if (/unique|duplicate key/i.test(error.message || '')) fail('Nama atau nombor pendaftaran sekolah telah digunakan.', 409);
          throw error;
        }
      }
      if (typeof input.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.id)
        || !['active', 'suspended'].includes(input.status)) fail('Sekolah atau status tidak sah.');
      const current = await supabaseRequest(`schools?select=id,status&id=eq.${encodeURIComponent(input.id)}&limit=1`);
      if (!current?.length) fail('Sekolah tidak ditemui.', 404);
      if (!(
        (current[0].status === 'active' && input.status === 'suspended')
        || (current[0].status === 'suspended' && input.status === 'active')
      )) fail('Perubahan status sekolah tidak dibenarkan.', 409);
      const data = await supabaseRequest(`schools?id=eq.${encodeURIComponent(input.id)}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ status: input.status, updated_at: new Date().toISOString() }),
      });
      if (!data?.length) fail('Sekolah tidak ditemui.', 404);
      return json(res, 200, { data: data[0] });
    }
    if (schoolDirectory) return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
    if (!schoolRequests && !enabled()) return json(res, 503, { error: 'Permohonan akaun belum dibuka.' });
    if (req.method === 'GET') {
      const status = req.query?.status || 'pending';
      if (!['pending', 'approved', 'rejected'].includes(status)) fail('Status tidak sah.');
      const offset = Number(req.query?.offset || 0);
      if (!Number.isSafeInteger(offset) || offset < 0) fail('Halaman tidak sah.');
      const schoolScope = isSchoolScopedAdmin(admin) ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';
      let data;
      try {
        data = schoolRequests
          ? await supabaseRequest(`system_admin_requests?select=id,school_id,nama,no_kp,jawatan,telefon,emel,status,created_at,reviewed_at,reviewed_by,review_note,created_user_id,schools(id,name,registration_no,status)&status=eq.${status}${schoolScope}&order=created_at.asc,id.asc&limit=50&offset=${offset}`)
          : await supabaseRequest(`account_requests?select=id,nama,no_kp,jawatan,telefon,emel,status,created_at,reviewed_at,reviewed_by,review_note,created_user_id&status=eq.${status}${schoolScope}&order=created_at.asc,id.asc&limit=50&offset=${offset}`);
      } catch (error) {
        const missingSystemAdminRequests = schoolRequests && /Could not find the table 'public\.system_admin_requests'|relation .*system_admin_requests.* does not exist|PGRST205/i.test(error.message || '');
        if (!missingSystemAdminRequests) throw error;
        data = [];
      }
      return json(res, 200, { data });
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
    const input = body(req);
    if (typeof input.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.id)) fail('Permohonan tidak sah.');
    if (!['approved', 'rejected'].includes(input.decision)) fail('Keputusan tidak sah.');
    const note = text(input.note, 1000, input.decision === 'rejected');
    if (isSchoolScopedAdmin(admin)) {
      const table = schoolRequests ? 'system_admin_requests' : 'account_requests';
      const requests = await supabaseRequest(`${table}?select=id&id=eq.${encodeURIComponent(input.id)}&school_id=eq.${encodeURIComponent(admin.school_id)}&limit=1`);
      if (!requests?.length) fail('Permohonan tidak ditemui di sekolah ini.', 404);
    }
    let result;
    try {
      result = await supabaseRequest(schoolRequests ? 'rpc/review_system_admin_request' : 'rpc/review_account_request', { method: 'POST', body: JSON.stringify({
        p_id: input.id, p_admin: admin.id, p_decision: input.decision, p_note: note,
        ...(schoolRequests ? { p_session_token: req.headers['x-satria-admin-session'] } : {}),
      }) });
      if (!schoolRequests && /Admin required/i.test(result?.error || '')) {
        throw new Error(result.error);
      }
    } catch (error) {
      const legacyRpcBlocksAdmin = !schoolRequests && /Admin required/i.test(error.message || '');
      if (!legacyRpcBlocksAdmin) throw error;

      const pending = await supabaseRequest(`account_requests?select=id,nama,no_kp,jawatan,telefon,emel,status,school_id&id=eq.${encodeURIComponent(input.id)}&status=eq.pending&limit=1`);
      const request = pending?.[0];
      if (!request) fail('Permohonan tidak ditemui atau sudah disemak.', 409);

      let createdUserId = null;
      if (input.decision === 'approved') {
        const existingUsers = await supabaseRequest(`users?select=id&no_kp=eq.${encodeURIComponent(request.no_kp)}&limit=1`);
        if (existingUsers?.length) fail('No. KP sudah mempunyai akaun. Akaun tersebut tidak diubah.', 409);
        const created = await supabaseRequest('users?select=id', {
          method: 'POST',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({
            nama: request.nama,
            no_kp: request.no_kp,
            jawatan: request.jawatan || null,
            telefon: request.telefon || null,
            emel: request.emel || null,
            role: 'guru',
            status: 'aktif',
            kategori: 'guru',
            school_id: request.school_id,
          }),
        });
        if (!created?.length) fail('Akaun guru gagal dicipta.', 500);
        createdUserId = created[0].id;
      }

      const reviewed = await supabaseRequest(`account_requests?id=eq.${encodeURIComponent(input.id)}&status=eq.pending`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          status: input.decision,
          reviewed_at: new Date().toISOString(),
          reviewed_by: admin.id,
          review_note: note,
          created_user_id: createdUserId,
        }),
      });
      if (!reviewed?.length) fail('Permohonan sudah disemak atau tidak ditemui.', 409);
      result = { id: input.id, status: input.decision, user_id: createdUserId };
    }
    if (result?.error) fail(result.error, 409);
    return json(res, 200, { data: result });
  } catch (error) { return errorResponse(res, error); }
};
