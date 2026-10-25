const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('../admin-panel/node_modules/typescript');

const source = fs.readFileSync(path.join(__dirname, '../admin-panel/src/lib/calendar-import.ts'), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const mod = { exports: {} };
new Function('module', 'exports', js)(mod, mod.exports);
const { parseHolidayImport } = mod.exports;

const TYPES = ['Hari Kebangsaan', 'Hari Malaysia', 'Cuti Akhir Tahun', 'Cuti Penggal 2', 'Lain-lain'];
const sample = fs.readFileSync(path.join(__dirname, '../admin-panel/public/format-import-cuti.txt'), 'utf8');

test('the downloadable sample file parses with no errors', () => {
  const allTypes = [...TYPES, 'Hari Krismas'];
  const result = parseHolidayImport(sample, allTypes);
  assert.deepEqual(result.errors, []);
  assert.equal(result.rows.length, 6);
  assert.equal(result.rows[1].end, '2026-09-16');
  assert.equal(result.rows[4].description, 'Cuti penggal, boleh guna koma dalam catatan');
  assert.equal(result.rows[5].is_working_day, true);
});

test('invalid dates, unknown types and reversed ranges are reported by line', () => {
  const result = parseHolidayImport('2026-02-30,,Hari Malaysia\n2026-09-02,2026-09-01,Hari Malaysia\n2026-09-16,,Cuti Rekaan\n2026-09-16,,hari malaysia', TYPES);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].holiday_type, 'Hari Malaysia');
  assert.equal(result.errors.length, 3);
  assert.match(result.errors[0], /Baris 1/);
  assert.match(result.errors[2], /Baris 3/);
});

test('empty input reports an error', () => {
  assert.equal(parseHolidayImport('# komen sahaja\n\n', TYPES).errors.length, 1);
});
