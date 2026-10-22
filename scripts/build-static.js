const fs = require('fs');
const path = require('path');
const { normalizeSupabaseUrl } = require('../api/_lib/supabase-url');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'public');

const files = [
  'index.html',
  'offline.html',
  'manifest.json',
  'sw.js',
  'service-worker.js'
];

const dirs = ['css', 'js', 'pages', 'assets', 'vendor'];

function removeDir(dir) {
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
}

function copyItem(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const name of fs.readdirSync(src)) {
      copyItem(path.join(src, name), path.join(dest, name));
    }
    return;
  }

  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

removeDir(out);
fs.mkdirSync(out, { recursive: true });

for (const file of files) {
  const src = path.join(root, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required file: ${file}`);
  }
  copyItem(src, path.join(out, file));
}

for (const dir of dirs) {
  const src = path.join(root, dir);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required directory: ${dir}`);
  }
  copyItem(src, path.join(out, dir));
}

// Vercel can build one repo into several isolated SATRIA environments.
// Inject only public client settings into the static app; service_role keys
// are consumed by API functions at runtime and must never enter public assets.
const deploySettings = {
  supabaseUrl: process.env.SATRIA_SUPABASE_URL
    ? normalizeSupabaseUrl(process.env.SATRIA_SUPABASE_URL)
    : undefined,
  supabaseAnonKey: process.env.SATRIA_SUPABASE_ANON_KEY,
  adminPanelUrl: process.env.SATRIA_ADMIN_PANEL_URL,
};
if (process.env.VERCEL === '1') {
  const missing = [
    ...Object.entries(deploySettings).filter(([key, value]) => key !== 'adminPanelUrl' && !value).map(([key]) => key),
    ...['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'].filter((name) => !process.env[name]),
  ];
  if (missing.length) throw new Error(`Missing Vercel build environment variables: ${missing.join(', ')}`);
}
if (Object.values(deploySettings).some(Boolean)) {
  const configPath = path.join(out, 'js/config.js');
  const source = fs.readFileSync(configPath, 'utf8');
  const marker = '// Prevent modification';
  if (!source.includes(marker)) throw new Error('Config injection marker not found in js/config.js.');
  const overrides = [
    deploySettings.supabaseUrl && `SATRIA_CONFIG.supabase.url = ${JSON.stringify(deploySettings.supabaseUrl)};`,
    deploySettings.supabaseAnonKey && `SATRIA_CONFIG.supabase.anonKey = ${JSON.stringify(deploySettings.supabaseAnonKey)};`,
    deploySettings.adminPanelUrl && `SATRIA_CONFIG.app.adminPanelUrl = ${JSON.stringify(deploySettings.adminPanelUrl)};`,
  ].filter(Boolean).join('\n');
  fs.writeFileSync(configPath, source.replace(marker, `${overrides}\n\n${marker}`));
}

console.log('SATRIA static build complete -> public/');
