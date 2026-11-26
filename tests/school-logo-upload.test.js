const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const handler = require('../api/admin/school-logo');
const adminUsersHandler = require('../api/admin/users');

const SCHOOL_ID = 'f69a8f08-969e-44d4-bea5-1cbeb2c9f6ea';
const SETTINGS_ID = '84540e52-3f12-4e54-97b2-98898a8029d1';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

function jsonResponse(status, value) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function createRes() {
  return {
    headers: {},
    statusCode: 200,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end() { this.ended = true; return this; },
  };
}

function mockFetch({ role = 'system_admin', schoolId = SCHOOL_ID } = {}) {
  const requests = [];
  const fetchMock = async (input, options = {}) => {
    const url = new URL(input);
    const method = options.method || 'GET';
    requests.push({ url, method, options });

    if (url.pathname === '/rest/v1/sessions') {
      return jsonResponse(200, [{ user_id: 'admin-user', expires_at: new Date(Date.now() + 60_000).toISOString() }]);
    }
    if (url.pathname === '/rest/v1/users') {
      return jsonResponse(200, [{ id: 'admin-user', nama: 'Admin', role, status: 'aktif', school_id: schoolId }]);
    }
    if (url.pathname === '/rest/v1/schools') {
      return jsonResponse(200, [{ id: SCHOOL_ID, status: 'active' }]);
    }
    if (url.pathname === '/rest/v1/settings' && method === 'GET') {
      return jsonResponse(200, [{ id: SETTINGS_ID, school_logo: null }]);
    }
    if (url.pathname === '/rest/v1/settings' && method === 'PATCH') {
      const updates = JSON.parse(options.body);
      return jsonResponse(200, [{ id: SETTINGS_ID, school_logo: updates.school_logo }]);
    }
    if (url.pathname === '/storage/v1/bucket/school-logos' && method === 'GET') {
      return jsonResponse(400, { code: 'NoSuchBucket', message: 'Bucket not found' });
    }
    if (url.pathname === '/storage/v1/bucket' && method === 'POST') {
      return jsonResponse(200, JSON.parse(options.body));
    }
    if (url.pathname.startsWith('/storage/v1/object/school-logos/')) {
      return jsonResponse(200, { Key: url.pathname });
    }
    throw new Error(`Unexpected request: ${method} ${url.pathname}`);
  };
  return { requests, fetchMock };
}

async function invoke(req, route = handler) {
  const res = createRes();
  await route(req, res);
  return res;
}

test('school admin uploads a validated image to their own school storage and settings', async () => {
  const originalFetch = global.fetch;
  const { requests, fetchMock } = mockFetch();
  global.fetch = fetchMock;
  try {
    const response = await invoke({
      method: 'POST',
      headers: { 'x-satria-admin-session': 'valid-session' },
      query: { action: 'school-logo' },
      body: { contentType: 'image/png', data: PNG.toString('base64'), school_id: 'another-school' },
    }, adminUsersHandler);

    assert.equal(response.statusCode, 200);
    assert.match(response.body.school_logo, new RegExp(`/school-logos/${SCHOOL_ID}/logo\\.png\\?v=`));
    const settingsRead = requests.find(({ url, method }) => url.pathname === '/rest/v1/settings' && method === 'GET');
    const settingsUpdate = requests.find(({ url, method }) => url.pathname === '/rest/v1/settings' && method === 'PATCH');
    const storageUpload = requests.find(({ url }) => url.pathname.startsWith('/storage/v1/object/school-logos/'));
    const bucketCreate = requests.find(({ url, method }) => url.pathname === '/storage/v1/bucket' && method === 'POST');
    assert.ok(settingsRead.url.searchParams.get('school_id').includes(SCHOOL_ID));
    assert.ok(settingsUpdate.url.searchParams.get('school_id').includes(SCHOOL_ID));
    assert.equal(JSON.parse(settingsUpdate.options.body).school_logo, response.body.school_logo);
    assert.equal(JSON.parse(bucketCreate.options.body).id, 'school-logos');
    assert.equal(storageUpload.options.headers['Content-Type'], 'image/png');
    assert.equal(storageUpload.options.headers['x-upsert'], 'true');
  } finally {
    global.fetch = originalFetch;
  }
});

test('super admin must select a school before managing its logo', async () => {
  const originalFetch = global.fetch;
  const { requests, fetchMock } = mockFetch({ role: 'super_admin', schoolId: null });
  global.fetch = fetchMock;
  try {
    const response = await invoke({
      method: 'DELETE',
      headers: { 'x-satria-admin-session': 'valid-session' },
      query: {},
    });

    assert.equal(response.statusCode, 400);
    assert.equal(response.body.error, 'Pilih sekolah dahulu sebelum mengurus logo.');
    assert.equal(requests.some(({ url }) => url.pathname === '/rest/v1/settings'), false);
  } finally {
    global.fetch = originalFetch;
  }
});

test('super admin logo changes are scoped to the selected school', async () => {
  const originalFetch = global.fetch;
  const { requests, fetchMock } = mockFetch({ role: 'super_admin', schoolId: null });
  global.fetch = fetchMock;
  try {
    const response = await invoke({
      method: 'DELETE',
      headers: {
        'x-satria-admin-session': 'valid-session',
        'x-satria-school-context': SCHOOL_ID,
      },
      query: {},
    });

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.school_logo, null);
    const settingsUpdate = requests.find(({ url, method }) => url.pathname === '/rest/v1/settings' && method === 'PATCH');
    assert.ok(settingsUpdate.url.searchParams.get('school_id').includes(SCHOOL_ID));
    assert.deepEqual(JSON.parse(settingsUpdate.options.body), { school_logo: null });
  } finally {
    global.fetch = originalFetch;
  }
});

test('upload rejects invalid image contents before creating or changing storage', async () => {
  const originalFetch = global.fetch;
  const { requests, fetchMock } = mockFetch();
  global.fetch = fetchMock;
  try {
    const response = await invoke({
      method: 'POST',
      headers: { 'x-satria-admin-session': 'valid-session' },
      query: {},
      body: { contentType: 'image/png', data: Buffer.from('not an image').toString('base64') },
    });

    assert.equal(response.statusCode, 400);
    assert.equal(response.body.error, 'Kandungan fail tidak sepadan dengan jenis imej.');
    assert.equal(requests.some(({ url }) => url.pathname.startsWith('/storage/v1/object/')), false);
    assert.equal(requests.some(({ url, method }) => url.pathname === '/rest/v1/settings' && method === 'PATCH'), false);
  } finally {
    global.fetch = originalFetch;
  }
});
