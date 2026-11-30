const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
const handler = require('../api/admin/users');

const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const schoolId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const requestId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

function response() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end() { this.ended = true; return this; },
  };
}

function call(body, headers = { 'x-satria-session': 'valid-session' }) {
  const res = response();
  return handler({ method: 'POST', headers, body, query: { action: 'emergency-submit' } }, res).then(() => res);
}

function validRequest() {
  return {
    punch_type: 'masuk_sekolah',
    sebab: 'GPS telefon gagal',
    selfie_base64: Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64'),
  };
}

test('emergency request rejects invalid punch types before any Drive upload', async t => {
  const requests = [];
  t.mock.method(global, 'fetch', async (url, options = {}) => {
    const requestUrl = String(url);
    requests.push({ url: requestUrl, options });
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: userId, expires_at: new Date(Date.now() + 60_000).toISOString() }]));
    }
    if (requestUrl.includes('/users?')) {
      return new Response(JSON.stringify([{ id: userId, role: 'guru', status: 'aktif', school_id: schoolId }]));
    }
    throw new Error(`Unexpected request: ${requestUrl}`);
  });

  const res = await call({ ...validRequest(), punch_type: 'invalid' });

  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /Pilih Punch Masuk atau Punch Keluar/);
  assert.equal(requests.some(request => request.url.includes('googleapis.com')), false);
});

test('emergency request uploads selfie privately and stores only its Drive file ID', async t => {
  const previousCredentials = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const previousFolderId = process.env.GOOGLE_DRIVE_SELFIES_FOLDER_ID;
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  process.env.GOOGLE_SERVICE_ACCOUNT_JSON = JSON.stringify({
    client_email: 'satria-test@example.test',
    private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  });
  process.env.GOOGLE_DRIVE_SELFIES_FOLDER_ID = 'private-folder-id';
  t.after(() => {
    if (previousCredentials === undefined) delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    else process.env.GOOGLE_SERVICE_ACCOUNT_JSON = previousCredentials;
    if (previousFolderId === undefined) delete process.env.GOOGLE_DRIVE_SELFIES_FOLDER_ID;
    else process.env.GOOGLE_DRIVE_SELFIES_FOLDER_ID = previousFolderId;
  });

  const requests = [];
  t.mock.method(global, 'fetch', async (url, options = {}) => {
    const requestUrl = String(url);
    requests.push({ url: requestUrl, options });
    if (requestUrl.includes('/sessions?')) {
      return new Response(JSON.stringify([{ user_id: userId, expires_at: new Date(Date.now() + 60_000).toISOString() }]));
    }
    if (requestUrl.includes('/users?')) {
      return new Response(JSON.stringify([{ id: userId, status: 'aktif', school_id: schoolId }]));
    }
    if (requestUrl.includes('oauth2.googleapis.com/token')) {
      return new Response(JSON.stringify({ access_token: 'test-access-token' }));
    }
    if (requestUrl.includes('/upload/drive/v3/files')) {
      return new Response(JSON.stringify({ id: 'private-drive-file-id' }));
    }
    if (requestUrl.includes('/emergency_requests?')) {
      return new Response(JSON.stringify([{
        id: requestId,
        status: 'menunggu_pengesahan',
        punch_type: 'masuk_sekolah',
      }]), { status: 201 });
    }
    throw new Error(`Unexpected request: ${requestUrl}`);
  });

  const res = await call(validRequest());
  const insert = requests.find(request => request.url.includes('/emergency_requests?'));
  const stored = JSON.parse(insert.options.body);
  const driveUpload = requests.find(request => request.url.includes('/upload/drive/v3/files'));

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.data.id, requestId);
  assert.equal(stored.user_id, userId);
  assert.equal(stored.school_id, schoolId);
  assert.equal(stored.selfie_drive_file_id, 'private-drive-file-id');
  assert.equal(stored.punch_type, 'masuk_sekolah');
  assert.equal(stored.selfie_url, undefined);
  assert.equal(driveUpload.options.headers['Content-Type'].includes('multipart/related'), true);
  assert.equal(requests.some(request => request.url.includes('/permissions')), false);
});
