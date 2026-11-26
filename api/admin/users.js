const { supabaseRequest, requireAdmin, requireSchoolAdmin, isSchoolScopedAdmin, json, cors } = require('../_lib/supabase-admin');
const { body, fail, errorResponse } = require('../_lib/account-requests');
const handleAdminData = require('../_lib/admin-data');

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

async function handleAppointSchoolAdmin(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
  const admin = await requireSchoolAdmin(req);
  const isSchoolAdminActor = admin.role === 'system_admin';
  if (!isSchoolAdminActor && admin.role !== 'super_admin') {
    fail('Hanya System Admin sekolah ini atau Super Admin boleh melantik System Admin baharu.', 403);
  }
  if (admin.role === 'super_admin' && !admin.school_context) {
    fail('Pilih sekolah dahulu sebelum melantik System Admin.', 400);
  }
  const input = body(req);
  if (typeof input.user_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.user_id)) {
    fail('ID pengguna tidak sah.');
  }
  if (input.user_id === admin.id) {
    fail('Pengguna tidak boleh melantik atau menaikkan peranan dirinya sendiri.', 403);
  }
  const result = await supabaseRequest('rpc/appoint_system_admin', {
    method: 'POST',
    body: JSON.stringify({
      p_user_id: input.user_id,
      p_school_id: admin.school_id,
      p_enforce_limit: admin.role !== 'super_admin',
    }),
  });
  if (result?.reason === 'limit_reached') {
    fail('Sekolah ini sudah mempunyai maksimum 3 System Admin.', 409);
  }
  if (result?.reason === 'user_not_eligible') {
    fail('Hanya pengguna aktif biasa dalam sekolah terpilih boleh dilantik.', 409);
  }
  if (!result?.data) fail('Lantikan System Admin gagal.');

  try {
    await supabaseRequest('audit_logs', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        user_id: admin.id,
        aktiviti: 'Melantik System Admin',
        metadata: { target_user_id: input.user_id, school_id: admin.school_id },
      }),
    });
  } catch (error) {
    console.error('System Admin dilantik tetapi log audit gagal disimpan:', error);
  }
  return json(res, 200, { data: result.data });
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

async function handleSuperAdminAttendance(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
  const admin = await requireAdmin(req);
  if (admin.role !== 'super_admin') fail('Akses Super Admin diperlukan.', 403);
  if (!admin.school_context || !admin.school_id) {
    fail('Pilih sekolah dahulu sebelum menambah punch.', 400);
  }

  const input = body(req);
  const uuid = /^[0-9a-f-]{36}$/i;
  const validDate = typeof input.tarikh === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(input.tarikh) &&
    !Number.isNaN(Date.parse(`${input.tarikh}T00:00:00.000Z`)) &&
    new Date(`${input.tarikh}T00:00:00.000Z`).toISOString().slice(0, 10) === input.tarikh;
  if (
    typeof input.user_id !== 'string' || !uuid.test(input.user_id) ||
    !validDate ||
    typeof input.masa !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(input.masa) ||
    !['masuk_sekolah', 'keluar_sekolah'].includes(input.punch_type) ||
    !['hadir', 'lewat', 'luar_radius', 'awal'].includes(input.status) ||
    (input.lokasi != null && (typeof input.lokasi !== 'string' || input.lokasi.length > 255))
  ) fail('Maklumat punch tidak sah.');

  const users = await supabaseRequest(
    `users?select=id&id=eq.${encodeURIComponent(input.user_id)}&school_id=eq.${encodeURIComponent(admin.school_id)}&status=eq.aktif&limit=1`
  );
  if (!users?.length) fail('Pengguna aktif tidak ditemui di sekolah terpilih.', 404);
  const existing = await supabaseRequest(
    `attendance?select=id&user_id=eq.${encodeURIComponent(input.user_id)}&tarikh=eq.${encodeURIComponent(input.tarikh)}&punch_type=eq.${encodeURIComponent(input.punch_type)}&limit=1`
  );
  if (existing?.length) fail('Punch jenis ini sudah direkod untuk pengguna pada tarikh tersebut.', 409);

  let inserted;
  try {
    inserted = await supabaseRequest('attendance', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        user_id: input.user_id,
        school_id: admin.school_id,
        tarikh: input.tarikh,
        masa: input.masa.length === 5 ? `${input.masa}:00` : input.masa,
        punch_type: input.punch_type,
        status: input.status,
        lokasi: input.lokasi?.trim() || null,
      }),
    });
  } catch (error) {
    if (error.status === 409) fail('Punch jenis ini sudah direkod untuk pengguna pada tarikh tersebut.', 409);
    throw error;
  }
  try {
    await supabaseRequest('audit_logs', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        user_id: admin.id,
        aktiviti: 'Menambah rekod punch sekolah',
        metadata: { attendance_id: inserted?.[0]?.id, target_user_id: input.user_id, school_id: admin.school_id },
      }),
    });
  } catch (error) {
    console.error('Punch ditambah tetapi log audit gagal disimpan:', error);
  }
  return json(res, 200, { data: inserted?.[0] });
}

module.exports = async (req, res) => {
  if (req.query?.action === 'school-logo') {
    return require('./school-logo')(req, res);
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
  if (req.query?.action === 'appoint-system-admin' || req.query?.action === 'appoint-school-admin') {
    cors(req, res);
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'OPTIONS') return res.status(204).end();
    try {
      return await handleAppointSchoolAdmin(req, res);
    } catch (error) {
      return errorResponse(res, error);
    }
  }
  if (req.query?.action === 'super-admin-attendance') {
    cors(req, res);
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'OPTIONS') return res.status(204).end();
    try {
      return await handleSuperAdminAttendance(req, res);
    } catch (error) {
      return errorResponse(res, error);
    }
  }
  if (req.query?.data_path !== undefined) return handleAdminData(req, res);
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
      const data = await supabaseRequest(`users?select=id,nama,role,status,school_id,school_admin_access,created_at&order=nama.asc&limit=1000${schoolScope}`);
      return json(res, 200, { data });
    }
    if (req.method === 'GET') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
    if (req.method !== 'POST') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
    const input = body(req);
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
      if (!['admin', 'system_admin', 'super_admin'].includes(admin.role)) return json(res, 403, { error: 'Hanya pentadbir yang diberi kuasa boleh mengubah pengguna.' });
      if (typeof input.id !== 'string' || !input.id || !input.user || typeof input.user !== 'object' || Array.isArray(input.user)) {
        fail('Maklumat pengguna tidak sah.');
      }
      const updates = input.user;
      const allowed = ['nama', 'jawatan', 'kategori', 'bahagian', 'telefon', 'emel', 'role', 'status', 'biometric_exemption', 'school_admin_access'];
      if (Object.keys(updates).some(key => !allowed.includes(key))) fail('Medan kemas kini tidak dibenarkan.');
      if (updates.role !== undefined && !['guru', 'admin_school', 'system_admin'].includes(updates.role)) fail('Peranan tidak sah.');
      if (updates.role === 'system_admin') {
        fail('Gunakan fungsi Lantik System Admin untuk memberikan peranan ini.');
      }
      if (updates.school_admin_access === true && admin.role !== 'super_admin') {
        fail('Hanya Super Admin boleh mengubah akses pentadbir lama. Gunakan fungsi Lantik System Admin.');
      }
      if (input.id === admin.id && updates.role !== undefined) {
        fail('Pengguna tidak boleh mengubah peranan dirinya sendiri.', 403);
      }
      const schoolScope = isSchoolScopedAdmin(admin) ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';
      const existing = await supabaseRequest(`users?select=id,role,school_id&id=eq.${encodeURIComponent(input.id)}${schoolScope}&limit=1`);
      if (!existing?.length) {
        fail('Pengguna tidak ditemui di sekolah ini.', 404);
      }
      if (updates.kategori === 'pentadbir') {
        const schoolId = isSchoolScopedAdmin(admin) ? admin.school_id : existing[0].school_id;
        if (schoolId) {
          const principal = await supabaseRequest(
            `users?select=id,nama&school_id=eq.${encodeURIComponent(schoolId)}&kategori=eq.pentadbir&id=neq.${encodeURIComponent(input.id)}&status=eq.aktif&limit=1`
          );
          if (principal?.length) fail('Sekolah ini sudah mempunyai Pengetua/Guru Besar.', 409);
        }
      }
      if (existing[0].role === 'super_admin') {
        if (admin.role !== 'super_admin') fail('Pentadbir sekolah tidak boleh mengubah Super Admin.', 403);
      }
      if (admin.role !== 'super_admin') {
        if (['admin_school', 'system_admin'].includes(existing[0].role) && updates.role === undefined) {
          // Profile edits are allowed only for the same school; role remains unchanged.
        } else if (updates.role !== undefined && admin.role !== 'system_admin') {
          fail('Pentadbir Sekolah tidak boleh mengubah peranan pengguna.', 403);
        } else if (admin.role === 'system_admin' && updates.role === 'admin_school') {
          // System Admin may appoint the school administrator role.
        } else if (admin.role === 'system_admin' && updates.role === 'guru' && existing[0].role === 'system_admin') {
          // System Admin may demote another System Admin in the same school.
        } else if (admin.role === 'system_admin' && updates.role === 'guru' && existing[0].role === 'admin_school') {
          // System Admin may remove the school administrator role.
        } else if (updates.role !== undefined && updates.role !== 'guru' && existing[0].role !== 'guru') {
          fail('Perubahan peranan ini tidak dibenarkan untuk akaun pentadbir.', 403);
        }
      }
      const schoolFilter = isSchoolScopedAdmin(admin) ? `&school_id=eq.${encodeURIComponent(admin.school_id)}` : '';
      if (updates.role !== undefined && updates.role !== 'system_admin') {
        updates.school_admin_access = false;
      }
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
      if (user.role !== undefined && !['guru','admin_school','system_admin'].includes(user.role)) fail('Peranan tidak sah.');
      if (user.role === 'system_admin') fail('Gunakan fungsi Lantik System Admin untuk memberikan peranan ini.');
      if (user.school_admin_access === true && admin.role !== 'super_admin') {
        fail('Hanya Super Admin boleh menetapkan akses pentadbir lama. Gunakan fungsi Lantik System Admin.');
      }
      if (user.status !== undefined && !['aktif','tidak_aktif'].includes(user.status)) fail('Status tidak sah.');
      // Reject unexpected keys instead of silently dropping backup fields.
      const fields = ['id','nama','no_kp','jawatan','role','status','kategori','bahagian','telefon','emel','avatar_url','jabatan','biometric_exemption','school_admin_access','school_id','arkib_pada','sebab_arkib','arkib_oleh','created_at','updated_at'];
      if (Object.keys(user).some(key => !fields.includes(key))) fail('Medan pengguna tidak dikenali.');
      if (admin.role !== 'super_admin') {
        if (user.role === 'admin_school' || user.role === 'system_admin' || user.role === 'super_admin') fail('Hanya Super Admin boleh menetapkan peranan ini.');
        if (admin.school_id) user.school_id = admin.school_id;
      } else if (isSchoolScopedAdmin(admin)) {
        if (user.school_id && user.school_id !== admin.school_id) fail('Tidak dibenarkan menghubungkan pengguna ke sekolah lain.');
        if (user.id) {
          const existing = await supabaseRequest(`users?select=id&id=eq.${encodeURIComponent(user.id)}&school_id=neq.${encodeURIComponent(admin.school_id)}&limit=1`);
          if (existing?.length) fail('Pengguna sedia ada bukan daripada sekolah yang dipilih.');
        }
        user.school_id = admin.school_id;
      }
      if (user.kategori === 'pentadbir' && user.school_id) {
        const principal = await supabaseRequest(
          `users?select=id,nama&school_id=eq.${encodeURIComponent(user.school_id)}&kategori=eq.pentadbir&status=eq.aktif${user.id ? `&id=neq.${encodeURIComponent(user.id)}` : ''}&limit=1`
        );
        if (principal?.length) fail('Sekolah ini sudah mempunyai Pengetua/Guru Besar.', 409);
      }
    }
    const data = await supabaseRequest('users', {
      method: 'POST', headers: { Prefer: restore ? 'resolution=merge-duplicates,return=representation' : 'return=representation' },
      body: JSON.stringify(restore ? rows : rows[0]),
    });
    return json(res, 200, { data: restore ? data : data?.[0] });
  } catch (error) {
    return errorResponse(res, error);
  }
};
