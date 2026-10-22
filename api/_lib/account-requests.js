const { json } = require('./supabase-admin');

function enabled() { return process.env.ACCOUNT_REQUESTS_ENABLED === 'true'; }
function fail(message, status = 400) { throw Object.assign(new Error(message), { status }); }
function body(req) {
  let value;
  try { value = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; }
  catch { fail('Format permintaan tidak sah.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('Format permintaan tidak sah.');
  return value;
}
function text(value, max, required = false) {
  if (value == null && !required) return '';
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) fail('Sila semak maklumat yang diisi.');
  return value.trim();
}
function applicant(input) {
  if (Object.keys(input).some(k => !['nama', 'no_kp', 'jawatan', 'telefon', 'emel'].includes(k))) fail('Medan permohonan tidak sah.');
  const result = {
    nama: text(input.nama, 255, true),
    no_kp: text(input.no_kp, 20, true).replace(/[-\s]/g, ''),
    jawatan: text(input.jawatan, 255),
    telefon: text(input.telefon, 20),
    emel: text(input.emel, 255),
  };
  if (!/^\d{12}$/.test(result.no_kp)) fail('No. kad pengenalan mesti 12 digit.');
  if (!result.telefon && !result.emel) fail('Isi nombor telefon atau emel untuk dihubungi admin.');
  if (result.telefon && !/^[+\d\s()-]{7,20}$/.test(result.telefon)) fail('Nombor telefon tidak sah.');
  if (result.emel && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.emel)) fail('Alamat emel tidak sah.');
  return result;
}
function errorResponse(res, error) {
  // Do not expose database errors containing applicants' personal information.
  if (/column account_requests\.school_id does not exist/i.test(error.message || '')) {
    json(res, 503, { error: 'Pangkalan data belum dikemas kini. Jalankan supabase/migrate-admin-school-role.sql di Supabase SQL Editor.' });
    return;
  }
  const status = [400, 401, 403, 404, 409, 429, 503].includes(error.status) ? error.status : 503;
  json(res, status, { error: status === 503 ? 'Permohonan tidak dapat diproses sekarang. Sila cuba lagi atau hubungi admin.' : error.message });
}
module.exports = { enabled, fail, body, text, applicant, errorResponse };
