const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
process.env.REMINDER_CRON_SECRET = 'test-cron-secret';
const handler = require('../api/push');

const requestIds = [
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
];

function response() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
}

function call(headers = { authorization: 'Bearer test-cron-secret' }) {
  const res = response();
  return handler({ method: 'GET', headers, query: { push_route: 'cleanup-emergency-selfies' } }, res).then(() => res);
}

test('emergency selfie cleanup rejects requests without the cron secret', async t => {
  let upstreamRequests = 0;
  t.mock.method(global, 'fetch', async () => {
    upstreamRequests++;
    throw new Error('Unauthorized cleanup must not reach Supabase.');
  });

  const res = await call({ authorization: 'Bearer wrong-secret' });

  assert.equal(res.statusCode, 401);
  assert.equal(upstreamRequests, 0);
});

test('emergency selfie cleanup deletes expired private objects and clears their paths', async t => {
  const expired = [
    { id: requestIds[0], selfie_storage_path: 'requests/expired-one.jpg' },
    { id: requestIds[1], selfie_storage_path: 'requests/expired-two.jpg' },
  ];
  const requests = [];
  t.mock.method(global, 'fetch', async (url, options = {}) => {
    const requestUrl = String(url);
    requests.push({ url: requestUrl, options });
    if (requestUrl.includes('/rest/v1/emergency_requests?') && !options.method) {
      return new Response(JSON.stringify(expired));
    }
    if (requestUrl.endsWith('/storage/v1/object/emergency-selfies') && options.method === 'DELETE') {
      return new Response(JSON.stringify({}));
    }
    if (requestUrl.includes('/rest/v1/emergency_requests?') && options.method === 'PATCH') {
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected request: ${requestUrl}`);
  });

  const res = await call();
  const list = requests.find(request => !request.options.method);
  const deletion = requests.find(request => request.options.method === 'DELETE');
  const patches = requests.filter(request => request.options.method === 'PATCH');
  const cutoff = new URL(list.url).searchParams.get('created_at');
  const prefixes = JSON.parse(deletion.options.body).prefixes;

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true, deleted: 2 });
  assert.ok(cutoff.startsWith('lte.'));
  assert.ok(Math.abs(Date.parse(cutoff.slice(4)) - (Date.now() - 7 * 24 * 60 * 60 * 1000)) < 5000);
  assert.deepEqual(prefixes, expired.map(row => row.selfie_storage_path));
  assert.equal(patches.length, 1);
  assert.equal(JSON.parse(patches[0].options.body).selfie_storage_path, null);
  assert.match(patches[0].url, /id=in\.\([^)]{36},[^)]{36}\)/);
});
