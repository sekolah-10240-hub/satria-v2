const { supabaseRequest, json } = require('./_lib/supabase-admin');
const { deleteSelfies, SELFIE_RETENTION_MS } = require('./_lib/supabase-storage');

const BATCH_SIZE = 100;

function authorized(req) {
  const secret = process.env.REMINDER_CRON_SECRET?.trim();
  const authorization = req.headers.authorization?.trim();
  return Boolean(secret && authorization === `Bearer ${secret}`);
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return json(res, 405, { error: 'Kaedah tidak dibenarkan.' });
  if (!process.env.REMINDER_CRON_SECRET?.trim()) {
    return json(res, 503, { error: 'REMINDER_CRON_SECRET belum dikonfigurasi.' });
  }
  if (!authorized(req)) return json(res, 401, { error: 'Cron authorization gagal.' });

  try {
    const cutoff = new Date(Date.now() - SELFIE_RETENTION_MS).toISOString();
    const expired = await supabaseRequest(
      `emergency_requests?select=id,selfie_storage_path&created_at=lte.${encodeURIComponent(cutoff)}&selfie_storage_path=not.is.null&order=created_at.asc&limit=${BATCH_SIZE}`,
    );
    if (!Array.isArray(expired)) throw new Error('Respons senarai selfie tamat tempoh tidak sah.');
    if (!expired.length) return json(res, 200, { ok: true, deleted: 0 });

    for (const row of expired) {
      if (typeof row.id !== 'string' || typeof row.selfie_storage_path !== 'string' || !row.selfie_storage_path) {
        throw new Error('Rekod selfie tamat tempoh tidak sah.');
      }
    }

    await deleteSelfies(expired.map(row => row.selfie_storage_path));
    const requestIds = expired.map(row => encodeURIComponent(row.id)).join(',');
    await supabaseRequest(
      `emergency_requests?id=in.(${requestIds})&selfie_storage_path=not.is.null`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ selfie_storage_path: null }),
      },
    );

    return json(res, 200, { ok: true, deleted: expired.length });
  } catch (error) {
    console.error('Pembersihan selfie kecemasan gagal:', error);
    return json(res, 503, { error: 'Selfie tamat tempoh belum dapat dipadam. Scheduler akan mencuba semula.' });
  }
};
