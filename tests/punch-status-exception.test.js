const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const leaveCode = fs.readFileSync(path.join(__dirname, '..', 'js/leave.js'), 'utf8');
const punchCode = fs.readFileSync(path.join(__dirname, '..', 'js/punch.js'), 'utf8');
const TODAY = '2026-11-24';
const USER = { id: 'u1', school_id: 'school-1' };

function loadPunch(records) {
  const store = {
    'satria:leave:u1': JSON.stringify(records.map((jenis) => ({
      jenis,
      tarikh_mula: TODAY,
      tarikh_tamat: TODAY,
    }))),
  };
  const buttons = {
    masuk: { disabled: false, classList: { toggle() {} } },
    keluar: { disabled: false, classList: { toggle() {} } },
  };
  const hint = { textContent: '' };
  const context = {
    window: {},
    console,
    document: {
      querySelector: (selector) => selector === '[data-punch="masuk_sekolah"]'
        ? buttons.masuk
        : buttons.keluar,
      getElementById: () => hint,
    },
    localStorage: { getItem: (key) => store[key] ?? null },
    SatriaUtils: {
      getToday: () => TODAY,
      leaveTypeLabel: (jenis) => jenis,
    },
    SatriaAuth: { getUser: () => USER },
  };

  vm.runInNewContext(`${leaveCode}\n${punchCode}`, context);
  return { punch: context.window.SatriaPunch, buttons, hint };
}

test('only Lain-lain Urusan is exempt from active-status punch blockers', () => {
  const allowed = loadPunch(['lain_lain_urusan']);
  assert.equal(allowed.punch.getBlocker(USER), null);

  const blockingTypes = [
    'cuti_rehat_khas',
    'cuti_sakit',
    'cuti_tanpa_rekod',
    'tugas_rasmi',
    'mesyuarat',
    'kursus',
    'aktiviti_luar',
  ];
  for (const jenis of blockingTypes) {
    const { punch } = loadPunch([jenis]);
    assert.equal(punch.getBlocker(USER).name, jenis);
  }
});

test('a different active status still blocks both punches alongside Lain-lain Urusan', async () => {
  const { punch, buttons, hint } = loadPunch(['lain_lain_urusan', 'kursus']);
  const blocker = punch.getBlocker(USER);

  assert.equal(blocker.name, 'kursus');
  await assert.rejects(() => punch._execute('masuk_sekolah'), /Punch tidak dibenarkan/);
  await assert.rejects(() => punch._execute('keluar_sekolah'), /Punch tidak dibenarkan/);
  punch.applyPunchButtons({ hasMasuk: false, hasKeluar: false, holiday: blocker });
  assert.equal(buttons.masuk.disabled, true);

  punch.applyPunchButtons({ hasMasuk: true, hasKeluar: false, holiday: blocker });
  assert.equal(buttons.keluar.disabled, true);
  assert.match(hint.textContent, /Punch tidak dibenarkan/);
});

test('Lain-lain Urusan leaves the normal punch-in and punch-out buttons available', () => {
  const { punch, buttons } = loadPunch(['lain_lain_urusan']);
  const blocker = punch.getBlocker(USER);

  punch.applyPunchButtons({ hasMasuk: false, hasKeluar: false, holiday: blocker });
  assert.equal(buttons.masuk.disabled, false);

  punch.applyPunchButtons({ hasMasuk: true, hasKeluar: false, holiday: blocker });
  assert.equal(buttons.keluar.disabled, false);
});
