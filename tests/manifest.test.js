const test = require('node:test');
const assert = require('node:assert/strict');

const manifestHandler = require('../api/manifest');
const brandingSource = require('node:fs').readFileSync(
  require('node:path').join(__dirname, '../js/branding.js'),
  'utf8'
);

function createResponse() {
  return {
    headers: {},
    statusCode: 200,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
}

test('PWA manifest always uses the SATRIA icons instead of the school logo', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => {
    throw new Error('Manifest should not replace SATRIA icons with school settings');
  };

  try {
    const res = createResponse();
    await manifestHandler({
      headers: { host: 'example.vercel.app', 'x-forwarded-proto': 'https' },
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.name, 'SATRIA');
    assert.equal(res.body.short_name, 'SATRIA');
    for (const icon of res.body.icons) {
      assert.match(icon.src, /\/assets\/icons\/icon-(192|512)\.png\?v=20261126$/);
      assert.doesNotMatch(icon.src, /school|logo/i);
    }
  } finally {
    global.fetch = originalFetch;
  }
});

test('browser branding does not replace PWA icons with the school logo', () => {
  assert.doesNotMatch(brandingSource, /const logo = settings\?\.school_logo/);
  assert.doesNotMatch(brandingSource, /new Blob\(\[JSON\.stringify\(manifest\)\]/);
  assert.match(brandingSource, /icon-192\.png\?v=20261126/);
  assert.match(brandingSource, /icon-180\.png\?v=20261126/);
});
