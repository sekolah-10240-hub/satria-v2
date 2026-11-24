/**
 * SATRIA - Status Cuti / Tugas Rasmi
 */
const SatriaLeave = {
  _submitting: false,

  CUTI_TYPES: new Set(['cuti_rehat_khas', 'cuti_sakit', 'cuti_tanpa_rekod']),
  URUSAN_TYPES: new Set(['tugas_rasmi', 'mesyuarat', 'kursus', 'aktiviti_luar', 'lain_lain_urusan']),

  formHtml(today) {
    return `
      <div class="form-group">
        <label class="form-label" for="leave-mula">Tarikh Mula <span style="color:var(--color-danger)">*</span></label>
        <input type="date" class="form-input" id="leave-mula" value="${today}" required>
      </div>
      <div class="form-group">
        <label class="form-label" for="leave-tamat">Tarikh Tamat <span style="color:var(--color-danger)">*</span></label>
        <input type="date" class="form-input" id="leave-tamat" value="${today}" required>
      </div>
      <div class="form-group">
        <label class="form-label" for="leave-jenis">Jenis Status <span style="color:var(--color-danger)">*</span></label>
        <select class="form-select" id="leave-jenis" required>
          <optgroup label="Cuti (Catatan Pilihan)">
            <option value="cuti_rehat_khas" selected>Cuti Rehat Khas (CRK)</option>
            <option value="cuti_sakit">Cuti Sakit</option>
            <option value="cuti_tanpa_rekod">Cuti Tanpa Rekod</option>
          </optgroup>
          <optgroup label="Tugas / Urusan Rasmi (Butiran Wajib)">
            <option value="tugas_rasmi">Tugas Rasmi</option>
            <option value="mesyuarat">Mesyuarat</option>
            <option value="kursus">Kursus</option>
            <option value="aktiviti_luar">Aktiviti Luar Sekolah</option>
            <option value="lain_lain_urusan">Lain-lain Urusan</option>
          </optgroup>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label" id="leave-catatan-label" for="leave-catatan">Catatan / Butiran (Pilihan)</label>
        <textarea class="form-textarea" id="leave-catatan" rows="3" placeholder="Catatan (pilihan)..."></textarea>
        <small id="leave-catatan-hint" style="color:var(--color-text-secondary);font-size:0.75rem;margin-top:0.25rem;display:block;">Catatan adalah pilihan bagi cuti.</small>
      </div>`;
  },

  formatDateRange(mula, tamat) {
    if (mula === tamat) return SatriaUtils.formatDateShort(mula);
    return `${SatriaUtils.formatDateShort(mula)} — ${SatriaUtils.formatDateShort(tamat)}`;
  },

  async openForm(userId) {
    if (this._submitting) return false;

    // Validate user identity (user only submits for themselves)
    const loggedUser = SatriaAuth.getUser();
    if (!loggedUser || loggedUser.id !== userId) {
      SatriaUtils.showToast('Sesi pengguna tidak sah.', 'error');
      return false;
    }

    const today = SatriaUtils.getToday();
    const modalPromise = SatriaUtils.showModal(
      'Status Cuti / Tugas Rasmi',
      this.formHtml(today),
      [
        { label: 'Batal', class: 'btn-secondary' },
        { label: 'Hantar Pemakluman', class: 'btn-primary' }
      ]
    );

    // Dynamic field update based on selected category
    setTimeout(() => {
      const selectEl = document.getElementById('leave-jenis');
      const labelEl = document.getElementById('leave-catatan-label');
      const textareaEl = document.getElementById('leave-catatan');
      const hintEl = document.getElementById('leave-catatan-hint');

      const updateFields = () => {
        if (!selectEl || !labelEl || !textareaEl) return;
        const val = selectEl.value;
        if (this.URUSAN_TYPES.has(val)) {
          labelEl.innerHTML = 'Catatan / Butiran <span style="color:var(--color-danger)">*</span>';
          textareaEl.placeholder = 'Nyatakan butiran tugasan / urusan rasmi (wajib)...';
          if (hintEl) hintEl.textContent = 'Butiran adalah WAJIB bagi tugas atau urusan rasmi.';
        } else {
          labelEl.innerHTML = 'Catatan / Butiran (Pilihan)';
          textareaEl.placeholder = 'Catatan (pilihan)...';
          if (hintEl) hintEl.textContent = 'Catatan adalah pilihan bagi cuti.';
        }
      };

      if (selectEl) {
        selectEl.addEventListener('change', updateFields);
        updateFields();
      }
    }, 0);

    const result = await modalPromise;
    if (result !== 1) return false;

    const fields = SatriaUtils.getLastModalFields();
    const tarikh_mula = fields['leave-mula']?.trim();
    const tarikh_tamat = fields['leave-tamat']?.trim();
    const jenis = fields['leave-jenis']?.trim();
    const sebab = fields['leave-catatan']?.trim() || null;

    // Validation: required fields
    if (!tarikh_mula || !tarikh_tamat || !jenis) {
      SatriaUtils.showToast('Sila lengkapkan semua medan wajib.', 'warning');
      return false;
    }

    // Validation: date range
    if (tarikh_tamat < tarikh_mula) {
      SatriaUtils.showToast('Tarikh tamat tidak boleh sebelum tarikh mula.', 'warning');
      return false;
    }

    // Validation: urusan requires butiran (sebab)
    if (this.URUSAN_TYPES.has(jenis) && !sebab) {
      SatriaUtils.showToast('Sila nyatakan butiran tugas / urusan rasmi.', 'warning');
      return false;
    }

    // Prevent duplicate submissions
    if (this._submitting) return false;
    this._submitting = true;

    try {
      SatriaUtils.showLoading('Menyemak tarikh...');
      const overlap = await satriaDB.hasOverlappingLeave(userId, tarikh_mula, tarikh_tamat);
      if (overlap) {
        SatriaUtils.hideLoading();
        SatriaUtils.showToast('Tarikh bertindih dengan rekod cuti / tugas sedia ada.', 'warning');
        return false;
      }

      SatriaUtils.showLoading('Menghantar pemakluman...');
      const { error } = await satriaDB.createLeaveRecord({
        user_id: userId,
        jenis,
        tarikh_mula,
        tarikh_tamat,
        sebab,
        status: 'pemakluman',
      });

      if (error) {
        SatriaUtils.showToast(error.message || 'Gagal menghantar pemakluman.', 'error');
        return false;
      }

      satriaDB.logAudit(userId, 'leave_pemakluman', { jenis, tarikh_mula, tarikh_tamat });
      SatriaUtils.showToast('Pemakluman berjaya dihantar.', 'success');
      return true;
    } catch (err) {
      SatriaUtils.showToast(err.message || 'Ralat berlaku.', 'error');
      return false;
    } finally {
      this._submitting = false;
      SatriaUtils.hideLoading();
    }
  },

  renderList(records) {
    if (!records.length) {
      return '<div class="empty-state"><p>Tiada rekod status cuti atau tugas rasmi</p></div>';
    }
    return records.map((r) => `
      <div class="card record-card leave-card">
        <div class="leave-card-main" style="flex:1">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem">
            <strong>${SatriaUtils.leaveTypeLabel(r.jenis)}</strong>
            <span class="badge badge-info">Pemakluman</span>
          </div>
          <p class="leave-card-meta" style="margin:0.25rem 0 0;font-size:0.85rem;color:var(--color-text-secondary);">${this.formatDateRange(r.tarikh_mula, r.tarikh_tamat)}</p>
          ${r.sebab ? `<p class="leave-card-note" style="margin:0.25rem 0 0;font-size:0.85rem;color:var(--color-text-primary);">${SatriaUtils.escapeHtml(r.sebab)}</p>` : ''}
        </div>
      </div>
    `).join('');
  },

  cacheKey(userId) {
    return `satria:leave:${userId}`;
  },

  /** Simpan rekod cuti/tugas rasmi dalam peranti supaya sekatan punch berfungsi tanpa internet. */
  async syncCache(userId) {
    const records = await satriaDB.getLeaveRecordsByUser(userId);
    try {
      localStorage.setItem(this.cacheKey(userId), JSON.stringify(
        records.map((r) => ({ jenis: r.jenis, tarikh_mula: r.tarikh_mula, tarikh_tamat: r.tarikh_tamat, sebab: r.sebab }))
      ));
    } catch { /* storan penuh */ }
    return records;
  },

  getActiveFromCache(userId, today = SatriaUtils.getToday(), { excludeTypes = [] } = {}) {
    try {
      const list = JSON.parse(localStorage.getItem(this.cacheKey(userId)) || '[]');
      const excludedTypes = new Set(excludeTypes);
      return list.find((r) =>
        r.tarikh_mula <= today && r.tarikh_tamat >= today && !excludedTypes.has(r.jenis)
      ) || null;
    } catch {
      return null;
    }
  },

  async loadAndRender(userId, containerId) {
    const records = await satriaDB.getLeaveRecordsByUser(userId);
    const el = document.getElementById(containerId);
    if (el) el.innerHTML = this.renderList(records);
  },

  filterDashboard(records) {
    const today = SatriaUtils.getToday();
    return records.filter(
      (r) => r.tarikh_mula <= today && r.tarikh_tamat >= today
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
        </div>
      `).join('')}
    `;
  },
};

window.SatriaLeave = SatriaLeave;
