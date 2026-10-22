const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('account request form loads active schools and submits selected school_id', async () => {
  const elements = new Map();
  const requests = [];
  let submitHandler;

  const form = {
    hidden: true,
    values: {},
    addEventListener(event, handler) {
      if (event === 'submit') submitHandler = handler;
    },
    reset() { this.wasReset = true; },
  };
  const schoolSelect = {
    options: [],
    replaceChildren(...options) { this.options = options; },
    add(option) { this.options.push(option); },
    focus() { this.focused = true; },
  };
  const elementsById = {
    'account-request-link': {},
    'account-request-form': form,
    'request-message': { textContent: '' },
    'request-submit': { disabled: false },
    school_id: schoolSelect,
  };
  const document = {
    getElementById(id) { return elementsById[id] || null; },
  };
  class FormDataMock {
    constructor(target) { this.target = target; }
    [Symbol.iterator]() { return Object.entries(this.target.values)[Symbol.iterator](); }
  }

  vm.runInNewContext(fs.readFileSync(require.resolve('../js/account-requests.js'), 'utf8'), {
    document,
    fetch: async (_url, options) => {
      requests.push(options);
      return {
        ok: true,
        async json() {
          return options?.method === 'POST'
            ? { message: 'Permohonan diterima.' }
            : { enabled: true, schools: [{ id: 'school-123', name: 'Sekolah Contoh' }] };
        },
      };
    },
    AbortController,
    FormData: FormDataMock,
    Option: function Option(text, value) { this.text = text; this.value = value; },
    setTimeout,
    clearTimeout,
  });

  await new Promise(resolve => setImmediate(resolve));
  assert.equal(form.hidden, false);
  assert.equal(elementsById['account-request-link'].hidden, false);
  assert.deepEqual(schoolSelect.options.map(option => option.value), ['', 'school-123']);

  form.values = {
    school_id: 'school-123',
    nama: 'Guru Contoh',
    no_kp: '900101015432',
    telefon: '0123456789',
    emel: '',
  };
  let prevented = false;
  await submitHandler({ preventDefault() { prevented = true; } });

  assert.equal(prevented, true);
  assert.equal(requests.length, 2);
  assert.equal(requests[1].method, 'POST');
  assert.equal(JSON.parse(requests[1].body).school_id, 'school-123');
  assert.equal(form.wasReset, true);
});
