/**
 * SATRIA — Teacher Dashboard
 */
const SatriaTeacherDashboard = {
  statusIcons: {
    hadir: () => SatriaIcons.checkCircle(16),
    lewat: () => SatriaIcons.clock(16),
    belum: () => SatriaIcons.circleDashed(16),
    luar: () => SatriaIcons.xCircle(16),
    awal: () => SatriaIcons.xCircle(16),
    cuti: () => SatriaIcons.circleDashed(16),
  },

  mountIcons() {
    const map = {
      '#notif-btn .icon-svg-wrap': SatriaIcons.bell(22),
      '.btn-logout-icon': SatriaIcons.logOut(16),
      '.section-icon-punch': SatriaIcons.clock(18),
      '.section-icon-aktiviti': SatriaIcons.clipboard(18),
      '.section-icon-pin': SatriaIcons.mapPin(18),
      '.section-icon-map': SatriaIcons.map(16),
    };
    Object.entries(map).forEach(([sel, html]) => {
      const el = document.querySelector(sel);
      if (el) el.innerHTML = html;
    });
    const masuk = document.querySelector('.punch-icon-masuk');
    const keluar = document.querySelector('.punch-icon-keluar');
    if (masuk) masuk.innerHTML = SatriaIcons.school(28);
    if (keluar) keluar.innerHTML = SatriaIcons.doorOpen(28);
    const statusIcon = document.querySelector('.action-icon-status');
    const emergencyIcon = document.querySelector('.action-icon-emergency');
    if (statusIcon) statusIcon.innerHTML = SatriaIcons.fileText(20);
    if (emergencyIcon) emergencyIcon.innerHTML = SatriaIcons.alertTriangle(20);
  },

  async loadBranding() {
    const settings = await SatriaBranding.apply();
    const logoContainer = document.getElementById('dashboard-school-logo');
    if (!logoContainer || !settings?.school_logo) return;

    const image = document.createElement('img');
    image.src = settings.school_logo;
    image.alt = 'Logo sekolah';
    image.onerror = () => {
      logoContainer.replaceChildren();
      logoContainer.hidden = true;
    };
    logoContainer.replaceChildren(image);
    logoContainer.hidden = false;
  },

  startClock() {
    const tick = () => {
      const now = new Date();
      const clock = document.getElementById('clock');
      const date = document.getElementById('clock-date');
      if (clock) clock.textContent = SatriaUtils.formatTime(now, false);
      if (date) date.textContent = SatriaUtils.formatDateShort(now);
    };
    tick();
    const timer = setInterval(tick, 1000);
    if (timer?.unref) timer.unref();
  },

  /** Langkau langkah rangkaian yang tersangkut atau gagal supaya paparan offline tidak terhenti. */
  async safe(task, timeoutMs = 5000, fallback = null) {
    let timer;
    try {
      const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(fallback), timeoutMs); });
      return await Promise.race([Promise.resolve().then(task), timeout]);
    } catch (err) {
      console.warn('Langkah dashboard dilangkau:', err);
      return fallback;
    } finally {
      clearTimeout(timer);
    }
  },

  /** Lokasi sekolah: server dahulu; jika gagal/offline guna salinan tersimpan dalam peranti. */
  async loadLocations(userId, { cacheOnly = false } = {}) {
    const key = `locations:${userId}`;
    const lsKey = `satria:${key}`;
    const online = !cacheOnly && navigator.onLine !== false
      ? await this.safe(() => satriaDB.getActiveLocations(), 5000, null)
      : null;
    if (online?.length) {
      this.safe(() => SatriaOfflinePunch.setCache(key, online), 3000);
      try { localStorage.setItem(lsKey, JSON.stringify(online)); } catch { /* storan penuh */ }
      return online;
    }
    const own = await this.safe(() => SatriaOfflinePunch.getCache(key), 3000, null);
    if (own?.value?.length) return own.value;
    const cached = await this.safe(() => SatriaOfflinePunch.getPunchContext(userId), 3000, null);
    if (cached?.locations?.length) return cached.locations;
    try {
      const stored = JSON.parse(localStorage.getItem(lsKey) || 'null');
      if (Array.isArray(stored)) return stored;
    } catch { /* abaikan */ }
    return [];
  },

  renderHoliday(day) {
    const el = document.getElementById('holiday-banner');
    if (!el) return;
    if (!day?.holiday) {
      el.hidden = true;
      el.textContent = '';
      return;
    }
    el.hidden = false;
    el.textContent = day.kind === 'leave' ? day.text : (day.detail ? `Cuti: ${day.name} — ${day.detail}` : `Cuti: ${day.name}`);
  },

  renderTodayRecords(records) {
    const container = document.getElementById('today-records');
    if (!container) return;
    if (!records.length) {
      container.innerHTML = '<div class="empty-state compact"><p>Tiada rekod punch hari ini</p></div>';
      return;
    }
    container.innerHTML = records.map((r) => `
      <div class="record-card">
        <div>
          <strong>${SatriaUtils.punchTypeLabel(r.punch_type)}</strong>
          <p class="record-meta">${SatriaUtils.formatMasa(r.masa)} · ${r.lokasi || '-'}</p>
        </div>
        <div class="record-badges">
          ${SatriaUtils.punchRecordBadge(r.punch_type, r.status)}
          ${SatriaUtils.attendanceApprovalBadge(r)}
        </div>
      </div>
    `).join('');
  },

  async updateOfflineStatus(userId) {
    const el = document.getElementById('offline-punch-status');
    if (!el || !window.SatriaOfflinePunch) return;

    try {
      const count = await SatriaOfflinePunch.countPending(userId);

      if (count > 0) {
        el.textContent = `⏳ ${count} rekod punch menunggu sync`;
        el.style.display = 'block';
      } else {
        el.textContent = '';
        el.style.display = 'none';
      }
    } catch (err) {
      console.warn('Gagal membaca status punch offline:', err);
      el.textContent = '';
      el.style.display = 'none';
    }
  },

  canApproveAttendance(user) {
    return ['admin', 'admin_school', 'system_admin'].includes(user?.role)
      || user?.school_admin_access === true;
  },

  async loadAttendanceApprovals(user) {
    const section = document.getElementById('attendance-approval-section');
    const list = document.getElementById('attendance-approval-list');
    const showAllButton = document.getElementById('attendance-approval-show-all');
    if (!section || !list) return;
    if (!this.canApproveAttendance(user)) {
      section.hidden = true;
      list.replaceChildren();
      return;
    }
    section.hidden = false;
    list.innerHTML = '<p class="record-meta">Memuatkan rekod...</p>';
    if (showAllButton) showAllButton.style.display = 'none';

    try {
      const session = SatriaAuth.getSession();
      const response = await fetch(`${window.location.origin}/api/admin/users?action=attendance-approval`, {
        cache: 'no-store',
        headers: { 'x-satria-session': session?.token || '' }
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Gagal memuatkan rekod pengesahan.');
      const records = result.data || [];
      const today = SatriaUtils.getToday();
      const todayRecords = records.filter((record) => record.tarikh === today);
      const renderRecords = this._showAllAttendanceApprovals ? records : todayRecords;
      if (!records.length) {
        list.innerHTML = '<p class="record-meta">Tiada punch menunggu pengesahan.</p>';
        return;
      }
      if (!renderRecords.length) {
        list.innerHTML = '<p class="record-meta">Tiada punch menunggu pengesahan hari ini.</p>';
      } else {
        list.innerHTML = renderRecords.map((record) => {
          const type = record.approval_type === 'luar_kawasan'
            ? 'Luar kawasan'
            : record.approval_type === 'offline_luar_kawasan'
              ? 'Offline · luar kawasan'
              : 'Offline';
          return `<div class="record-approval-item">
            <div>
              <strong>${SatriaUtils.escapeHtml(record.users?.nama || 'Pengguna')}</strong>
              <p class="record-meta">${SatriaUtils.escapeHtml(SatriaUtils.punchTypeLabel(record.punch_type))} · ${SatriaUtils.escapeHtml(record.tarikh)} ${SatriaUtils.escapeHtml(record.masa?.slice(0, 5) || '')} · ${type}</p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-approve-attendance="${SatriaUtils.escapeHtml(record.id)}">Sahkan</button>
          </div>`;
        }).join('');
      }

      if (showAllButton && records.some((record) => record.tarikh !== today)) {
        showAllButton.style.display = '';
        showAllButton.textContent = this._showAllAttendanceApprovals
          ? 'Tunjukkan rekod hari ini sahaja →'
          : 'Lihat semua rekod →';
        showAllButton.onclick = () => {
          this._showAllAttendanceApprovals = !this._showAllAttendanceApprovals;
          this.loadAttendanceApprovals(user);
        };
      } else if (showAllButton) {
        showAllButton.style.display = 'none';
      }

      list.querySelectorAll('[data-approve-attendance]').forEach((button) => {
        button.addEventListener('click', async () => {
          button.disabled = true;
          try {
            const approveResponse = await fetch(`${window.location.origin}/api/admin/users?action=attendance-approval`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-satria-session': session?.token || ''
              },
              body: JSON.stringify({ attendance_id: button.dataset.approveAttendance })
            });
            const approveResult = await approveResponse.json().catch(() => ({}));
            if (!approveResponse.ok) throw new Error(approveResult.error || 'Gagal mengesahkan punch.');
            SatriaUtils.showToast('Punch berjaya disahkan.', 'success');
            await this.loadAttendanceApprovals(user);
          } catch (error) {
            button.disabled = false;
            SatriaUtils.showToast(error.message || 'Gagal mengesahkan punch.', 'error');
          }
        });
      });
    } catch (error) {
      // A transient or stale session response should not look like an action
      // error on a page that the user only opened. Keep the approval section
      // out of the way and leave diagnostics in the console.
      console.warn('Gagal memuatkan senarai pengesahan punch:', error);
      section.hidden = true;
      list.replaceChildren();
    }
  },

  async refresh(user, { cacheOnly = false } = {}) {
    // Jika online, selaraskan rekod offline dahulu sebelum menentukan status butang.
    if (!cacheOnly && navigator.onLine && window.SatriaOfflinePunch) {
      try {
        await SatriaOfflinePunch.syncPending(user.id);
      } catch (err) {
        console.warn('Offline punch sync sebelum refresh gagal:', err);
      }
    }

    if (!cacheOnly) {
      if (window.SatriaHoliday) await this.safe(() => window.SatriaHoliday.load(user.school_id), 5000);
      if (window.SatriaLeave) await this.safe(() => window.SatriaLeave.syncCache(user.id), 5000);
    }
    const status = await SatriaPunch.getTodayStatus(user.id, { cacheOnly });
    this.renderHoliday(status.holiday);
    const pill = document.getElementById('status-pill');
    const icon = document.getElementById('status-icon');
    const label = document.getElementById('status-label');
    const key = status.status === 'luar_radius' ? 'luar' : status.status;

    if (pill) pill.className = `status-pill ${key}`;
    if (icon) icon.innerHTML = this.statusIcons[key]?.() || this.statusIcons.belum();
    if (label) label.textContent = status.heroLabel;

    this.renderTodayRecords(status.records);
    await this.updateOfflineStatus(user.id);
    if (!cacheOnly) await this.loadAttendanceApprovals(user);
    SatriaPunch.applyPunchButtons(status);
    SatriaPunch.maybeRemindPunchIn(user.id, status);
    SatriaPunch.maybeRemindPunchOut(user.id, status);
    if (!cacheOnly) await this.safe(() => SatriaLeave.loadDashboard(user.id, 'leave-today'), 5000);
  },

  async init() {
    if (!SatriaAuth.requireAuth(['guru', 'admin', 'admin_school', 'system_admin'])) return;

    const db = satriaDB.init();
    if (!db) {
      console.error('Supabase client initialization failed');
      SatriaUtils.showToast('Gagal memuatkan database. Sila refresh halaman.', 'error');
      return;
    }

    const user = SatriaAuth.getUser();

    // Sediakan konteks Offline Punch di belakang tabir semasa internet tersedia.
    SatriaPunch.primeOfflineContext().catch((err) => {
      console.warn('Offline punch cache prime failed:', err);
    });

    // Leave forms must remain usable while dashboard data and GPS are loading.
    document.getElementById('btn-maklum-status')?.addEventListener('click', async () => {
      const btn = document.getElementById('btn-maklum-status');
      btn.disabled = true;
      try {
        const ok = await SatriaLeave.openForm(user.id);
        if (ok) await this.refresh(user);
      } catch (err) {
        SatriaUtils.showToast(err.message || 'Ralat berlaku.', 'error');
      } finally {
        btn.disabled = false;
      }
    });

    this.mountIcons();

    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Selamat Pagi' : hour < 14 ? 'Selamat Tengah Hari' : hour < 19 ? 'Selamat Petang' : 'Selamat Malam';
    document.getElementById('welcome-text').textContent = `${greeting},`;
    document.getElementById('profile-name').textContent = SatriaUtils.titleCase(user.nama);
    document.getElementById('profile-role').textContent = SatriaUtils.titleCase(user.jawatan || 'Guru');
    document.getElementById('profile-avatar').textContent = SatriaUtils.getInitials(user.nama);

    this.startClock();
    document.querySelectorAll('[data-punch]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (btn.disabled) return;
        btn.disabled = true;
        try {
          await SatriaPunch.execute(btn.dataset.punch);
          await this.refresh(user);
        } catch (err) {
          SatriaUtils.showToast(err.message, 'error');
          await this.refresh(user);
        }
      });
    });

    // Paparkan status punch dan lokasi sekolah daripada simpanan peranti dahulu, sebelum sebarang rangkaian.
    const locations = (await this.safe(() => this.loadLocations(user.id, { cacheOnly: true }), 4000, [])) || [];
    let lastPos = null;
    SatriaMap.init('teacher-map');
    SatriaMap.addAllLocations('teacher-map', locations);
    const onPosition = (pos) => {
      lastPos = pos;
      SatriaTeacherShell.updateLocationSummary(pos, locations);
      SatriaMap.addUserMarker('teacher-map', pos.latitude, pos.longitude, pos.accuracy);
    };
    SatriaGeofencing.startWatching(onPosition);
    SatriaGeofencing.getCurrentPosition().then(onPosition).catch(() => {
      const statusEl = document.getElementById('location-status');
      if (statusEl && !lastPos) {
        statusEl.className = 'location-status neutral';
        statusEl.innerHTML = `${SatriaIcons.mapPin(18)} Mengesan lokasi GPS...`;
      }
    });
    await this.safe(() => this.refresh(user, { cacheOnly: true }), 4000);

    // Kemas kini lokasi daripada server di belakang tabir (juga menyimpan cache baharu).
    const syncLocations = async () => {
      const fresh = await this.loadLocations(user.id);
      if (!fresh.length) return;
      locations.splice(0, locations.length, ...fresh);
      SatriaMap.addAllLocations('teacher-map', locations);
      if (lastPos) SatriaTeacherShell.updateLocationSummary(lastPos, locations);
    };
    syncLocations().catch(() => {});
    window.addEventListener('online', () => { syncLocations().catch(() => {}); });

    await this.safe(() => this.loadBranding());

    await this.safe(() => this.refresh(user), 8000);

    const notifs = (await this.safe(() => satriaDB.getNotifications(user.id), 5000, [])) || [];
    const unread = notifs.filter((n) => !n.read).length;
    SatriaTeacherShell.initChrome('home', unread);

    const headerBadge = document.querySelector('.notification-badge');
    if (headerBadge && unread > 0) {
      headerBadge.textContent = unread;
      headerBadge.style.display = 'flex';
    }

    const refreshNotificationBadge = async () => {
      if (document.hidden) return;
      if (document.hidden || navigator.onLine === false) return;
      const latest = await this.safe(() => satriaDB.getNotifications(user.id), 5000, null);
      if (!latest) return;
      const latestUnread = latest.filter((notification) => !notification.read).length;
      const badge = document.querySelector('.notification-badge');
      if (!badge) return;
      badge.textContent = latestUnread;
      badge.style.display = latestUnread > 0 ? 'flex' : 'none';
    };
    setInterval(refreshNotificationBadge, 15000);

    const gpsDiagRefreshBtn = document.getElementById('gps-diag-refresh');
    if (gpsDiagRefreshBtn) {
      gpsDiagRefreshBtn.addEventListener('click', async () => {
        gpsDiagRefreshBtn.disabled = true;
        gpsDiagRefreshBtn.textContent = 'Mengesan...';
        try {
          onPosition(await SatriaGeofencing.getCurrentPosition());
        } catch (err) {
          SatriaUtils.showToast(err.message, 'error');
        } finally {
          gpsDiagRefreshBtn.disabled = false;
          gpsDiagRefreshBtn.textContent = 'Refresh GPS';
        }
      });
    }

    // Start location tracking
    SatriaLocationTracker.start(user.id);

    document.getElementById('btn-emergency')?.addEventListener('click', async () => {
      const result = await SatriaUtils.showModal(
        'Permohonan Kecemasan',
        `<div class="form-group"><label class="form-label">Sebab</label>
         <textarea class="form-textarea" id="emergency-reason" rows="3" placeholder="Nyatakan sebab..."></textarea></div>`,
        [{ label: 'Batal', class: 'btn-secondary' }, { label: 'Hantar', class: 'btn-danger' }]
      );
      if (result !== 1) return;
      const reason = SatriaUtils.getLastModalFields()['emergency-reason'];
      if (!reason) {
        SatriaUtils.showToast('Sila nyatakan sebab.', 'warning');
        return;
      }
      await SatriaPunch.submitEmergency('masuk_sekolah', reason);
      await this.refresh(user);
    });


    // Sync pending offline punches when connection is available
    const syncOfflinePunches = async () => {
      if (!navigator.onLine) return;

      try {
        const result = await SatriaOfflinePunch.syncPending(user.id);

        if (result.synced > 0) {
          SatriaUtils.showToast(
            `${result.synced} rekod punch offline berjaya diselaraskan.`,
            'success'
          );
          await this.refresh(user);
        }
      } catch (err) {
        console.warn('Offline punch sync gagal:', err);
      }
    };

    window.addEventListener('online', syncOfflinePunches);
    syncOfflinePunches();
    this.updateOfflineStatus(user.id);

    SatriaNotifications.requestPermission();
    SatriaTeacherShell.setupPullRefresh(() => this.refresh(user));
  },
};

window.SatriaTeacherDashboard = SatriaTeacherDashboard;
