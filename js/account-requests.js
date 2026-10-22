/* Public account applications. This page never creates users or stores an IC. */
(() => {
  const link = document.getElementById('account-request-link');
  const form = document.getElementById('account-request-form');
  const message = document.getElementById('request-message');
  const button = document.getElementById('request-submit');
  const schoolForm = document.getElementById('school-registration-form');
  const schoolToggle = document.getElementById('school-registration-toggle');
  const schoolButton = document.getElementById('school-submit');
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
    if (link) link.hidden = !data.enabled;
    if (form) form.hidden = !data.enabled;
    if (schoolToggle) schoolToggle.hidden = !data.school_registration_enabled;
    if (message) message.textContent = data.enabled ? 'Sila isi maklumat permohonan anda.' : 'Permohonan akaun guru belum dibuka. Pendaftaran sekolah masih tersedia.';
  }).catch(() => {
    if (message) message.textContent = 'Tidak dapat menyambung. Muat semula halaman atau hubungi admin.';
  });
  if (!form) return;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(form));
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
  if (schoolToggle && schoolForm) schoolToggle.addEventListener('click', () => {
    schoolForm.hidden = !schoolForm.hidden;
    if (form) form.hidden = !schoolForm.hidden;
    schoolToggle.textContent = schoolForm.hidden ? 'Daftar sekolah baharu' : 'Kembali ke permohonan akaun guru';
    message.textContent = schoolForm.hidden ? 'Sila isi maklumat permohonan anda.' : 'Pendaftaran sekolah menunggu kelulusan Super Admin.';
  });
  if (schoolForm) schoolForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(schoolForm));
    busy = true; if (schoolButton) schoolButton.disabled = true;
    message.textContent = 'Menghantar pendaftaran sekolah…';
    try {
      const result = await request({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, type: 'school' }) });
      schoolForm.reset(); schoolForm.hidden = true; message.textContent = result.message;
    } catch (error) {
      message.textContent = error.name === 'AbortError' ? 'Sambungan mengambil masa terlalu lama. Cuba semula.' : error.message;
    } finally { busy = false; if (schoolButton) schoolButton.disabled = false; }
  });
})();
