const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'SATRIA-Template-Sekolah.zip');
const excludedDirectories = new Set([
  '.git', '.next', '.next-local', '.node_modules-before-repair', '.temp',
  '.vercel', 'backups', 'backup-push-merge', 'node_modules', 'public',
]);
const excludedFiles = new Set([
  'PANDUAN-STRUKTUR-PROJEK.md', 'satria-session-server.patch',
  'package-for-schools.js', 'SATRIA-Template-Sekolah.zip',
]);

function shouldExclude(name, directory) {
  const lowerName = name.toLowerCase();
  if (excludedFiles.has(name) || name === '.DS_Store') return true;
  if (lowerName.startsWith('.env') || lowerName.includes('backup')) return true;
  if (name.endsWith('.tsbuildinfo') || name.endsWith('.log')) return true;
  return directory && excludedDirectories.has(name);
}

function sanitize(relativePath, source) {
  let text = source.toString('utf8');

  if (relativePath === 'js/config.js') {
    text = text.replace(/(url:\s*)'[^']*'/, "$1''");
    text = text.replace(/(anonKey:\s*)'[^']*'/, "$1''");
    text = text.replace(/(adminPanelUrl:\s*)'[^']*'/, "$1''");
    text = text.replace(/gpsUserIds:\s*\[[^\]]*\]/, 'gpsUserIds: []');
  }

  if (relativePath === 'api/_lib/supabase-admin.js') {
    text = text.replace(/(const SUPABASE_URL = process\.env\.SUPABASE_URL) \|\| '[^']+';/, '$1;');
  }

  if (relativePath === 'api/manifest.js') {
    text = text.replace(
      /const SUPABASE_URL = process\.env\.SUPABASE_URL \|\| '[^']+';\s*const SUPABASE_ANON_KEY = process\.env\.SUPABASE_ANON_KEY\s*\|\|\s*'[^']+';/,
      'const SUPABASE_URL = process.env.SUPABASE_URL;\nconst SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;'
    );
  }

  if (relativePath === 'admin-panel/src/lib/auth.ts') {
    text = text.replace(/process\.env\.NEXT_PUBLIC_SATRIA_API_URL \|\| 'https:\/\/[^']+'/, "process.env.NEXT_PUBLIC_SATRIA_API_URL || ''");
  }

  if (relativePath === 'supabase/schema.sql') {
    const seedMarker = '-- SEED DATA';
    const seedIndex = text.indexOf(seedMarker);
    if (seedIndex !== -1) {
      text = `${text.slice(0, seedIndex)}${seedMarker}\nINSERT INTO settings (school_name, primary_color, gps_required, selfie_required, max_devices_per_user)\nVALUES ('Nama Sekolah Anda', '#184D47', true, true, 1);\n\n-- Add school-specific admin and location after reviewing PANDUAN-EDARAN-SEKOLAH.md\n`;
    }
  }

  text = text.replace(/https:\/\/[a-z0-9-]+\.supabase\.co/gi, 'https://YOUR-SUPABASE-PROJECT.supabase.co');
  text = text.replace(/eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/g, 'YOUR_SUPABASE_ANON_KEY');
  text = text.replace(/https:\/\/satria-[a-z0-9-]+\.vercel\.app/gi, 'https://YOUR-SATRIA-APP.vercel.app');
  text = text.replace(/\b\d{12}\b/g, 'GANTIKAN_NO_KP');

  if (relativePath === 'README.md') {
    text = text.replace('### Akaun Default (Selepas schema.sql)', '### Akaun Sekolah');
    text = text.replace(/\| Admin \| `GANTIKAN_NO_KP` \| Admin SATRIA \|/, '| Admin | - | Cipta akaun admin sekolah sendiri |');
    text = text.replace(/\| Guru \| `GANTIKAN_NO_KP` \| Cikgu Ahmad \|/, '| Guru | - | Tambah guru melalui admin |');
  }

  return Buffer.from(text);
}

async function copyTree(sourceDir, targetDir, relativeDir = '') {
  await fs.mkdir(targetDir, { recursive: true });
  const entries = await fs.readdir(sourceDir, { withFileTypes: true });

  for (const entry of entries) {
    if (shouldExclude(entry.name, entry.isDirectory())) continue;
    const relativePath = path.join(relativeDir, entry.name);
    const sourcePath = path.join(sourceDir, entry.name);
    const targetPath = path.join(targetDir, entry.name);

    if (entry.isDirectory()) {
      await copyTree(sourcePath, targetPath, relativePath);
      continue;
    }

    if (!entry.isFile()) continue;
    const source = await fs.readFile(sourcePath);
    const isText = /\.(css|html|js|json|md|mjs|sql|ts|tsx|txt|xml|yml|yaml)$/.test(entry.name);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, isText ? sanitize(relativePath.split(path.sep).join('/'), source) : source);
  }
}

async function verifyStaging(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await verifyStaging(target);
      continue;
    }
    if (!entry.isFile() || !/\.(css|html|js|json|md|mjs|sql|ts|tsx|txt|xml|yml|yaml)$/.test(entry.name)) continue;

    const content = await fs.readFile(target, 'utf8');
    if (/\b\d{12}\b/.test(content)) throw new Error(`Nombor KP belum dibersihkan: ${path.relative(directory, target)}`);
    if (/nwteasmqpclaequuzdbl|satria-v2-one\.vercel\.app|satria-admin-panel-beryl\.vercel\.app/i.test(content)) {
      throw new Error(`Rujukan deployment asal belum dibersihkan: ${path.relative(directory, target)}`);
    }
    if (/eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/.test(content)) {
      throw new Error(`JWT belum dibersihkan: ${path.relative(directory, target)}`);
    }
  }
}

async function main() {
  const temporaryRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'satria-school-'));
  const staging = path.join(temporaryRoot, 'SATRIA-Template-Sekolah');

  try {
    await copyTree(root, staging);
    await verifyStaging(staging);
    await fs.rm(output, { force: true });
    const zip = spawnSync('zip', ['-q', '-r', output, 'SATRIA-Template-Sekolah'], {
      cwd: temporaryRoot,
      encoding: 'utf8',
    });
    if (zip.error) throw zip.error;
    if (zip.status !== 0) throw new Error(zip.stderr || 'zip gagal dibina.');

    const listing = spawnSync('unzip', ['-Z1', output], { encoding: 'utf8' });
    if (listing.error) throw listing.error;
    if (listing.status !== 0) throw new Error(listing.stderr || 'Zip tidak dapat dibaca semula.');

    const names = listing.stdout.split('\n').filter(Boolean);
    const unsafeEntries = names.filter(name => /(^|\/)(\.env[^/]*|node_modules|\.git|backups)(\/|$)/i.test(name));
    if (unsafeEntries.length) throw new Error(`Kandungan tidak selamat dalam zip: ${unsafeEntries.join(', ')}`);

    for (const required of ['SATRIA-Template-Sekolah/README.md', 'SATRIA-Template-Sekolah/PANDUAN-EDARAN-SEKOLAH.md']) {
      if (!names.includes(required)) throw new Error(`Fail wajib tiada dalam zip: ${required}`);
    }

    console.log(`Zip siap: ${output}`);
    console.log(`Jumlah fail/folder: ${names.length}`);
  } finally {
    await fs.rm(temporaryRoot, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});