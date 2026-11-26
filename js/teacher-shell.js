/**
 * SATRIA — shared teacher PWA chrome
 */
const SatriaTeacherShell = {
  renderDesktopNav(active, unread = 0) {
    const items = [
      { id: 'home', href: 'dashboard.html', label: 'Utama', icon: 'home' },
      { id: 'history', href: 'history.html', label: 'Rekod', icon: 'clipboard' },
      { id: 'notif', href: 'notifications.html', label: 'Notifikasi', icon: 'bell', badge: unread },
      { id: 'profile', href: 'profile.html', label: 'Profil', icon: 'user' },
    ];
    const user = SatriaAuth.getUser();
    if ((user?.role === 'system_admin' || user?.school_admin_access === true) && user?.status === 'aktif') {
      items.splice(items.length - 1, 0, {
        id: 'management', href: `${SatriaAuth.getAdminPanelUrl()}/login?next=/users`,
        label: 'Pengurusan', icon: 'school',
      });
    }

    return `<aside class="sidebar teacher-desktop-sidebar">
      <nav class="sidebar-nav" aria-label="Menu Guru">
        <div class="sidebar-section">Menu Guru</div>
        ${items.map((item) => `
          <a href="${item.href}" class="sidebar-link${active === item.id ? ' active' : ''}"${active === item.id ? ' aria-current="page"' : ''}>
            <span class="icon">${SatriaIcons[item.icon](20)}</span>
            <span>${item.label}</span>
            ${item.badge > 0 ? `<span class="teacher-sidebar-badge">${item.badge > 9 ? '9+' : item.badge}</span>` : ''}
          </a>
        `).join('')}
      </nav>
    </aside>`;
  },

  mountDesktopNav(active, unread = 0) {
    document.querySelector('.teacher-desktop-sidebar')?.remove();

    const main = document.querySelector('main.main-content');
    if (!main) return;

    let layout = document.querySelector('.app-layout');
    if (!layout) {
      layout = document.createElement('div');
      layout.className = 'app-layout';
      main.parentNode.insertBefore(layout, main);
      layout.appendChild(main);
    }

    layout.insertAdjacentHTML('afterbegin', this.renderDesktopNav(active, unread));
  },

  renderBottomNav(active, unread = 0) {
    const items = [
      { id: 'home', href: 'dashboard.html', label: 'Utama', icon: 'home' },
      { id: 'history', href: 'history.html', label: 'Rekod', icon: 'clipboard' },
      { id: 'notif', href: 'notifications.html', label: 'Notifikasi', icon: 'bell', badge: unread },
      { id: 'profile', href: 'profile.html', label: 'Profil', icon: 'user' },
    ];
    const user = SatriaAuth.getUser();
    if ((user?.role === 'system_admin' || user?.school_admin_access === true) && user?.status === 'aktif') {
      items.splice(items.length - 1, 0, {
        id: 'management', href: `${SatriaAuth.getAdminPanelUrl()}/login?next=/users`,
        label: 'Pengurusan', icon: 'school',
      });
    }
    return `<nav class="bottom-nav" aria-label="Navigasi utama">
      ${items.map((item) => `
        <a href="${item.href}" class="bottom-nav-item${active === item.id ? ' active' : ''}">
          <span class="icon icon-wrap">
            ${SatriaIcons[item.icon](22)}
            ${item.badge > 0 ? `<span class="nav-badge">${item.badge > 9 ? '9+' : item.badge}</span>` : ''}
          </span>
          <span>${item.label}</span>
        </a>
      `).join('')}
    </nav>`;
  },

  mountBottomNav(active, unread = 0) {
    const existing = document.querySelector('.bottom-nav');
    if (existing) existing.remove();
    document.body.insertAdjacentHTML('beforeend', this.renderBottomNav(active, unread));
  },

  logoutButtonHtml() {
    return `<button type="button" class="btn btn-ghost btn-sm btn-logout" data-action="logout" title="Log Keluar">
      <span class="icon-svg-wrap btn-logout-icon" aria-hidden="true">${SatriaIcons.logOut(16)}</span>
      <span>Log Keluar</span>
    </button>`;
  },

  mountLogoutInHeader() {
    const actions = document.querySelector('.app-header-actions');
    if (!actions || actions.querySelector('[data-action="logout"]')) return;
    actions.insertAdjacentHTML('beforeend', this.logoutButtonHtml());
  },

  bindLogout() {
    document.querySelectorAll('[data-action="logout"]').forEach((btn) => {
      if (btn.dataset.logoutBound) return;
      btn.dataset.logoutBound = '1';
      btn.addEventListener('click', async () => {
        const ok = await SatriaUtils.showModal(
          'Log Keluar',
          '<p>Adakah anda pasti mahu log keluar dari SATRIA?</p>',
          [{ label: 'Batal', class: 'btn-secondary' }, { label: 'Log Keluar', class: 'btn-danger' }]
        );
        if (ok === 1) SatriaAuth.logout();
      });
    });
  },

  initChrome(active, unread = 0) {
    this.mountDesktopNav(active, unread);
    this.mountBottomNav(active, unread);
    this.mountLogoutInHeader();
    this.bindLogout();
    // Re-register an existing browser permission with the server on each teacher page.
    if (window.SatriaNotifications && Notification.permission === 'granted') {
      SatriaNotifications.requestPermission().catch((error) => console.warn('Push sync gagal:', error));
    }
    this.startPunchOutReminder();
  },

  _reminderTimer: null,

  startPunchOutReminder() {
    // Clear existing timer if any
    if (this._reminderTimer) {
      clearInterval(this._reminderTimer);
    }

    const user = SatriaAuth.getUser();
    if (!user) return;

    this._reminderTimer = SatriaPunch.startPunchOutReminder(
      user.id,
      () => SatriaPunch.getTodayStatus(user.id)
    );
  },

  stopPunchOutReminder() {
    if (this._reminderTimer) {
      clearInterval(this._reminderTimer);
      this._reminderTimer = null;
    }
  },

  updateLocationSummary(pos, locations) {
    const statusEl = document.getElementById('location-status');
    const detailEl = document.getElementById('location-detail');
    const techEl = document.getElementById('gps-tech');
    if (!statusEl) return;

    const school = locations.find((l) => l.jenis_lokasi === 'sekolah') || locations[0];
    if (!school) {
      statusEl.className = 'location-status neutral';
      statusEl.innerHTML = `${SatriaIcons.mapPin(18)} Lokasi sekolah belum ditetapkan`;
      if (detailEl) detailEl.textContent = '';
      return;
    }

    const check = SatriaGeofencing.isWithinRadius(pos, school);
    const radius = school.radius_meter || SATRIA_CONFIG.geofencing.defaultRadius || 100;
    const dist = check.distance;
    const accuracy = Number.isFinite(pos.accuracy) ? pos.accuracy : null;
    const maxAccuracy = SATRIA_CONFIG.geofencing.maxAccuracy || 50;
    // GPS boleh tersasar terutama dalam bangunan; longgarkan jarak mengikut ketepatan (accuracy)
    // supaya guru yang sebenarnya dalam kawasan tidak disalah anggap "luar kawasan".
    const adjustedDist = accuracy ? Math.max(0, dist - accuracy) : dist;
    const isUnreliable = accuracy !== null && accuracy > maxAccuracy && adjustedDist > radius;

    if (adjustedDist <= radius) {
      statusEl.className = 'location-status dalam';
      statusEl.innerHTML = `${SatriaIcons.checkCircle(18)} Dalam kawasan sekolah`;
    } else if (isUnreliable) {
      statusEl.className = 'location-status hampir';
      statusEl.innerHTML = `${SatriaIcons.alertTriangle(18)} Lokasi GPS tidak cukup tepat — cuba lagi`;
    } else {
      statusEl.className = 'location-status luar';
      statusEl.innerHTML = `${SatriaIcons.xCircle(18)} Luar kawasan sekolah`;
    }

    if (detailEl) {
      detailEl.textContent = `${SatriaGeofencing.formatDistance(dist)} dari ${school.nama_lokasi}`;
    }
    if (techEl) {
      techEl.innerHTML = `
        <div class="location-item"><span class="label">Latitude</span><span class="value">${pos.latitude.toFixed(6)}</span></div>
        <div class="location-item"><span class="label">Longitude</span><span class="value">${pos.longitude.toFixed(6)}</span></div>
        <div class="location-item"><span class="label">Ketepatan</span><span class="value">±${Math.round(pos.accuracy)}m</span></div>
        <div class="location-item"><span class="label">Radius</span><span class="value">${radius}m</span></div>`;
    }

    this.updateGpsDiagnostics(pos, school, dist, adjustedDist);
  },

  /** Sementara (siasatan GPS): panel diagnostik hanya untuk guru dalam SATRIA_CONFIG.debug.gpsUserIds */
  updateGpsDiagnostics(pos, school, dist, adjustedDist) {
    const panel = document.getElementById('gps-diag-panel');
    const infoEl = document.getElementById('gps-diag-info');
    if (!panel || !infoEl) return;

    const user = window.SatriaAuth && SatriaAuth.getUser && SatriaAuth.getUser();
    const enabled = window.SatriaUtils && SatriaUtils.isGpsDebugEnabled(user);
    if (!enabled) {
      panel.style.display = 'none';
      return;
    }

    panel.style.display = 'block';
    const radius = school.radius_meter || (window.SATRIA_CONFIG && SATRIA_CONFIG.geofencing.defaultRadius) || 100;
    const within = adjustedDist <= radius;
    const readingTime = pos.timestamp ? new Date(pos.timestamp) : new Date();

    infoEl.innerHTML = `
      <div class="location-item"><span class="label">Latitude</span><span class="value">${pos.latitude.toFixed(6)}</span></div>
      <div class="location-item"><span class="label">Longitude</span><span class="value">${pos.longitude.toFixed(6)}</span></div>
      <div class="location-item"><span class="label">GPS Accuracy</span><span class="value">±${Math.round(pos.accuracy || 0)}m</span></div>
      <div class="location-item"><span class="label">Jarak dari sekolah</span><span class="value">${Math.round(dist)}m</span></div>
      <div class="location-item"><span class="label">Koordinat sekolah</span><span class="value">${school.latitude.toFixed(6)}, ${school.longitude.toFixed(6)}</span></div>
      <div class="location-item"><span class="label">Status</span><span class="value">${within ? 'Dalam kawasan sekolah' : 'Luar kawasan sekolah'}</span></div>
      <div class="location-item"><span class="label">Masa bacaan GPS</span><span class="value">${readingTime.toLocaleTimeString('ms-MY')}</span></div>`;
  },

  setupPullRefresh(onRefresh) {
    const main = document.querySelector('.teacher-page');
    if (!main || !('ontouchstart' in window)) return;

    let startY = 0;
    let pulling = false;
    const indicator = document.createElement('div');
    indicator.className = 'pull-indicator';
    indicator.textContent = 'Lepas untuk muat semula';
    main.prepend(indicator);

    main.addEventListener('touchstart', (e) => {
      if (window.scrollY <= 0) startY = e.touches[0].clientY;
    }, { passive: true });

    main.addEventListener('touchmove', (e) => {
      if (window.scrollY > 0 || startY === 0) return;
      const diff = e.touches[0].clientY - startY;
      if (diff > 60 && !pulling) {
        pulling = true;
        indicator.classList.add('visible');
      }
    }, { passive: true });

    main.addEventListener('touchend', async () => {
      if (pulling) {
        indicator.classList.remove('visible');
        await onRefresh();
        SatriaUtils.showToast('Dimuat semula', 'success');
      }
      pulling = false;
      startY = 0;
    });
  },
};

window.SatriaTeacherShell = SatriaTeacherShell;
