function supabaseKeyHeaders(key) {
  if (typeof key !== 'string' || !key) return {};

  const headers = { apikey: key };
  if (!key.startsWith('sb_secret_') && !key.startsWith('sb_publishable_')) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

module.exports = { supabaseKeyHeaders };
