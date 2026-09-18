const { spawn } = require('node:child_process');
const path = require('node:path');
if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) {
  throw new Error('SUPABASE_URL dan SUPABASE_ANON_KEY diperlukan dalam .env.local utama.');
}
const { SUPABASE_SERVICE_ROLE_KEY, ...localEnv } = process.env;
if (localEnv.SUPABASE_ANON_KEY === SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error('SUPABASE_ANON_KEY mesti kunci anon, bukan service_role.');
}
const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'dev', '--', '--hostname', '127.0.0.1', '--port', '3000'], {
  cwd: path.resolve(__dirname, '../admin-panel'),
  stdio: 'inherit',
  env: {
    ...localEnv,
    NEXT_PUBLIC_SUPABASE_URL: localEnv.SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: localEnv.SUPABASE_ANON_KEY,
    NEXT_PUBLIC_SATRIA_API_URL: 'http://localhost:3001',
    NEXT_TELEMETRY_DISABLED: '1',
    SATRIA_LOCAL_DISABLE_CACHE: '1',
  },
});
child.on('exit', code => { process.exitCode = code || 0; });
