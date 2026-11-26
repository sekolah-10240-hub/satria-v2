function iconType(url) {
  if (url.endsWith('.svg')) return 'image/svg+xml';
  if (url.endsWith('.webp')) return 'image/webp';
  if (url.endsWith('.jpg') || url.endsWith('.jpeg')) return 'image/jpeg';
  return 'image/png';
}

module.exports = async (req, res) => {
  const origin = req.headers['x-forwarded-proto']
    ? `${req.headers['x-forwarded-proto']}://${req.headers.host}`
    : `https://${req.headers.host}`;

  const icon192 = `${origin}/assets/icons/icon-192.png?v=20261126`;
  const icon512 = `${origin}/assets/icons/icon-512.png?v=20261126`;
  const primaryColor = '#184D47';
  const shortName = 'SATRIA';

  const manifest = {
    name: 'SATRIA',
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
