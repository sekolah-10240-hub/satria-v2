const { json, cors } = require('./_lib/supabase-admin');

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return json(res, 405, { error: 'Method tidak disokong.' });
  if (!process.env.VAPID_PUBLIC_KEY) return json(res, 503, { error: 'Push notification belum dikonfigurasi.' });
  return json(res, 200, { publicKey: process.env.VAPID_PUBLIC_KEY });
};