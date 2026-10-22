const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeSupabaseUrl } = require('../api/_lib/supabase-url');

test('normalizes project URLs and REST endpoint URLs to the project root', () => {
  for (const input of [
    'https://example.supabase.co',
    'https://example.supabase.co/',
    'https://example.supabase.co/rest/v1',
    'https://example.supabase.co/rest/v1/',
  ]) {
    assert.equal(normalizeSupabaseUrl(input), 'https://example.supabase.co');
  }
});

test('rejects Supabase URLs containing an unrelated path, query, or fragment', () => {
  for (const input of [
    'https://example.supabase.co/storage/v1',
    'https://example.supabase.co?project=one',
    'https://example.supabase.co#fragment',
  ]) {
    assert.throws(() => normalizeSupabaseUrl(input), /URL asas projek Supabase/);
  }
});
