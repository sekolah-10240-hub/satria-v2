const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const sourcePath = path.join(__dirname, '../src/lib/admin-api-proxy.ts');
const source = fs.readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const loadedModule = { exports: {} };
new Function('exports', 'require', 'module', compiled)(
  loadedModule.exports,
  require,
  loadedModule,
);
const { proxyAdminApiRequest } = loadedModule.exports;

const previewEnvironment = {
  VERCEL_ENV: 'preview',
  SATRIA_PREVIEW_API_ORIGIN: 'https://satria-v2-git-feat-emergency-punch-approval-smksdfirst.vercel.app',
  SATRIA_PREVIEW_API_BYPASS_SECRET: 'test-bypass-secret',
};

test('Preview proxy is unavailable outside Preview deployments', async () => {
  let fetchCalled = false;
  const response = await proxyAdminApiRequest(
    new Request('https://admin.example/api/admin/session'),
    ['admin', 'session'],
    { ...previewEnvironment, VERCEL_ENV: 'production' },
    async () => {
      fetchCalled = true;
      return new Response();
    },
  );

  assert.equal(response.status, 404);
  assert.equal(fetchCalled, false);
});

test('Preview proxy requires an origin and Vercel bypass secret', async () => {
  const response = await proxyAdminApiRequest(
    new Request('https://admin.example/api/admin/session'),
    ['admin', 'session'],
    { VERCEL_ENV: 'preview' },
  );

  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /belum lengkap/);
});

test('Preview proxy forwards only approved API paths with bypass header', async () => {
  let capturedUrl;
  let capturedInit;
  const response = await proxyAdminApiRequest(
    new Request('https://admin.example/api/admin/session?mode=test', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'cookie': 'must-not-forward',
        'x-satria-admin-session': 'admin-session',
      },
      body: JSON.stringify({ no_kp: '000000000000' }),
    }),
    ['admin', 'session'],
    previewEnvironment,
    async (url, init) => {
      capturedUrl = url;
      capturedInit = init;
      return Response.json({ error: 'Akaun pentadbir tidak dijumpai.' }, { status: 401 });
    },
  );

  assert.equal(response.status, 401);
  assert.equal(capturedUrl.href, `${previewEnvironment.SATRIA_PREVIEW_API_ORIGIN}/api/admin/session?mode=test`);
  assert.equal(capturedInit.method, 'POST');
  assert.equal(capturedInit.headers.get('x-vercel-protection-bypass'), 'test-bypass-secret');
  assert.equal(capturedInit.headers.get('x-satria-admin-session'), 'admin-session');
  assert.equal(capturedInit.headers.has('cookie'), false);
  assert.deepEqual(JSON.parse(Buffer.from(capturedInit.body).toString()), { no_kp: '000000000000' });
});

test('Preview proxy rejects redirects from a protected upstream', async () => {
  const response = await proxyAdminApiRequest(
    new Request('https://admin.example/api/admin/session'),
    ['admin', 'session'],
    previewEnvironment,
    async () => new Response(null, { status: 302, headers: { Location: 'https://vercel.com/login' } }),
  );

  assert.equal(response.status, 502);
  assert.doesNotMatch(await response.text(), /vercel.com\/login/);
});

test('Preview proxy rejects paths outside the admin API allowlist', async () => {
  const response = await proxyAdminApiRequest(
    new Request('https://admin.example/api/other'),
    ['other'],
    previewEnvironment,
  );

  assert.equal(response.status, 404);
});
