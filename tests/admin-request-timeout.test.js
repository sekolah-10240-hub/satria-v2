const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('../admin-panel/node_modules/typescript');

test('admin API timeout returns an actionable error instead of leaving pages loading', async () => {
  const source = fs.readFileSync('admin-panel/src/lib/account-requests-api.ts', 'utf8');
  const context = {
    exports: {},
    require: () => ({
      ADMIN_API_BASE: '',
      getAdminContextHeaders: () => ({}),
      getAdminUser: () => null,
    }),
    AbortSignal,
    DOMException,
    fetch: async () => {
      throw new DOMException('The operation timed out.', 'TimeoutError');
    },
  };
  vm.runInNewContext(
    ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
    context,
  );

  await assert.rejects(
    context.exports.adminRequest('/api/admin/account-requests'),
    { message: 'Permintaan admin tamat masa. Sila muat semula dan cuba lagi.' },
  );
});
