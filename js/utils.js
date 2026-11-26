/**
 * SATRIA Utility Functions
 */
const SatriaUtils = {
  /** Sementara (siasatan GPS): aktif via localStorage 'satria_gps_debug'='1' atau senarai di config.debug.gpsUserIds */
  isGpsDebugEnabled(user) {
    try {
      if (window.localStorage && localStorage.getItem('satria_gps_debug') === '1') return true;
      const ids = (window.SATRIA_CONFIG && SATRIA_CONFIG.debug && SATRIA_CONFIG.debug.gpsUserIds) || [];
      if (!user || !ids.length) return false;
      return ids.includes(user.id) || ids.includes(user.no_kp);
    } catch {
      return false;
    }
  },

  /** Sementara (siasatan GPS): log terperinci untuk pengguna yang diaktifkan sahaja, tiada kesan kepada pengguna lain */
  gpsDebugLog(context, user, data) {
    if (!this.isGpsDebugEnabled(user)) return;
    console.log(`[GPS-DEBUG] ${context}`, {
      user: (user && (user.no_kp || user.id)) || 'unknown',
      loggedAt: new Date().toISOString(),
      ...data
    });
  },

  formatDate(date) {
    const d = date instanceof Date ? date : new Date(date);
    return d.toLocaleDateString('ms-MY', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });
  },

  formatTime(date, withSeconds = true) {
    const d = date instanceof Date ? date : new Date(date);
    const opts = { hour: '2-digit', minute: '2-digit', hour12: true };
    if (withSeconds) opts.second = '2-digit';
    return d.toLocaleTimeString('en-US', opts);
  },

  /** Tukar masa DB (HH:MM atau HH:MM:SS) ke format 12 jam AM/PM */
  formatMasa(masa) {
    if (!masa) return '-';
    const parts = String(masa).split(':').map(Number);
    if (parts.length < 2 || parts.some((n) => Number.isNaN(n))) return masa;
    const d = new Date();
    d.setHours(parts[0], parts[1], parts[2] || 0, 0);
    return this.formatTime(d, Boolean(parts[2]));
  },

  formatDateShort(date) {
    const d = date instanceof Date ? date : new Date(date);
    return d.toLocaleDateString('ms-MY', { day: '2-digit', month: '2-digit', year: 'numeric' });
  },

  getToday() {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;  // Offset dalam ms
    const localDate = new Date(now.getTime() - offset);
    return localDate.toISOString().split('T')[0];
  },

  /** Akhir bulan dari input type="month" (YYYY-MM) */
  getMonthEndDate(bulan) {
    const [year, month] = bulan.split('-').map(Number);
    const lastDay = new Date(year, month, 0).getDate();
    return `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  },

  validateIC(noKp) {
    return /^\d{12}$/.test(noKp.replace(/[-\s]/g, ''));
  },

  formatIC(noKp) {
    const clean = noKp.replace(/[-\s]/g, '');
    if (clean.length <= 6) return clean;
    if (clean.length <= 8) return `${clean.slice(0, 6)}-${clean.slice(6)}`;
    return `${clean.slice(0, 6)}-${clean.slice(6, 8)}-${clean.slice(8)}`;
  },

  getInitials(name) {
    if (!name) return '?';
    return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
  },

  titleCase(text) {
    if (!text) return '';
    return String(text)
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
  },

  debounce(fn, delay = 300) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  },

  generateDeviceId() {
    let id = localStorage.getItem('satria_device_id');
    if (!id) {
      id = this.getCookie('satria_device_id');
    }
    if (!id) {
      // Fallback untuk older browsers yang tidak support crypto.randomUUID()
      const randomUUID = typeof crypto !== 'undefined' && crypto.randomUUID 
        ? crypto.randomUUID() 
        : 'dev_' + Date.now().toString(36) + Math.random().toString(36).substring(2);
      id = randomUUID;
      localStorage.setItem('satria_device_id', id);
      this.setCookie('satria_device_id', id, 365); // 1 tahun
    }
    return id;
  },

  setCookie(name, value, days) {
    const expires = new Date();
    expires.setTime(expires.getTime() + (days * 24 * 60 * 60 * 1000));
    document.cookie = `${name}=${value};expires=${expires.toUTCString()};path=/;SameSite=Lax`;
  },

  getCookie(name) {
    const nameEQ = name + '=';
    const ca = document.cookie.split(';');
    for (let i = 0; i < ca.length; i++) {
      let c = ca[i];
      while (c.charAt(0) === ' ') c = c.substring(1, c.length);
      if (c.indexOf(nameEQ) === 0) return c.substring(nameEQ.length, c.length);
    }
    return null;
  },

  getBrowserInfo() {
    const ua = navigator.userAgent;
    if (ua.includes('Chrome')) return 'Chrome';
    if (ua.includes('Firefox')) return 'Firefox';
    if (ua.includes('Safari')) return 'Safari';
    if (ua.includes('Edge')) return 'Edge';
    return 'Unknown';
  },

  getDeviceName() {
    const ua = navigator.userAgent;
    if (/iPhone/.test(ua)) return 'iPhone';
    if (/iPad/.test(ua)) return 'iPad';
    if (/Android/.test(ua)) return 'Android';
    if (/Windows/.test(ua)) return 'Windows PC';
    if (/Mac/.test(ua)) return 'Mac';
    return 'Unknown Device';
  },

  async getIPAddress(timeoutMs = 1500) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const res = await fetch('https://api.ipify.org?format=json', { signal: controller.signal });
      clearTimeout(timer);
      const data = await res.json();
      return data.ip;
    } catch {
      return null;
    }
  },

  escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  },

  showLoading(message = 'Memuatkan...') {
    let overlay = document.getElementById('loading-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'loading-overlay';
      overlay.className = 'loading-overlay';
      overlay.innerHTML = '<div class="spinner"></div><p style="margin-top:1rem"></p>';
      document.body.appendChild(overlay);
    }
    const text = overlay.querySelector('p');
    if (text) text.textContent = message;
    overlay.style.display = 'flex';
  },

  updateLoading(message) {
    const overlay = document.getElementById('loading-overlay');
    if (!overlay || overlay.style.display === 'none') return;
    const text = overlay.querySelector('p');
    if (text) text.textContent = message;
  },

  hideLoading() {
    const overlay = document.getElementById('loading-overlay');
    if (overlay) overlay.style.display = 'none';
  },

  showToast(message, type = 'info', duration = 4000) {
    let container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const icons = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };
    toast.innerHTML = `<span>${icons[type] || 'ℹ'}</span><span>${this.escapeHtml(message)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  },

  showModal(title, content, buttons = []) {
    this._lastModalFields = null;
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'modal-overlay';
      overlay.innerHTML = `
        <div class="modal">
          <div class="modal-header">
            <h3>${this.escapeHtml(title)}</h3>
            <button class="modal-close" data-action="close">&times;</button>
          </div>
          <div class="modal-body">${content}</div>
          <div class="modal-footer">
            ${buttons.map((b, i) =>
              `<button class="btn ${b.class || 'btn-secondary'}" data-action="${i}">${this.escapeHtml(b.label)}</button>`
            ).join('')}
          </div>
        </div>`;

      overlay.addEventListener('click', (e) => {
        const action = e.target.dataset.action;
        if (action === 'close' || e.target === overlay) {
          overlay.remove();
          this._lastModalFields = null;
          resolve(null);
        } else if (action !== undefined) {
          this._lastModalFields = {};
          overlay.querySelectorAll('input[id], select[id], textarea[id]').forEach((el) => {
            this._lastModalFields[el.id] = el.value;
          });
          overlay.remove();
          resolve(parseInt(action));
        }
      });
      document.body.appendChild(overlay);
    });
  },

  getLastModalFields() {
    return this._lastModalFields || {};
  },

  punchTypeLabel(type) {
    const labels = {
      masuk_sekolah: 'Punch Masuk',
      keluar_sekolah: 'Punch Keluar',
    };
    return labels[type] || type;
  },

  statusLabel(status) {
    const labels = {
      hadir: 'Hadir',
      lewat: 'Lewat',
      luar_radius: 'Luar Radius',
      awal: 'Keluar Awal',
      menunggu_pengesahan: 'Menunggu Pengesahan',
      menunggu: 'Menunggu Kelulusan',
      ditolak: 'Ditolak',
      diluluskan: 'Diluluskan',
      aktif: 'Aktif',
      tidak_aktif: 'Tidak Aktif'
    };
    return labels[status] || status;
  },

  statusBadge(status) {
    const classes = {
      hadir: 'badge-success', lewat: 'badge-warning',
      luar_radius: 'badge-danger', awal: 'badge-danger', menunggu_pengesahan: 'badge-info',
      menunggu: 'badge-warning',
      ditolak: 'badge-danger', diluluskan: 'badge-success',
      aktif: 'badge-success', tidak_aktif: 'badge-muted'
    };
    return `<span class="badge ${classes[status] || 'badge-muted'}">${this.statusLabel(status)}</span>`;
  },

  punchRecordBadge(punchType, status) {
    if (punchType === 'keluar_sekolah') {
      if (status === 'awal') return '<span class="badge badge-danger">Keluar Awal</span>';
      return '<span class="badge badge-success">Selesai</span>';
    }
    return this.statusBadge(status);
  },

  attendanceApprovalBadge(record) {
    if (!record?.approval_status) return '';
    const typeLabels = {
      offline: 'Offline',
      luar_kawasan: 'Luar kawasan',
      offline_luar_kawasan: 'Offline · luar kawasan'
    };
    const label = typeLabels[record.approval_type] || 'Punch';
    const approved = record.approval_status === 'approved';
    return `<span class="badge ${approved ? 'badge-success' : 'badge-warning'}">${label} (${approved ? 'disahkan' : 'perlu pengesahan'})</span>`;
  },

  skeletonLines(count = 2) {
    return Array.from({ length: count }, () =>
      '<div class="skeleton-line"></div>'
    ).join('');
  },

  haptic(ms = 40) {
    if (navigator.vibrate) navigator.vibrate(ms);
  },

  leaveTypeLabel(jenis) {
    const labels = {
      cuti_rehat_khas: 'Cuti Rehat Khas (CRK)',
      cuti_sakit: 'Cuti Sakit',
      cuti_tanpa_rekod: 'Cuti Tanpa Rekod',
      kursus: 'Kursus',
      mesyuarat: 'Mesyuarat',
      tugas_rasmi: 'Tugas Rasmi',
      aktiviti_luar: 'Aktiviti Luar Sekolah',
      lain_lain_urusan: 'Lain-lain Urusan',
      cuti_guru_sahaja: 'Cuti Guru Sahaja',
      cuti_peristiwa_ppd: 'Cuti Peristiwa PPD'
    };
    return labels[jenis] || jenis;
  },

  leaveStatusLabel(status) {
    if (status === 'pemakluman') return 'Pemakluman';
    const labels = {
      menunggu: 'Pemakluman',
      diluluskan: 'Pemakluman',
      ditolak: 'Ditolak',
    };
    return labels[status] || status;
  },

  leaveStatusBadge() {
    return '';
  },

  async clearServiceWorker() {
    if ('serviceWorker' in navigator) {
      try {
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (const registration of registrations) {
          await registration.unregister();
        }
        console.log('Service workers cleared');
        return true;
      } catch (err) {
        console.error('Failed to clear service workers:', err);
        return false;
      }
    }
    return false;
  },

  async clearAllCaches() {
    if ('caches' in window) {
      try {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map(name => caches.delete(name)));
        console.log('All caches cleared');
        return true;
      } catch (err) {
        console.error('Failed to clear caches:', err);
        return false;
      }
    }
    return false;
  },

  async forceRefresh() {
    await this.clearServiceWorker();
    await this.clearAllCaches();
    window.location.reload();
  },
};

window.SatriaUtils = SatriaUtils;
