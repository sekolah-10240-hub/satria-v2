const { supabaseRequest, requireAdmin, requireSchoolAdmin, isSchoolScopedAdmin, json, cors } = require('../_lib/supabase-admin');
const { body, fail, errorResponse } = require('../_lib/account-requests');
const handleAdminData = require('../_lib/admin-data');
const { deleteSelfie, getSelfie, isSelfieExpired, uploadSelfie } = require('../_lib/supabase-storage');

const MAX_EMERGENCY_IMAGE_BYTES = 3 * 1024 * 1024;
const EMERGENCY_REQUEST_FIELDS = new Set([
  'sebab',
  'punch_type',
  'latitude',
  'longitude',
  'accuracy',
  'selfie_base64',
]);

function decodeEmergencySelfie(value) {
  if (typeof value !== 'string' || value.length > Math.ceil(MAX_EMERGENCY_IMAGE_BYTES * 4 / 3) + 4
    || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    fail('Selfie tidak sah atau melebihi had 3 MB.', 400);
  }
  const image = Buffer.from(value, 'base64');
  if (!image.length || image.length > MAX_EMERGENCY_IMAGE_BYTES
    || image.toString('base64') !== value
    || image[0] !== 0xff || image[1] !== 0xd8 || image[2] !== 0xff) {
    fail('Selfie mestilah gambar JPEG yang sah dan tidak melebihi 3 MB.', 400);
  }
  return image;
}

function validateEmergencyLocation(input) {
  for (const field of ['latitude', 'longitude', 'accuracy']) {
    const value = input[field];
    if (value !== undefined && value !== null && (typeof value !== 'number' || !Number.isFinite(value))) {
      fail('Maklumat lokasi permohonan tidak sah.', 400);
    }
  }
  if (input.latitude != null && (input.latitude < -90 || input.latitude > 90)) fail('Latitude tidak sah.', 400);
  if (input.longitude != null && (input.longitude < -180 || input.longitude > 180)) fail('Longitude tidak sah.', 400);
  if (input.accuracy != null && input.accuracy < 0) fail('Ketepatan lokasi tidak sah.', 400);
}

async function handleEmergencySubmission(req, res) {
  let uploadedStoragePath = null;
  try {
    const token = req.headers['x-satria-session'];
    if (typeof token !== 'string' || !token.trim()) fail('Sesi SATRIA diperlukan.', 401);
    const sessions = await supabaseRequest(
      `sessions?select=user_id,expires_at&token=eq.${encodeURIComponent(token)}&limit=1`,
    );
    const session = sessions?.[0];
    if (!session || Date.parse(session.expires_at) <= Date.now()) fail('Sesi SATRIA telah luput.', 401);
    const users = await supabaseRequest(
      `users?select=id,status,school_id&id=eq.${encodeURIComponent(session.user_id)}&limit=1`,
    );
    const user = users?.[0];
    if (!user || user.status !== 'aktif') fail('Akaun tidak aktif.', 403);
    if (!user.school_id) fail('Akaun anda belum dipautkan kepada sekolah.', 403);

    const input = body(req);
    if (Object.keys(input).some(key => !EMERGENCY_REQUEST_FIELDS.has(key))) fail('Medan permohonan tidak dibenarkan.');
    if (typeof input.sebab !== 'string' || !input.sebab.trim() || input.sebab.trim().length > 1000) {
      fail('Sila nyatakan sebab permohonan (maksimum 1000 aksara).');
    }
    if (!['masuk_sekolah', 'keluar_sekolah'].includes(input.punch_type)) {
      fail('Pilih Punch Masuk atau Punch Keluar.');
    }
    validateEmergencyLocation(input);
    const image = decodeEmergencySelfie(input.selfie_base64);

    uploadedStoragePath = await uploadSelfie(image);
    const inserted = await supabaseRequest('emergency_requests?select=id,status,punch_type,created_at', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        user_id: user.id,
        school_id: user.school_id,
        sebab: input.sebab.trim(),
        selfie_storage_path: uploadedStoragePath,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        accuracy: input.accuracy ?? null,
        punch_type: input.punch_type,
        status: 'menunggu_pengesahan',
      }),
    });
    const request = Array.isArray(inserted) ? inserted[0] : inserted;
    if (!request) throw Object.assign(new Error('Permohonan kecemasan tidak berjaya disimpan.'), { status: 503 });
    return json(res, 201, { data: request });
  } catch (error) {
    if (uploadedStoragePath) {
      try {
        await deleteSelfie(uploadedStoragePath);
      } catch (cleanupError) {
        console.error('Selfie kecemasan sementara gagal dibuang:', cleanupError);
      }
    }
    console.error('Permohonan kecemasan gagal diproses:', error);
    const status = [400, 401, 403, 413, 429, 503].includes(error.status) ? error.status : 503;
    return json(res, status, {
      error: status === 503 ? 'Permohonan kecemasan gagal diproses. Sila cuba lagi atau hubungi admin.' : error.message,
    });
  }
}

async function getAttendanceApprovalActor(req) {
  if (req.headers['x-satria-admin-session']) {
    return requireSchoolAdmin(req);
  }

  const token = req.headers['x-satria-session'];
  if (!token) fail('Sesi pentadbir diperlukan.', 401);
  const sessions = await supabaseRequest(`sessions?select=user_id,expires_at&token=eq.${encodeURIComponent(token)}&limit=1`);
  const session = sessions?.[0];
  if (!session || new Date(session.expires_at) <= new Date()) fail('Sesi pentadbir telah luput.', 401);
  const users = await supabaseRequest(`users?select=id,nama,role,status,kategori,school_id,school_admin_access&id=eq.${encodeURIComponent(session.user_id)}&limit=1`);
  const user = users?.[0];
  if (!user || user.status !== 'aktif' || !(
    ['admin', 'admin_school', 'system_admin'].includes(user.role) ||
    user.school_admin_access === true
  )) fail('Akses pentadbir diperlukan.', 403);

  const schoolId = req.headers['x-satria-school-context'];
  if (schoolId) {
    if (user.role !== 'super_admin') fail('Hanya Super Admin boleh memilih konteks sekolah.', 403);
    const schools = await supabaseRequest(`schools?select=id,name,status&id=eq.${encodeURIComponent(schoolId)}&limit=1`);
    if (!schools?.[0] || schools[0].status !== 'active') fail('Sekolah yang dipilih tidak aktif.', 403);
    return { ...user, school_id: schools[0].id, school_context: true };
  }
  if (user.role !== 'super_admin') {
    if (!user.school_id) fail('Akaun pentadbir belum dipautkan kepada sekolah.', 403);
    const schools = await supabaseRequest(`schools?select=id,status&id=eq.${encodeURIComponent(user.school_id)}&limit=1`);
    if (!schools?.[0] || schools[0].status !== 'active') fail('Akses sekolah tidak aktif.', 403);
  }
  return user;
}

async function handleAttendanceApproval(req, res) {
  const actor = await getAttendanceApprovalActor(req);
  const scoped = actor.role !== 'super_admin' || actor.school_context === true;
  const schoolFilter = scoped
    ? `&users.school_id=eq.${encodeURIComponent(actor.school_id)}`
    : '';

  if (req.method === 'GET') {
    const records = await supabaseRequest(
      `attendance?select=id,user_id,tarikh,masa,punch_type,status,lokasi,distance,is_offline,approval_type,approval_status,users!attendance_user_id_fkey!inner(nama,no_kp,jawatan,kategori,school_id)&approval_status=eq.pending${schoolFilter}&order=tarikh.desc,masa.desc&limit=500`
    );
    return json(res, 200, { data: records || [] });
  }

  if (req.method !== 'POST') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
  const input = body(req);
  if (typeof input.attendance_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.attendance_id)) {
    fail('ID rekod kehadiran tidak sah.');
  }

  const recordRows = await supabaseRequest(
    `attendance?select=id,user_id,approval_status,users!attendance_user_id_fkey!inner(school_id)&id=eq.${encodeURIComponent(input.attendance_id)}${schoolFilter}&limit=1`
  );
  const record = recordRows?.[0];
  if (!record) fail('Rekod tidak ditemui atau di luar sekolah anda.', 404);
  if (record.approval_status !== 'pending') fail('Rekod ini telah diproses oleh pentadbir lain.', 409);

  const approved = await supabaseRequest(
    `attendance?id=eq.${encodeURIComponent(record.id)}&approval_status=eq.pending&select=id,approval_type,approval_status,approved_by,approved_at`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        approval_status: 'approved',
        approved_by: actor.id,
        approved_at: new Date().toISOString(),
      }),
    }
  );
  if (!approved?.length) fail('Rekod ini telah diproses oleh pentadbir lain.', 409);

  try {
    await supabaseRequest('audit_logs', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        user_id: actor.id,
        aktiviti: 'Pengesahan punch kehadiran',
        metadata: { attendance_id: record.id, approval_type: approved[0].approval_type },
      }),
    });
  } catch (error) {
    console.error('Punch disahkan tetapi log audit gagal disimpan:', error);
  }
  return json(res, 200, { data: approved[0] });
}

function isValidIsoDate(value) {
  return typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) &&
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;
}

function getTodayInMalaysia() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const date = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${date.year}-${date.month}-${date.day}`;
}

async function getUnresolvedOfflineAttendance(schoolId, outageDate) {
  const rows = await supabaseRequest(
    `attendance?select=id,approval_status,approval_type,users!attendance_user_id_fkey!inner(school_id)&tarikh=eq.${encodeURIComponent(outageDate)}&is_offline=eq.true&or=(approval_status.eq.pending,approval_status.is.null)&users.school_id=eq.${encodeURIComponent(schoolId)}&order=id.asc&limit=1000`
  );
  return rows || [];
}

async function updateOfflineAttendanceApprovals(records, adminId, approvalStatus) {
  let approvedCount = 0;
  const groups = new Map();
  for (const record of records) {
    const key = `${record.approval_status || 'null'}:${record.approval_type || 'offline'}`;
    if (!groups.has(key)) groups.set(key, { status: record.approval_status, type: record.approval_type || 'offline', ids: [] });
    groups.get(key).ids.push(record.id);
  }

  for (const group of groups.values()) {
    for (let offset = 0; offset < group.ids.length; offset += 100) {
      const batch = group.ids.slice(offset, offset + 100);
      const statusFilter = group.status ? `&approval_status=eq.${encodeURIComponent(group.status)}` : '&approval_status=is.null';
      const approved = await supabaseRequest(
        `attendance?id=in.(${batch.map(encodeURIComponent).join(',')})&is_offline=eq.true${statusFilter}&select=id`,
        {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({
            approval_status: approvalStatus,
            approval_type: group.type,
            ...(approvalStatus === 'approved' ? {
              approved_by: adminId,
              approved_at: new Date().toISOString(),
            } : {}),
          }),
        }
      );
      approvedCount += approved?.length || 0;
    }
  }
  return approvedCount;
}

async function handleAttendanceNetworkOutage(req, res) {
  const admin = await requireSchoolAdmin(req);
  if (!admin.school_id || (admin.role === 'super_admin' && !admin.school_context)) {
    fail('Pilih sekolah dahulu sebelum mengurus hari gangguan rangkaian.', 400);
  }

  if (req.method === 'GET') {
    const outages = await supabaseRequest(
      `attendance_network_outages?select=id,school_id,outage_date,handling_mode,declared_by,created_at,updated_at&school_id=eq.${encodeURIComponent(admin.school_id)}&order=outage_date.desc&limit=90`
    );
    return json(res, 200, { data: outages || [] });
  }

  if (req.method !== 'POST') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
  const input = body(req);
  if (!isValidIsoDate(input.outage_date)) fail('Tarikh gangguan rangkaian tidak sah.');
  if (input.outage_date > getTodayInMalaysia()) fail('Tarikh gangguan rangkaian tidak boleh pada masa hadapan.');
  if (!['auto_approve', 'bulk_approve'].includes(input.handling_mode)) {
    fail('Pilih cara pengesahan gangguan rangkaian yang sah.');
  }

  if (input.operation === 'declare') {
    const outageRows = await supabaseRequest(
      'attendance_network_outages?on_conflict=school_id,outage_date',
      {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          school_id: admin.school_id,
          outage_date: input.outage_date,
          handling_mode: input.handling_mode,
          declared_by: admin.id,
          updated_at: new Date().toISOString(),
        }),
      }
    );
    const outage = outageRows?.[0];
    if (!outage) fail('Hari gangguan rangkaian gagal didaftarkan.');

    let approvedCount = 0;
    let updatedCount = 0;
    const unresolvedRecords = await getUnresolvedOfflineAttendance(admin.school_id, input.outage_date);
    if (input.handling_mode === 'auto_approve') {
      approvedCount = await updateOfflineAttendanceApprovals(unresolvedRecords, admin.id, 'approved');
    } else {
      updatedCount = await updateOfflineAttendanceApprovals(unresolvedRecords, admin.id, 'pending');
    }

    try {
      await supabaseRequest('audit_logs', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          user_id: admin.id,
          aktiviti: input.handling_mode === 'auto_approve'
            ? 'Mendaftar gangguan rangkaian dan meluluskan punch offline'
            : 'Mendaftar gangguan rangkaian untuk pengesahan pukal',
          metadata: {
            school_id: admin.school_id,
            outage_date: input.outage_date,
            handling_mode: input.handling_mode,
            approved_count: approvedCount,
            moved_to_pending_count: updatedCount,
          },
        }),
      });
    } catch (error) {
      console.error('Hari gangguan didaftarkan tetapi log audit gagal disimpan:', error);
    }
    return json(res, 200, { data: outage, approved_count: approvedCount, pending_count: updatedCount });
  }

  if (input.operation === 'bulk-approve') {
    const outages = await supabaseRequest(
      `attendance_network_outages?select=id,handling_mode&school_id=eq.${encodeURIComponent(admin.school_id)}&outage_date=eq.${encodeURIComponent(input.outage_date)}&limit=1`
    );
    if (outages?.[0]?.handling_mode !== 'bulk_approve') {
      fail('Tarikh ini tidak didaftarkan untuk pengesahan pukal.', 409);
    }
    const unresolvedRecords = await getUnresolvedOfflineAttendance(admin.school_id, input.outage_date);
    const approvedCount = await updateOfflineAttendanceApprovals(unresolvedRecords, admin.id, 'approved');

    try {
      await supabaseRequest('audit_logs', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          user_id: admin.id,
          aktiviti: 'Pengesahan pukal punch offline',
          metadata: {
            school_id: admin.school_id,
            outage_date: input.outage_date,
            approved_count: approvedCount,
          },
        }),
      });
    } catch (error) {
      console.error('Punch offline disahkan tetapi log audit gagal disimpan:', error);
    }
    return json(res, 200, { approved_count: approvedCount });
  }

  fail('Operasi gangguan rangkaian tidak sah.');
}

async function handleOfflineOutageSync(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
  const input = body(req);
  if (typeof input.attendance_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.attendance_id)) {
    fail('ID rekod kehadiran tidak sah.');
  }
  const token = req.headers['x-satria-session'];
  if (!token) fail('Sesi pengguna diperlukan.', 401);
  const sessions = await supabaseRequest(`sessions?select=user_id,expires_at&token=eq.${encodeURIComponent(token)}&limit=1`);
  const session = sessions?.[0];
  if (!session || new Date(session.expires_at) <= new Date()) fail('Sesi pengguna telah luput.', 401);
  const users = await supabaseRequest(
    `users?select=id,status,school_id&id=eq.${encodeURIComponent(session.user_id)}&limit=1`
  );
  const user = users?.[0];
  if (!user || user.status !== 'aktif' || !user.school_id) fail('Akaun pengguna tidak aktif.', 403);
  const schools = await supabaseRequest(
    `schools?select=id,status&id=eq.${encodeURIComponent(user.school_id)}&limit=1`
  );
  if (!schools?.[0] || schools[0].status !== 'active') fail('Akses sekolah tidak aktif.', 403);

  const attendanceRows = await supabaseRequest(
    `attendance?select=id,tarikh,approval_status,approval_type,users!attendance_user_id_fkey!inner(school_id)&id=eq.${encodeURIComponent(input.attendance_id)}&user_id=eq.${encodeURIComponent(user.id)}&is_offline=eq.true&or=(approval_status.eq.pending,approval_status.is.null)&users.school_id=eq.${encodeURIComponent(user.school_id)}&limit=1`
  );
  const attendance = attendanceRows?.[0];
  if (!attendance) return json(res, 200, { approved: false });

  const outages = await supabaseRequest(
    `attendance_network_outages?select=declared_by&school_id=eq.${encodeURIComponent(user.school_id)}&outage_date=eq.${encodeURIComponent(attendance.tarikh)}&handling_mode=eq.auto_approve&limit=1`
  );
  const outage = outages?.[0];
  if (!outage) return json(res, 200, { approved: false });

  const approved = await supabaseRequest(
    `attendance?id=eq.${encodeURIComponent(attendance.id)}&user_id=eq.${encodeURIComponent(user.id)}&is_offline=eq.true${attendance.approval_status ? '&approval_status=eq.pending' : '&approval_status=is.null'}&select=id,approval_status`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        approval_status: 'approved',
        approval_type: attendance.approval_type || 'offline',
        approved_by: outage.declared_by,
        approved_at: new Date().toISOString(),
      }),
    }
  );
  return json(res, 200, { approved: Boolean(approved?.length), data: approved?.[0] || null });
}

function isSystemAdminAccount(user) {
  return user.role === 'system_admin'
    || user.role === 'school_admin'
    || (user.school_admin_access === true && !['admin_school', 'super_admin'].includes(user.role));
}

async function handleSystemAdminManagement(req, res) {
  const admin = await requireAdmin(req);
  if (admin.role !== 'super_admin') fail('Akses Super Admin diperlukan.', 403);

  if (req.method === 'GET') {
    const users = await supabaseRequest(
      'users?select=id,nama,no_kp,role,status,school_id,school_admin_access,created_at&or=(role.eq.system_admin,role.eq.school_admin,school_admin_access.eq.true)&order=nama.asc&limit=1000'
    );
    return json(res, 200, { data: (users || []).filter(isSystemAdminAccount) });
  }
  if (req.method !== 'POST') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });

  const input = body(req);
  const name = typeof input.nama === 'string' ? input.nama.trim() : '';
  const noKp = typeof input.no_kp === 'string' ? input.no_kp : '';
  const schoolId = typeof input.school_id === 'string' ? input.school_id : '';
  if (!name || name.length > 255 || !/^\d{12}$/.test(noKp)
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(schoolId)) {
    fail('Nama, No. KP atau sekolah tidak sah.');
  }

  const optionalText = (value, maxLength, label) => {
    if (value === undefined || value === null || value === '') return null;
    if (typeof value !== 'string' || value.trim().length > maxLength) fail(`${label} tidak sah.`);
    return value.trim() || null;
  };
  const jawatan = optionalText(input.jawatan, 255, 'Jawatan');
  const telefon = optionalText(input.telefon, 20, 'Telefon');
  const emel = optionalText(input.emel, 255, 'E-mel');
  if (emel && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emel)) fail('E-mel tidak sah.');

  const schools = await supabaseRequest(
    `schools?select=id,status&id=eq.${encodeURIComponent(schoolId)}&limit=1`
  );
  if (!schools?.length) fail('Sekolah tidak ditemui.', 404);
  if (schools[0].status !== 'active') fail('Akaun System Admin hanya boleh dicipta untuk sekolah aktif.', 409);

  const duplicate = await supabaseRequest(
    `users?select=id&no_kp=eq.${encodeURIComponent(noKp)}&limit=1`
  );
  if (duplicate?.length) fail('No. KP ini sudah mempunyai akaun pengguna.', 409);

  let created;
  try {
    const result = await supabaseRequest('users', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        nama: name,
        no_kp: noKp,
        jawatan,
        telefon,
        emel,
        role: 'system_admin',
        status: 'aktif',
        kategori: 'guru',
        school_id: schoolId,
        school_admin_access: true,
      }),
    });
    created = result?.[0];
  } catch (error) {
    if (error.status === 409 || /duplicate key/i.test(error.message || '')) {
      fail('No. KP ini sudah mempunyai akaun pengguna.', 409);
    }
    throw error;
  }
  if (!created) fail('Akaun System Admin gagal dicipta.');

  try {
    await supabaseRequest('audit_logs', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        user_id: admin.id,
        aktiviti: 'Mencipta akaun System Admin',
        metadata: { target_user_id: created.id, school_id: schoolId },
      }),
    });
  } catch (error) {
    console.error('Akaun System Admin dicipta tetapi log audit gagal disimpan:', error);
  }
  return json(res, 201, { data: created });
}

module.exports = async (req, res) => {
  if (req.query?.action === 'emergency-submit') {
    cors(req, res);
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
    return handleEmergencySubmission(req, res);
  }
  if (req.query?.action === 'system-admins') {
    cors(req, res);
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'OPTIONS') return res.status(204).end();
    try {
      return await handleSystemAdminManagement(req, res);
    } catch (error) {
      return errorResponse(res, error);
    }
  }
  if (req.query?.action === 'attendance-approval') {
    cors(req, res);
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'OPTIONS') return res.status(204).end();
    try {
      return await handleAttendanceApproval(req, res);
    } catch (error) {
      return errorResponse(res, error);
    }
  }
  if (req.query?.action === 'attendance-network-outage') {
    cors(req, res);
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'OPTIONS') return res.status(204).end();
    try {
      return await handleAttendanceNetworkOutage(req, res);
    } catch (error) {
      return errorResponse(res, error);
    }
  }
  if (req.query?.action === 'offline-outage-sync') {
    cors(req, res);
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'OPTIONS') return res.status(204).end();
    try {
      return await handleOfflineOutageSync(req, res);
    } catch (error) {
      return errorResponse(res, error);
    }
  }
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
    if (req.method === 'GET' && req.query?.action === 'emergency-selfie') {
      const requestId = req.query.id;
      if (typeof requestId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId)) {
        fail('ID permohonan kecemasan tidak sah.');
      }
      const schoolScope = isSchoolScopedAdmin(admin) ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';
      const requests = await supabaseRequest(
        `emergency_requests?select=id,selfie_storage_path,created_at&id=eq.${encodeURIComponent(requestId)}${schoolScope}&limit=1`,
      );
      if (!requests?.[0]?.selfie_storage_path || isSelfieExpired(requests[0].created_at)) {
        fail('Selfie tidak ditemui atau tempoh simpanannya telah tamat.', 404);
      }
      const image = await getSelfie(requests[0].selfie_storage_path);
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Content-Disposition', 'inline; filename="selfie.jpg"');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      return res.status(200).end(image);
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
      const rows = await supabaseRequest(
        `emergency_requests?select=*,users!emergency_requests_user_id_fkey(nama,no_kp,jawatan)&order=created_at.desc&limit=50&offset=${Number(offsetValue)}${statusFilter}${schoolScope}`,
      );
      const data = (rows || []).map(row => {
        const { selfie_storage_path: selfieStoragePath, ...request } = row;
        delete request.selfie_drive_file_id;
        return {
          ...request,
          selfie_available: Boolean(selfieStoragePath && !isSelfieExpired(request.created_at)),
        };
      });
      return json(res, 200, { data });
    }
    if (req.method === 'GET') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
    if (req.method !== 'POST') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
    const input = body(req);
    if (req.query?.action === 'emergency-requests') {
      if (input.operation === 'update-punch-type') {
        const validId = typeof input.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.id);
        if (!validId || !['masuk_sekolah', 'keluar_sekolah'].includes(input.punch_type)) {
          fail('Maklumat jenis punch tidak sah.');
        }
        if (Object.keys(input).some(key => !['id', 'operation', 'punch_type'].includes(key))) {
          fail('Medan kemas kini permohonan tidak dibenarkan.');
        }

        const schoolScope = isSchoolScopedAdmin(admin) ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';
        const updated = await supabaseRequest(
          `emergency_requests?id=eq.${encodeURIComponent(input.id)}&status=eq.menunggu_pengesahan${schoolScope}&select=id,status,punch_type`,
          {
            method: 'PATCH',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify({ punch_type: input.punch_type }),
          },
        );
        if (!updated?.length) {
          return json(res, 409, { error: 'Permohonan tidak lagi menunggu pengesahan atau tidak ditemui.' });
        }

        try {
          await supabaseRequest('audit_logs', {
            method: 'POST',
            headers: { Prefer: 'return=minimal' },
            body: JSON.stringify({
              user_id: admin.id,
              aktiviti: 'Kemaskini jenis punch permohonan kecemasan',
              metadata: {
                emergency_request_id: updated[0].id,
                punch_type: updated[0].punch_type,
              },
            }),
          });
        } catch (error) {
          console.error('Jenis punch permohonan kecemasan dikemaskini tetapi log audit gagal:', error);
        }
        return json(res, 200, { data: updated[0] });
      }

      const validId = typeof input.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.id);
      if (!validId || !['diluluskan', 'ditolak'].includes(input.decision)) fail('Maklumat keputusan permohonan tidak sah.');
      if (Object.keys(input).some(key => !['id', 'decision', 'note'].includes(key))) fail('Medan permohonan tidak dibenarkan.');
      const note = input.note ?? '';
      if (typeof note !== 'string' || note.trim().length > 1000 || (input.decision === 'ditolak' && !note.trim())) {
        fail('Ulasan penolakan diperlukan dan tidak boleh melebihi 1000 aksara.');
      }
      let resolved;
      try {
        resolved = await supabaseRequest('rpc/resolve_emergency_request', {
          method: 'POST',
          body: JSON.stringify({
            p_request_id: input.id,
            p_admin_id: admin.id,
            p_decision: input.decision,
            p_note: input.decision === 'ditolak' ? note.trim() : null,
            p_school_id: isSchoolScopedAdmin(admin) ? admin.school_id : null,
          }),
        });
      } catch (error) {
        if (error.status === 400 && /telah diproses|sudah direkodkan/i.test(error.message)) {
          return json(res, 409, { error: error.message });
        }
        if (error.status === 400 && /tidak ditemui/i.test(error.message)) {
          return json(res, 404, { error: error.message });
        }
        if (error.status === 400 && /jenis punch permohonan/i.test(error.message)) {
          return json(res, 409, { error: error.message });
        }
        throw error;
      }
      const data = resolved && typeof resolved === 'object' && !Array.isArray(resolved)
        ? resolved
        : null;
      if (!data?.request_id) fail('Keputusan permohonan tidak dapat disahkan.', 503);
      try {
        await supabaseRequest('audit_logs', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            user_id: admin.id,
            aktiviti: input.decision === 'diluluskan' ? 'Kelulusan punch kecemasan' : 'Penolakan permohonan kecemasan',
            metadata: {
              emergency_request_id: data.request_id,
              attendance_id: data.attendance_id,
              punch_type: data.punch_type,
            },
          }),
        });
      } catch (error) {
        console.error('Keputusan permohonan kecemasan disimpan tetapi log audit gagal:', error);
      }
      return json(res, 200, { data });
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
      if (!['admin', 'system_admin', 'school_admin', 'super_admin'].includes(admin.role)) return json(res, 403, { error: 'Hanya Admin Sistem boleh mengubah pengguna.' });
      if (typeof input.id !== 'string' || !input.id || !input.user || typeof input.user !== 'object' || Array.isArray(input.user)) {
        fail('Maklumat pengguna tidak sah.');
      }
      const updates = input.user;
      const allowed = ['nama', 'jawatan', 'kategori', 'bahagian', 'telefon', 'emel', 'status', 'biometric_exemption', 'school_admin_access', 'flexible_workday', 'required_work_hours'];
      if (Object.keys(updates).some(key => !allowed.includes(key))) fail('Medan kemas kini tidak dibenarkan.');
      const schoolScope = isSchoolScopedAdmin(admin) ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';
      const existing = await supabaseRequest(`users?select=id,role,kategori,school_id,flexible_workday&id=eq.${encodeURIComponent(input.id)}${schoolScope}&limit=1`);
      if (!existing?.length) {
        fail('Pengguna tidak ditemui di sekolah ini.', 404);
      }
      if (admin.role !== 'super_admin' && ['admin', 'admin_school', 'school_admin', 'super_admin'].includes(existing[0].role)) {
        fail('Hanya Super Admin boleh mengubah akaun pentadbir sistem.');
      }
      if (updates.flexible_workday !== undefined && typeof updates.flexible_workday !== 'boolean') {
        fail('Tetapan waktu fleksibel tidak sah.');
      }
      if (updates.required_work_hours !== undefined && ![8, 9].includes(updates.required_work_hours)) {
        fail('Tempoh kerja harian mesti 8 atau 9 jam.');
      }
      if ((updates.flexible_workday ?? existing[0].flexible_workday) === true
        && !['guru', 'akp'].includes(updates.kategori || existing[0].kategori)) {
        fail('Waktu fleksibel hanya boleh ditetapkan untuk Guru atau AKP.');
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
      const fields = ['id','nama','no_kp','jawatan','role','status','kategori','bahagian','telefon','emel','avatar_url','jabatan','biometric_exemption','school_admin_access','flexible_workday','required_work_hours','school_id','arkib_pada','sebab_arkib','arkib_oleh','created_at','updated_at'];
      if (Object.keys(user).some(key => !fields.includes(key))) fail('Medan pengguna tidak dikenali.');
      if (user.flexible_workday !== undefined && typeof user.flexible_workday !== 'boolean') fail('Tetapan waktu fleksibel tidak sah.');
      if (user.required_work_hours !== undefined && ![8, 9].includes(user.required_work_hours)) fail('Tempoh kerja harian mesti 8 atau 9 jam.');
      if (user.flexible_workday === true && !['guru', 'akp'].includes(user.kategori || (user.role === 'guru' ? 'guru' : ''))) {
        fail('Waktu fleksibel hanya boleh ditetapkan untuk Guru atau AKP.');
      }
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
