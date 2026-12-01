const test = require('node:test');
const assert = require('node:assert/strict');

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

test('emergency request rejects invalid punch types before any storage upload', async t => {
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
  assert.equal(requests.some(request => request.url.includes('/storage/v1/')), false);
});

test('emergency request uploads selfie to private Supabase Storage and stores only its object path', async t => {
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
    if (requestUrl.includes('/storage/v1/object/emergency-selfies/')) {
      assert.equal(options.method, 'POST');
      assert.equal(options.headers['Content-Type'], 'image/jpeg');
      assert.equal(options.headers['x-upsert'], 'false');
      assert.equal(options.headers.Authorization, 'Bearer test-service-role-key');
      assert.deepEqual(Buffer.from(options.body), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
      return new Response(JSON.stringify({ Key: 'emergency-selfies/requests/test.jpg' }));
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
  const secondRes = await call(validRequest());
  const insert = requests.find(request => request.url.includes('/emergency_requests?'));
  const stored = JSON.parse(insert.options.body);
  const uploads = requests.filter(request => request.url.includes('/storage/v1/object/emergency-selfies/'));
  const path = stored.selfie_storage_path;

  assert.equal(res.statusCode, 201);
  assert.equal(secondRes.statusCode, 201);
  assert.equal(res.body.data.id, requestId);
  assert.equal(stored.user_id, userId);
  assert.equal(stored.school_id, schoolId);
  assert.match(path, /^requests\/[0-9a-f-]{36}\.jpg$/);
  assert.equal(stored.punch_type, 'masuk_sekolah');
  assert.equal(res.body.data.selfie_storage_path, undefined);
  assert.equal(uploads.length, 2);
  assert.equal(requests.some(request => request.url.includes('googleapis.com')), false);
});
