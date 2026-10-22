const { normalizeSupabaseUrl } = require('./_lib/supabase-url');
const SUPABASE_URL = normalizeSupabaseUrl(process.env.SUPABASE_URL || 'https://nwteasmqpclaequuzdbl.supabase.co');
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY
  || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im53dGVhc21xcGNsYWVxdXV6ZGJsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkyNjMxNDQsImV4cCI6MjEwNDgzOTE0NH0.Kn87CpLXSjCkq5S5eSY7_WrLkmR0tAm7uLeUOW1wjHs';

function iconType(url) {
  if (url.endsWith('.svg')) return 'image/svg+xml';
  if (url.endsWith('.webp')) return 'image/webp';
  if (url.endsWith('.jpg') || url.endsWith('.jpeg')) return 'image/jpeg';
  return 'image/png';
}

function absIcon(origin, url) {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  return `${origin}${url.startsWith('/') ? '' : '/'}${url}`;
}

module.exports = async (req, res) => {
  const origin = req.headers['x-forwarded-proto']
    ? `${req.headers['x-forwarded-proto']}://${req.headers.host}`
    : `https://${req.headers.host}`;

  let schoolName = null;
  let schoolLogo = null;
  let primaryColor = '#184D47';

  try {
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/settings?select=school_name,school_logo,primary_color&limit=1`,
      {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      }
    );
    if (response.ok) {
      const rows = await response.json();
      const s = rows[0];
      if (s) {
        schoolName = s.school_name;
        schoolLogo = s.school_logo;
        primaryColor = s.primary_color || primaryColor;
      }
    }
  } catch {
    /* fallback ke lalai */
  }

  const icon192 = absIcon(origin, schoolLogo) || `${origin}/assets/icons/icon-192.png`;
  const icon512 = absIcon(origin, schoolLogo) || `${origin}/assets/icons/icon-512.png`;
  const shortName = schoolName ? schoolName.slice(0, 12) : 'SATRIA';

  const manifest = {
    name: schoolName ? `SATRIA - ${schoolName}` : 'SATRIA - Sistem Kehadiran',
    short_name: shortName,
    description: 'Sistem Automasi dan Teknologi Rekod Integrasi Kehadiran',
    start_url: '/index.html',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: primaryColor,
    theme_color: primaryColor,
    lang: 'ms',
    scope: '/',
    categories: ['education', 'productivity'],
    icons: [
      { src: icon192, sizes: '192x192', type: iconType(icon192), purpose: 'any' },
      { src: icon512, sizes: '512x512', type: iconType(icon512), purpose: 'any' },
      { src: icon512, sizes: '512x512', type: iconType(icon512), purpose: 'maskable' },
    ],
    shortcuts: [
      {
        name: 'Dashboard Guru',
        url: '/pages/teacher/dashboard.html',
        description: 'Punch kehadiran',
      },
    ],
  };

  res.setHeader('Content-Type', 'application/manifest+json');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.status(200).json(manifest);
};
