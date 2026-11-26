const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/supabase-client.js'), 'utf8');

function createClient(fetchImpl) {
  const context = {
    window: {
      SatriaAuth: {
        getSession: () => ({ token: 'teacher-session' }),
        getUser: () => ({ id: 'teacher-1' }),
      },
    },
    fetch: fetchImpl,
    console,
  };
  vm.runInNewContext(source, context);
  return context.window.satriaDB;
}

test('teacher attendance reads use the session-bound API and month filter', async () => {
  let request;
  const db = createClient(async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ data: [{ id: 'attendance-1' }] }), { status: 200 });
  });

  const records = await db.getMyAttendanceFiltered({ user_id: 'teacher-1', bulan: '2026-11' });
  assert.equal(request.url, '/api/attendance?month=2026-11');
  assert.equal(request.options.headers['x-satria-session'], 'teacher-session');
  assert.deepEqual(Array.from(records, record => record.id), ['attendance-1']);
});

test('teacher attendance creation is rejected for a different local user', async () => {
  let called = false;
  const db = createClient(async () => { called = true; });
  const result = await db.createAttendance({ user_id: 'another-user' });

  assert.equal(called, false);
  assert.match(result.error.message, /tidak sepadan/);
});

test('teacher attendance creation uses the session-bound API', async () => {
  let request;
  const db = createClient(async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ data: { id: 'attendance-1' } }), { status: 200 });
  });
  const record = { user_id: 'teacher-1', punch_type: 'masuk_sekolah' };

  const result = await db.createAttendance(record);
  assert.equal(request.url, '/api/attendance');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers['x-satria-session'], 'teacher-session');
  assert.deepEqual(JSON.parse(request.options.body), record);
  assert.equal(result.data.id, 'attendance-1');
});
