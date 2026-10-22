function normalizeSupabaseUrl(value) {
  const url = new URL(value);
  if (url.search || url.hash || !['', '/', '/rest/v1', '/rest/v1/'].includes(url.pathname)) {
    throw new Error('SUPABASE_URL mesti URL asas projek Supabase, bukan URL endpoint REST.');
  }
  url.pathname = '';
  return url.toString().replace(/\/$/, '');
}

module.exports = { normalizeSupabaseUrl };
