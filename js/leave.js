/**
 * SATRIA - Maklum Status Cuti / Tugas Rasmi
 */
const SatriaLeave = {
  formHtml(today) {
    const types = [
      ['cuti_rehat_khas', 'Cuti Rehat Khas (CRK)'],
      ['cuti_sakit', 'Cuti Sakit'],
      ['cuti_tanpa_rekod', 'Cuti Tanpa Rekod'],
      ['tugas_rasmi', 'Tugas Rasmi'],
      ['mesyuarat', 'Mesyuarat'],
      ['kursus', 'Kursus'],
      ['aktiviti_luar', 'Aktiviti Luar Sekolah'],
    ];
    const options = types.map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    return `
      <div class="form-group">
        <label class="form-label">Tarikh Mula</label>
        <input type="date" class="form-input" id="leave-mula" value="${today}">
      </div>
      <div class="form-group">
        <label class="form-label">Tarikh Tamat</label>
        <input type="date" class="form-input" id="leave-tamat" value="${today}">
      </div>
      <div class="form-group">
        <label class="form-label">Jenis Status</label>
        <select class="form-select" id="leave-jenis">${options}</select>
      </div>
      <div class="form-group">
        <label class="form-label">Catatan</label>
        <textarea class="form-textarea" id="leave-catatan" rows="3" placeholder="Nyatakan butiran (pilihan)..."></textarea>
      </div>`;
  },

  formatDateRange(mula, tamat) {
    if (mula === tamat) return SatriaUtils.formatDateShort(mula);
    return `${SatriaUtils.formatDateShort(mula)} — ${SatriaUtils.formatDateShort(tamat)}`;
  },

  async openForm(userId) {
    const today = SatriaUtils.getToday();
    const result = await SatriaUtils.showModal(
      'Maklum Status Cuti / Tugas Rasmi',
      this.formHtml(today),
      [{ label: 'Batal', class: 'btn-secondary' }, { label: 'Hantar', class: 'btn-primary' }]
    );
    if (result !== 1) return false;

    const fields = SatriaUtils.getLastModalFields();
    const tarikh_mula = fields['leave-mula'];
    const tarikh_tamat = fields['leave-tamat'];
    const jenis = fields['leave-jenis'];
    const sebab = fields['leave-catatan']?.trim() || null;

    if (!tarikh_mula || !tarikh_tamat || !jenis) {
      SatriaUtils.showToast('Sila lengkapkan semua maklumat.', 'warning');
      return false;
    }
    if (tarikh_tamat < tarikh_mula) {
      SatriaUtils.showToast('Tarikh tamat tidak boleh sebelum tarikh mula.', 'warning');
      return false;
    }

    const overlap = await satriaDB.hasOverlappingLeave(userId, tarikh_mula, tarikh_tamat);
    if (overlap) {
      SatriaUtils.showToast('Tarikh bertindih dengan permohonan sedia ada.', 'warning');
      return false;
    }

    SatriaUtils.showLoading('Menghantar status...');
    const { error } = await satriaDB.createLeaveRecord({
      user_id: userId,
      jenis,
      tarikh_mula,
      tarikh_tamat,
      sebab,
      status: 'menunggu',
    });
    SatriaUtils.hideLoading();

    if (error) {
      SatriaUtils.showToast(error.message || 'Gagal menghantar status.', 'error');
      return false;
    }

    satriaDB.logAudit(userId, 'leave_submit', { jenis, tarikh_mula, tarikh_tamat });
    SatriaUtils.showToast('Status berjaya dihantar. Menunggu kelulusan admin.', 'success');
    return true;
  },

  renderList(records) {
    if (!records.length) {
      return '<div class="empty-state"><p>Tiada rekod status</p></div>';
    }
    return records.map((r) => `
      <div class="card record-card leave-card">
        <div class="leave-card-main">
          <strong>${SatriaUtils.leaveTypeLabel(r.jenis)}</strong>
          <p class="leave-card-meta">${this.formatDateRange(r.tarikh_mula, r.tarikh_tamat)}</p>
          ${r.sebab ? `<p class="leave-card-note">${SatriaUtils.escapeHtml(r.sebab)}</p>` : ''}
        </div>
        ${SatriaUtils.leaveStatusBadge(r.status)}
      </div>
    `).join('');
  },

  async loadAndRender(userId, containerId) {
    const records = await satriaDB.getLeaveRecordsByUser(userId);
    const el = document.getElementById(containerId);
    if (el) el.innerHTML = this.renderList(records);
  },

  filterDashboard(records) {
    const today = SatriaUtils.getToday();
    return records.filter(
      (r) =>
        r.status === 'menunggu' ||
        (r.tarikh_mula <= today && r.tarikh_tamat >= today)
    ).slice(0, 3);
  },

  async loadDashboard(userId, containerId) {
    const records = await satriaDB.getLeaveRecordsByUser(userId);
    const el = document.getElementById(containerId);
    if (!el) return;
    const relevant = this.filterDashboard(records);
    if (!relevant.length) {
      el.innerHTML = '';
      el.style.display = 'none';
      return;
    }
    el.style.display = 'block';
    el.innerHTML = `
      <div class="aktiviti-divider-label">Cuti / Tugas Rasmi</div>
      ${relevant.map((r) => `
        <div class="record-card">
          <div>
            <strong>${SatriaUtils.leaveTypeLabel(r.jenis)}</strong>
            <p class="record-meta">${this.formatDateRange(r.tarikh_mula, r.tarikh_tamat)}${r.sebab ? ` · ${SatriaUtils.escapeHtml(r.sebab)}` : ''}</p>
          </div>
          ${SatriaUtils.leaveStatusBadge(r.status)}
        </div>
      `).join('')}
    `;
  },
};

window.SatriaLeave = SatriaLeave;
