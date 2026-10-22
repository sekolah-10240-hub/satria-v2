/* Public account applications. This page never creates users or stores an IC. */
(() => {
  const link = document.getElementById('account-request-link');
  const form = document.getElementById('account-request-form');
  const message = document.getElementById('request-message');
  const button = document.getElementById('request-submit');
  const schoolSelect = document.getElementById('school_id');
  let busy = false;
  async function request(options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch('/api/account-requests', { ...options, cache: 'no-store', signal: controller.signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Permohonan tidak dapat diproses.');
      return data;
    } finally { clearTimeout(timeout); }
  }
  request().then(data => {
    const schools = Array.isArray(data.schools) ? data.schools : [];
    if (schoolSelect) {
      schoolSelect.replaceChildren(new Option('Pilih sekolah tempat anda berkhidmat', ''));
      for (const school of schools) {
        if (typeof school?.id !== 'string' || typeof school?.name !== 'string') continue;
        schoolSelect.add(new Option(school.name, school.id));
      }
      schoolSelect.disabled = schools.length === 0;
    }
    const canApply = data.enabled && schools.length > 0;
    if (link) link.hidden = !canApply;
    if (form) form.hidden = !canApply;
    if (message) {
      message.textContent = !data.enabled
        ? 'Permohonan akaun belum dibuka. Sila hubungi admin.'
        : schools.length
          ? 'Sila pilih sekolah tempat anda berkhidmat dan isi maklumat anda.'
          : 'Tiada sekolah aktif untuk dipilih. Sila hubungi admin sekolah.';
    }
  }).catch(() => {
    if (message) message.textContent = 'Tidak dapat menyambung. Muat semula halaman atau hubungi admin.';
  });
  if (!form) return;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(form));
    if (!data.school_id) {
      message.textContent = 'Pilih sekolah tempat anda berkhidmat.';
      schoolSelect?.focus();
      return;
    }
    if (!String(data.telefon).trim() && !String(data.emel).trim()) {
      message.textContent = 'Isi telefon atau emel untuk dihubungi admin.'; return;
    }
    busy = true; button.disabled = true; message.textContent = 'Menghantar permohonan…';
    try {
      const result = await request({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      form.reset(); form.hidden = true; message.textContent = result.message;
    } catch (error) {
      message.textContent = error.name === 'AbortError' ? 'Sambungan mengambil masa terlalu lama. Cuba semula; permohonan yang sama tidak akan digandakan.' : error.message;
    } finally { busy = false; button.disabled = false; }
  });
})();
