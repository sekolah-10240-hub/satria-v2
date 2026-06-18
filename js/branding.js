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

  async apply(opts = {}) {
    const settings = await this.loadSettings();
    if (!settings) return null;

    if (settings.school_name) {
      this.applySchoolName(settings.school_name, opts.schoolNameId || 'school-name');
    }

    if (settings.school_logo) {
      const containers = opts.logoContainers || [];
      containers.forEach((sel) => {
        const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
        this.applyLogo(settings.school_logo, el, opts.fallbackSelector || '.logo-fallback');
      });
    }

    return settings;
  },
};

window.SatriaBranding = SatriaBranding;
