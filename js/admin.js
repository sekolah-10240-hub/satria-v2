/**
 * SATRIA Admin Shared Module
 */
const SatriaAdmin = {
  renderSidebar(activePage) {
    const pages = [
      { section: 'Utama' },
      { id: 'dashboard', label: 'Dashboard', icon: '📊', href: 'dashboard.html' },
      { section: 'Pengurusan' },
      { id: 'teachers', label: 'Guru', icon: '👨‍🏫', href: 'teachers.html' },
      { id: 'locations', label: 'Lokasi', icon: '📍', href: 'locations.html' },
      { id: 'devices', label: 'Peranti', icon: '📱', href: 'devices.html' },
      { section: 'Kehadiran' },
      { id: 'emergency', label: 'Kecemasan', icon: '🆘', href: 'emergency.html' },
      { id: 'reports', label: 'Laporan', icon: '📋', href: 'reports.html' },
      { section: 'Sistem' },
      { id: 'audit', label: 'Audit Log', icon: '🔍', href: 'audit.html' },
      { id: 'settings', label: 'Tetapan', icon: '⚙️', href: 'settings.html' }
    ];

    return pages.map(p => {
      if (p.section) return `<div class="sidebar-section">${p.section}</div>`;
      return `<a href="${p.href}" class="sidebar-link ${p.id === activePage ? 'active' : ''}">
        <span class="icon">${p.icon}</span>${p.label}</a>`;
    }).join('');
  },

  renderHeader() {
    const user = SatriaAuth.getUser();
    return `
      <header class="app-header">
        <div class="app-header-brand"><span class="logo-text">SATRIA</span> <span style="font-size:0.75rem;color:var(--color-text-muted);margin-left:0.5rem">Admin</span></div>
        <div class="app-header-actions">
          <span style="font-size:0.8rem;color:var(--color-text-muted)">${SatriaUtils.escapeHtml(user?.nama || '')}</span>
          <button class="btn btn-ghost btn-sm" onclick="SatriaAuth.logout()">Keluar</button>
        </div>
      </header>`;
  },

  renderLayout(activePage, content) {
    return `
      ${this.renderHeader()}
      <div class="app-layout">
        <aside class="sidebar"><nav class="sidebar-nav">${this.renderSidebar(activePage)}</nav></aside>
        <main class="main-content">${content}</main>
      </div>`;
  },

  initPage(activePage) {
    if (!SatriaAuth.requireAuth(['admin'])) return false;
    SatriaAuth.redirectToAdminPanel();
    return false;
  }
};

window.SatriaAdmin = SatriaAdmin;
