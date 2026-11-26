/**
 * SATRIA — paparan logo & nama sekolah dari tetapan
 */
const SatriaBranding = {
  async loadSettings() {
    if (!window.satriaDB) return null;
    satriaDB.init();
    return satriaDB.getSettings();
  },

  applyLogo(url, container, fallbackSelector = '.logo-fallback') {
    if (!container || !url?.trim()) return;
    const clean = url.trim();
    let img = container.querySelector('img.school-logo-img');
    if (!img) {
      img = document.createElement('img');
      img.className = 'school-logo-img hidden';
      img.alt = 'Logo Sekolah';
      container.appendChild(img);
    }
    const fallbacks = container.querySelectorAll(fallbackSelector);
    img.onload = () => {
      img.classList.remove('hidden');
      fallbacks.forEach((el) => el.classList.add('hidden'));
    };
    img.onerror = () => {
      img.classList.add('hidden');
      fallbacks.forEach((el) => el.classList.remove('hidden'));
    };
    img.src = clean;
  },

  applySchoolName(name, elId = 'school-name') {
    const el = document.getElementById(elId);
    if (!el || !name) return;
    el.textContent = name;
    el.style.display = 'block';
  },

  _setHeadLink(rel, href) {
    if (!href) return;
    let link = document.querySelector(`link[rel="${rel}"]`);
    if (!link) {
      link = document.createElement('link');
      link.rel = rel;
      document.head.appendChild(link);
    }
    link.href = href;
  },

  applyPwaIcons(settings) {
    this._setHeadLink('icon', '/assets/icons/icon-192.png?v=20260918');
    this._setHeadLink('apple-touch-icon', '/assets/icons/icon-192.png?v=20260918');

    if (settings?.primary_color) {
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', settings.primary_color);
    }

    const manifestLink = document.querySelector('link[rel="manifest"]');
    if (manifestLink && !manifestLink.getAttribute('href')?.includes('/api/manifest')) {
      manifestLink.setAttribute('href', '/api/manifest');
    }
  },

  async apply(opts = {}) {
    const settings = await this.loadSettings();
    if (!settings) return null;

    const schoolName =
      !settings.school_name || settings.school_name === 'Sekolah Menengah SATRIA'
        ? 'SMK SEMOP DARO'
        : settings.school_name;
    this.applySchoolName(schoolName, opts.schoolNameId || 'school-name');

    const schoolLogo = settings.school_logo?.trim() || '/assets/satria-logo.jpg';
    const logoUrl = typeof opts.logoUrl === 'string' ? opts.logoUrl : schoolLogo;
    const containers = opts.logoContainers || [];
    containers.forEach((sel) => {
      const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
      this.applyLogo(logoUrl, el, opts.fallbackSelector || '.logo-fallback');
    });

    this.applyPwaIcons(settings);

    return settings;
  },
};

window.SatriaBranding = SatriaBranding;
