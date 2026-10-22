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

  _guessIconType(url) {
    if (url.endsWith('.svg')) return 'image/svg+xml';
    if (url.endsWith('.webp')) return 'image/webp';
    if (/\.jpe?g$/i.test(url)) return 'image/jpeg';
    return 'image/png';
  },

  applyPwaIcons(settings) {
    const logo = settings?.school_logo?.trim();
    const iconHref = logo || '/assets/icons/icon-192.png?v=20260918';

    this._setHeadLink('icon', iconHref);
    this._setHeadLink('apple-touch-icon', iconHref);

    if (settings?.primary_color) {
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', settings.primary_color);
    }

    const manifestLink = document.querySelector('link[rel="manifest"]');
    if (manifestLink && !manifestLink.getAttribute('href')?.includes('/api/manifest')) {
      manifestLink.setAttribute('href', '/api/manifest');
    }

    if (!logo) return;

    const shortName = settings.school_name ? settings.school_name.slice(0, 12) : 'SATRIA';
    const manifest = {
      name: settings.school_name ? `SATRIA - ${settings.school_name}` : 'SATRIA - Sistem Kehadiran',
      short_name: shortName,
      description: 'Sistem Automasi dan Teknologi Rekod Integrasi Kehadiran',
      start_url: '/index.html',
      display: 'standalone',
      orientation: 'portrait-primary',
      background_color: settings.primary_color || '#184D47',
      theme_color: settings.primary_color || '#184D47',
      lang: 'ms',
      scope: '/',
      icons: [
        { src: logo, sizes: '192x192', type: this._guessIconType(logo), purpose: 'any' },
        { src: logo, sizes: '512x512', type: this._guessIconType(logo), purpose: 'any' },
        { src: logo, sizes: '512x512', type: this._guessIconType(logo), purpose: 'maskable' },
      ],
    };

    if (manifestLink?._satriaBlob) {
      URL.revokeObjectURL(manifestLink._satriaBlob);
    }

    const blob = new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' });
    const blobUrl = URL.createObjectURL(blob);
    if (manifestLink) {
      manifestLink.href = blobUrl;
      manifestLink._satriaBlob = blobUrl;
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
    const containers = opts.logoContainers || [];
    containers.forEach((sel) => {
      const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
      this.applyLogo(schoolLogo, el, opts.fallbackSelector || '.logo-fallback');
    });

    this.applyPwaIcons(settings);

    return settings;
  },
};

window.SatriaBranding = SatriaBranding;
