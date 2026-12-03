const test = require('node:test');
const assert = require('node:assert/strict');
const { supabaseKeyHeaders } = require('../api/_lib/supabase-key-headers');

test('uses new Supabase API keys without an Authorization bearer token', () => {
  for (const key of ['sb_secret_test', 'sb_publishable_test']) {
    assert.deepEqual(supabaseKeyHeaders(key), { apikey: key });
  }
});

test('preserves bearer authorization for legacy JWT API keys', () => {
  const key = 'eyJlegacy-test';
  assert.deepEqual(supabaseKeyHeaders(key), {
    apikey: key,
    Authorization: `Bearer ${key}`,
  });
});

test('returns no headers when the key is missing', () => {
  assert.deepEqual(supabaseKeyHeaders(''), {});
  assert.deepEqual(supabaseKeyHeaders(undefined), {});
});
