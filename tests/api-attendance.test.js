const test = require('node:test');
const assert = require('node:assert/strict');

process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test-service-role-key';
const handler = require('../api/_lib/attendance');
const leaveRecordHandler = require('../api/leave-record');

const USER_ID = 'teacher-1';
const SCHOOL_ID = 'school-1';
const TOKEN = 'session-token';
const future = new Date(Date.now() + 60_000).toISOString();

function makeResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function responseRecorder() {
  return {
    headers: {},
    statusCode: 200,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    end() { this.ended = true; return this; },
  };
}

async function invoke(req, fixtures = {}, endpoint = handler) {
  const originalFetch = global.fetch;
  const requests = [];
  global.fetch = async (input, options = {}) => {
    const url = new URL(input);
    requests.push({ url, options });
    if (url.pathname.endsWith('/sessions')) {
      return makeResponse(fixtures.sessions ?? [{ user_id: USER_ID, expires_at: future }]);
    }
    if (url.pathname.endsWith('/users')) {
      return makeResponse(fixtures.users ?? [{ id: USER_ID, status: 'aktif', school_id: SCHOOL_ID }]);
    }
    if (url.pathname.endsWith('/attendance')) {
      if (options.method === 'POST') {
        return makeResponse([{ id: 'attendance-1', ...JSON.parse(options.body) }]);
      }
      return makeResponse(fixtures.attendance ?? []);
    }
    throw new Error(`Unexpected Supabase URL: ${url}`);
  };

  const res = responseRecorder();
  try {
    await endpoint(req, res);
  } finally {
    global.fetch = originalFetch;
  }
  return { res, requests };
}

function request(method, { token = TOKEN, query = {}, body } = {}) {
  return {
    method,
    headers: token ? { 'x-satria-session': token } : {},
    query,
    body,
  };
}

test('requires a valid active SATRIA session before attendance access', async () => {
  const missing = await invoke(request('GET', { token: null, query: { date: '2026-11-26' } }));
  assert.equal(missing.res.statusCode, 401);
  assert.equal(missing.requests.length, 0);

  const expired = await invoke(
    request('GET', { query: { date: '2026-11-26' } }),
    { sessions: [{ user_id: USER_ID, expires_at: '2000-01-01T00:00:00.000Z' }] },
  );
  assert.equal(expired.res.statusCode, 401);
  assert.equal(expired.requests.some(({ url }) => url.pathname.endsWith('/attendance')), false);
});

test('reads only the session user records for the requested date', async () => {
  const result = await invoke(request('GET', {
    query: { date: '2026-11-26', user_id: 'another-user' },
  }), { attendance: [{ id: 'attendance-1', user_id: USER_ID, tarikh: '2026-11-26' }] });
  const attendanceRequest = result.requests.find(({ url }) => url.pathname.endsWith('/attendance'));
  assert.equal(result.res.statusCode, 200);
  assert.equal(attendanceRequest.url.searchParams.get('user_id'), `eq.${USER_ID}`);
  assert.equal(attendanceRequest.url.searchParams.get('tarikh'), 'eq.2026-11-26');
  assert.equal(result.res.body.data[0].user_id, USER_ID);
});

test('filters a month by its complete date range and rejects invalid periods', async () => {
  const monthResult = await invoke(request('GET', { query: { month: '2026-02' } }));
  const attendanceRequest = monthResult.requests.find(({ url }) => url.pathname.endsWith('/attendance'));
  assert.equal(attendanceRequest.url.searchParams.getAll('tarikh').join(','), 'gte.2026-02-01,lte.2026-02-28');

  const invalid = await invoke(request('GET', { query: { month: '2026-13' } }));
  assert.equal(invalid.res.statusCode, 400);
  assert.equal(invalid.requests.some(({ url }) => url.pathname.endsWith('/attendance')), false);
});

test('creates attendance only for the session user and assigns their school', async () => {
  const result = await invoke(request('POST', {
    body: {
      user_id: 'another-user',
      school_id: 'another-school',
      tarikh: '2026-11-26',
      masa: '07:30:00',
      punch_type: 'masuk_sekolah',
      status: 'hadir',
      latitude: 3.14,
      longitude: 101.69,
    },
  }));
  const attendanceRequest = result.requests.find(({ url }) => url.pathname.endsWith('/attendance'));
  const payload = JSON.parse(attendanceRequest.options.body);
  assert.equal(result.res.statusCode, 200);
  assert.equal(payload.user_id, USER_ID);
  assert.equal(payload.school_id, SCHOOL_ID);
  assert.equal(payload.tarikh, '2026-11-26');
});

test('rejects invalid punch fields before writing to Supabase', async () => {
  const result = await invoke(request('POST', {
    body: {
      tarikh: '2026-02-30',
      masa: '25:00:00',
      punch_type: 'masuk_sekolah',
      status: 'hadir',
    },
  }));
  assert.equal(result.res.statusCode, 400);
  assert.equal(result.requests.some(({ url }) => url.pathname.endsWith('/attendance')), false);
});

test('routes attendance requests through an existing Vercel function', () => {
  const config = require('../vercel.json');
  assert.equal(config.builds.some(({ src }) => src === 'api/attendance.js'), false);
  assert.ok(config.routes.some(({ src, dest }) => (
    src === '/api/attendance' && dest === '/api/leave-record.js?route=attendance'
  )));
  assert.equal(config.builds.filter(({ use }) => use === '@vercel/node').length, 12);
});

test('the existing leave-record function dispatches the attendance route', async () => {
  const result = await invoke(
    request('GET', { query: { route: 'attendance', date: '2026-11-26' } }),
    {},
    leaveRecordHandler,
  );
  assert.equal(result.res.statusCode, 200);
  assert.equal(result.requests.some(({ url }) => url.pathname.endsWith('/attendance')), true);
});
