const crypto = require('node:crypto');

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

function config() {
  let credentials;
  try {
    credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '');
  } catch {
    throw Object.assign(new Error('Google Drive belum dikonfigurasi.'), { status: 503 });
  }
  const folderId = process.env.GOOGLE_DRIVE_SELFIES_FOLDER_ID;
  if (!credentials?.client_email || !credentials?.private_key || !folderId) {
    throw Object.assign(new Error('Google Drive belum dikonfigurasi.'), { status: 503 });
  }
  return { credentials, folderId };
}

function base64Url(value) {
  return Buffer.from(value).toString('base64url');
}

async function getAccessToken(credentials) {
  const now = Math.floor(Date.now() / 1000);
  const unsignedToken = [
    base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' })),
    base64Url(JSON.stringify({
      iss: credentials.client_email,
      scope: 'https://www.googleapis.com/auth/drive',
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    })),
  ].join('.');
  const signature = crypto.sign(
    'RSA-SHA256',
    Buffer.from(unsignedToken),
    credentials.private_key.replace(/\\n/g, '\n'),
  ).toString('base64url');
  const assertion = `${unsignedToken}.${signature}`;
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || typeof result.access_token !== 'string') {
    throw Object.assign(new Error('Google Drive tidak dapat memberikan akses.'), { status: 503 });
  }
  return result.access_token;
}

async function uploadSelfie(image) {
  const { credentials, folderId } = config();
  const accessToken = await getAccessToken(credentials);
  const boundary = `satria_${crypto.randomUUID().replace(/-/g, '')}`;
  const metadata = JSON.stringify({
    name: `emergency-${crypto.randomUUID()}.jpg`,
    mimeType: 'image/jpeg',
    parents: [folderId],
  });
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Type: image/jpeg\r\n\r\n`),
    image,
    Buffer.from(`\r\n--${boundary}--`),
  ]);
  const response = await fetch(`${DRIVE_UPLOAD_API}?uploadType=multipart&supportsAllDrives=true&fields=id`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
    signal: AbortSignal.timeout(20000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || typeof result.id !== 'string') {
    throw Object.assign(new Error('Selfie tidak dapat dimuat naik ke Google Drive.'), { status: 503 });
  }
  return result.id;
}

async function getSelfie(fileId) {
  const { credentials } = config();
  const accessToken = await getAccessToken(credentials);
  const response = await fetch(
    `${DRIVE_API}/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000) },
  );
  if (!response.ok) {
    throw Object.assign(new Error('Selfie tidak dapat dibaca daripada Google Drive.'), { status: 503 });
  }
  const image = Buffer.from(await response.arrayBuffer());
  if (image.length > 3 * 1024 * 1024) {
    throw Object.assign(new Error('Saiz selfie melebihi had yang dibenarkan.'), { status: 413 });
  }
  return image;
}

async function deleteSelfie(fileId) {
  const { credentials } = config();
  const accessToken = await getAccessToken(credentials);
  const response = await fetch(
    `${DRIVE_API}/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
    { method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15000) },
  );
  if (!response.ok && response.status !== 404) {
    throw new Error('Selfie sementara tidak dapat dibuang daripada Google Drive.');
  }
}

module.exports = { deleteSelfie, getSelfie, uploadSelfie };
