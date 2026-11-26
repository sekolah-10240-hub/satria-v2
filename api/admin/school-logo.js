const {
  supabaseRequest,
  supabaseStorageRequest,
  requireSchoolAdmin,
  json,
  cors,
} = require('../_lib/supabase-admin');
const { normalizeSupabaseUrl } = require('../_lib/supabase-url');

const BUCKET = 'school-logos';
const MAX_FILE_SIZE = 2 * 1024 * 1024;
const SUPABASE_URL = normalizeSupabaseUrl(
  process.env.SUPABASE_URL || 'https://nwteasmqpclaequuzdbl.supabase.co',
);
const MIME_TYPES = new Map([
  ['image/jpeg', { extension: 'jpg', matches: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff }],
  ['image/png', { extension: 'png', matches: (bytes) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) }],
  ['image/webp', { extension: 'webp', matches: (bytes) => bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' }],
]);

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function decodeImage(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    fail(400, 'Fail imej tidak sah.');
  }
  const imageType = MIME_TYPES.get(input.contentType);
  if (!imageType) fail(400, 'Gunakan imej JPEG, PNG atau WebP.');
  if (typeof input.data !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(input.data)) {
    fail(400, 'Kandungan imej tidak sah.');
  }
  const image = Buffer.from(input.data, 'base64');
  if (!image.length || image.length > MAX_FILE_SIZE) {
    fail(400, 'Saiz logo mestilah tidak melebihi 2 MB.');
  }
  if (!imageType.matches(image)) fail(400, 'Kandungan fail tidak sepadan dengan jenis imej.');
  return { image, ...imageType, contentType: input.contentType };
}

async function ensurePublicBucket() {
  let bucket;
  try {
    bucket = await supabaseStorageRequest(`bucket/${BUCKET}`);
  } catch (error) {
    if (error.status !== 404 && error.code !== 'NoSuchBucket') throw error;
    try {
      bucket = await supabaseStorageRequest('bucket', {
        method: 'POST',
        body: JSON.stringify({
          id: BUCKET,
          name: BUCKET,
          public: true,
          file_size_limit: MAX_FILE_SIZE,
          allowed_mime_types: [...MIME_TYPES.keys()],
        }),
      });
    } catch (createError) {
      if (createError.status !== 409) throw createError;
      bucket = await supabaseStorageRequest(`bucket/${BUCKET}`);
    }
  }

  if (bucket?.public !== true) {
    await supabaseStorageRequest(`bucket/${BUCKET}`, {
      method: 'PUT',
      body: JSON.stringify({ public: true }),
    });
  }
}

async function getSchoolSettings(schoolId) {
  const rows = await supabaseRequest(
    `settings?select=id,school_logo&school_id=eq.${encodeURIComponent(schoolId)}&limit=1`,
  );
  if (!rows?.length) fail(404, 'Tetapan sekolah tidak ditemui.');
  return rows[0];
}

async function updateSchoolLogo(settingsId, schoolId, schoolLogo) {
  const rows = await supabaseRequest(
    `settings?id=eq.${encodeURIComponent(settingsId)}&school_id=eq.${encodeURIComponent(schoolId)}&select=id,school_logo`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ school_logo: schoolLogo }),
    },
  );
  if (!rows?.length) fail(404, 'Tetapan sekolah tidak ditemui.');
  return rows[0].school_logo;
}

module.exports = async (req, res) => {
  cors(req, res);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    if (!['POST', 'DELETE'].includes(req.method)) {
      return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
    }

    const admin = await requireSchoolAdmin(req);
    if (admin.role === 'super_admin' && admin.school_context !== true) {
      fail(400, 'Pilih sekolah dahulu sebelum mengurus logo.');
    }
    const schoolId = admin.school_id;
    if (!schoolId) fail(403, 'Akaun pentadbir belum dipautkan kepada sekolah.');

    const settings = await getSchoolSettings(schoolId);
    if (req.method === 'DELETE') {
      const schoolLogo = await updateSchoolLogo(settings.id, schoolId, null);
      return json(res, 200, { school_logo: schoolLogo });
    }

    const { image, contentType, extension } = decodeImage(req.body);
    await ensurePublicBucket();
    const objectPath = `${schoolId}/logo.${extension}`;
    await supabaseStorageRequest(`object/${BUCKET}/${objectPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': contentType,
        'x-upsert': 'true',
        'Cache-Control': 'public, max-age=3600',
      },
      body: image,
    });

    const schoolLogo = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${objectPath}?v=${Date.now()}`;
    await updateSchoolLogo(settings.id, schoolId, schoolLogo);
    return json(res, 200, { school_logo: schoolLogo });
  } catch (error) {
    const status = error.status || 500;
    console.error('Pengurusan logo sekolah gagal:', error);
    return json(res, status, {
      error: status >= 500 ? 'Logo sekolah tidak dapat disimpan. Sila cuba lagi.' : error.message,
    });
  }
};
