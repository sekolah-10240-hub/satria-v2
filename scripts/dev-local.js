// Local runner for the existing static app and Vercel-style API handlers.
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const port = Number(process.env.PORT || 3001);
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const staticDirs = new Set(['js', 'css', 'pages', 'assets', 'vendor']);
const staticFiles = new Set(['index.html', 'offline.html', 'manifest.json', 'sw.js', 'service-worker.js']);
const publicSupabase = {
  url: process.env.SUPABASE_URL,
  anonKey: process.env.SUPABASE_ANON_KEY,
};
if (!publicSupabase.url || !publicSupabase.anonKey) {
  throw new Error('SUPABASE_URL dan SUPABASE_ANON_KEY diperlukan dalam .env.local.');
}
if (publicSupabase.anonKey === process.env.SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error('SUPABASE_ANON_KEY mesti kunci anon, bukan service_role.');
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${port}`);
    const parts = decodeURIComponent(url.pathname).split('/').filter(Boolean);
    if (parts.some(part => part.startsWith('.') || part.includes('\\'))) {
      res.writeHead(404).end(); return;
    }
    res.setHeader('Cache-Control', 'no-store');
    if (parts[0] === 'api') {
      if (parts.some(part => part.startsWith('_'))) { res.writeHead(404).end(); return; }
      const relative = parts.join('/').replace(/\.js$/, '') + '.js';
      const file = path.join(root, relative);
      try { await fs.access(file); } catch { res.writeHead(404).end(); return; }
      const chunks = []; let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 1024 * 1024) { res.writeHead(413).end(); return; }
        chunks.push(chunk);
      }
      req.body = Buffer.concat(chunks).toString('utf8');
      req.query = Object.fromEntries(url.searchParams);
      req.headers['x-forwarded-proto'] = 'http';
      res.status = code => { res.statusCode = code; return res; };
      res.json = data => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)); };
      delete require.cache[require.resolve(file)];
      await require(file)(req, res);
      return;
    }
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
    const relative = parts.join('/') || 'index.html';
    if (!staticDirs.has(parts[0]) && !staticFiles.has(relative)) { res.writeHead(404).end(); return; }
    let content;
    try { content = await fs.readFile(path.join(root, relative)); }
    catch { res.writeHead(404).end(); return; }
    if (relative === 'js/config.js') {
      // Apply local values before config.js freezes its configuration objects.
      const marker = '// Prevent modification';
      const source = content.toString();
      if (!source.includes(marker)) throw new Error('Local config insertion point not found.');
      const overrides = '\nSATRIA_CONFIG.supabase = ' + JSON.stringify(publicSupabase) + ';\n'
        + 'SATRIA_CONFIG.app.adminPanelUrl = "http://localhost:3000";\n';
      content = Buffer.from(source.replace(marker, overrides + marker));
    }
    res.setHeader('Content-Type', mime[path.extname(relative)] || 'application/octet-stream');
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch (error) {
    console.error(error.message);
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Local server error; check terminal output.' }));
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`SATRIA Guru: http://localhost:${port}`);
  console.log('Existing Supabase connection is used. No background jobs are started.');
});
