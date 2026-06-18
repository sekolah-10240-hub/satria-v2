/**
 * SATRIA — shared teacher PWA chrome (bottom nav)
 */
const SatriaTeacherShell = {
  renderBottomNav(active) {
    const items = [
      { id: 'home', href: 'dashboard.html', label: 'Utama', icon: 'home' },
      { id: 'history', href: 'history.html', label: 'Rekod', icon: 'clipboard' },
      { id: 'notif', href: 'notifications.html', label: 'Notifikasi', icon: 'bell' },
      { id: 'profile', href: 'profile.html', label: 'Profil', icon: 'user' },
    ];
    return `<nav class="bottom-nav" aria-label="Navigasi utama">
      ${items.map((item) => `
        <a href="${item.href}" class="bottom-nav-item${active === item.id ? ' active' : ''}">
          <span class="icon">${SatriaIcons[item.icon](22)}</span>
          <span>${item.label}</span>
        </a>
      `).join('')}
    </nav>`;
  },

  mountBottomNav(active) {
    const existing = document.querySelector('.bottom-nav');
    if (existing) existing.remove();
    document.body.insertAdjacentHTML('beforeend', this.renderBottomNav(active));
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
    if (check.within) {
      statusEl.className = 'location-status dalam';
      statusEl.innerHTML = `${SatriaIcons.checkCircle(18)} Dalam kawasan sekolah`;
    } else {
      statusEl.className = 'location-status luar';
      statusEl.innerHTML = `${SatriaIcons.xCircle(18)} Luar kawasan sekolah`;
    }
    if (detailEl) {
      detailEl.textContent = `${SatriaGeofencing.formatDistance(check.distance)} dari ${school.nama_lokasi}`;
    }
    if (techEl) {
      techEl.innerHTML = `
        <div class="location-item"><span class="label">Latitude</span><span class="value">${pos.latitude.toFixed(6)}</span></div>
        <div class="location-item"><span class="label">Longitude</span><span class="value">${pos.longitude.toFixed(6)}</span></div>
        <div class="location-item"><span class="label">Ketepatan</span><span class="value">±${Math.round(pos.accuracy)}m</span></div>
        <div class="location-item"><span class="label">Radius</span><span class="value">${school.radius_meter}m</span></div>`;
    }
  },
};

window.SatriaTeacherShell = SatriaTeacherShell;
