const crypto = require('node:crypto');
const { supabaseStorageRequest } = require('./supabase-admin');

const SELFIE_BUCKET = 'emergency-selfies';
const SELFIE_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

function isSelfieExpired(createdAt, now = Date.now()) {
  const createdAtMs = Date.parse(createdAt);
  return !Number.isFinite(createdAtMs) || now >= createdAtMs + SELFIE_RETENTION_MS;
}

function objectPath(path) {
  return path.split('/').map(encodeURIComponent).join('/');
}

async function uploadSelfie(image) {
  const path = `requests/${crypto.randomUUID()}.jpg`;
  try {
    await supabaseStorageRequest(`object/${SELFIE_BUCKET}/${objectPath(path)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'image/jpeg',
        'x-upsert': 'false',
      },
      body: image,
    });
  } catch (error) {
    try {
      await deleteSelfie(path);
    } catch (cleanupError) {
      console.error('Selfie kecemasan gagal dimuat naik dan fail sementara tidak dapat dibuang:', cleanupError);
    }
    throw error;
  }
  return path;
}

async function getSelfie(path) {
  const image = await supabaseStorageRequest(
    `object/authenticated/${SELFIE_BUCKET}/${objectPath(path)}`,
    { responseType: 'arrayBuffer' },
  );
  if (!Buffer.isBuffer(image) || !image.length) {
    throw Object.assign(new Error('Supabase Storage memulangkan selfie yang tidak sah.'), { status: 503 });
  }
  if (image.length > 3 * 1024 * 1024) {
    throw Object.assign(new Error('Saiz selfie melebihi had yang dibenarkan.'), { status: 413 });
  }
  return image;
}

async function deleteSelfies(paths) {
  if (!paths.length) return;
  await supabaseStorageRequest(`object/${SELFIE_BUCKET}`, {
    method: 'DELETE',
    body: JSON.stringify({ prefixes: paths }),
  });
}

async function deleteSelfie(path) {
  return deleteSelfies([path]);
}

module.exports = {
  SELFIE_RETENTION_MS,
  deleteSelfie,
  deleteSelfies,
  getSelfie,
  isSelfieExpired,
  uploadSelfie,
};
