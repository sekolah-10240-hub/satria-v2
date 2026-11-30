const { supabaseRequest, json, cors } = require('./_lib/supabase-admin');
const { body, fail } = require('./_lib/account-requests');
const { deleteSelfie, uploadSelfie } = require('./_lib/google-drive');

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const ALLOWED_FIELDS = new Set([
  'sebab',
  'punch_type',
  'latitude',
  'longitude',
  'accuracy',
  'selfie_base64',
]);

function decodeSelfie(value) {
  if (typeof value !== 'string' || value.length > Math.ceil(MAX_IMAGE_BYTES * 4 / 3) + 4
    || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    fail('Selfie tidak sah atau melebihi had 3 MB.', 400);
  }
  const image = Buffer.from(value, 'base64');
  if (!image.length || image.length > MAX_IMAGE_BYTES
    || image.toString('base64') !== value
    || image[0] !== 0xff || image[1] !== 0xd8 || image[2] !== 0xff) {
    fail('Selfie mestilah gambar JPEG yang sah dan tidak melebihi 3 MB.', 400);
  }
  return image;
}

function validateLocation(input) {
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

module.exports = async (req, res) => {
  cors(req, res);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });

  let uploadedFileId = null;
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
    if (Object.keys(input).some(key => !ALLOWED_FIELDS.has(key))) fail('Medan permohonan tidak dibenarkan.');
    if (typeof input.sebab !== 'string' || !input.sebab.trim() || input.sebab.trim().length > 1000) {
      fail('Sila nyatakan sebab permohonan (maksimum 1000 aksara).');
    }
    if (!['masuk_sekolah', 'keluar_sekolah'].includes(input.punch_type)) {
      fail('Pilih Punch Masuk atau Punch Keluar.');
    }
    validateLocation(input);
    const image = decodeSelfie(input.selfie_base64);

    uploadedFileId = await uploadSelfie(image);
    const inserted = await supabaseRequest('emergency_requests?select=id,status,punch_type,created_at', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        user_id: user.id,
        ...(user.school_id ? { school_id: user.school_id } : {}),
        sebab: input.sebab.trim(),
        selfie_drive_file_id: uploadedFileId,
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
    if (uploadedFileId) {
      try {
        await deleteSelfie(uploadedFileId);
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
};
