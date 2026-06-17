/**
 * SATRIA Authentication Module
 */
const SatriaAuth = {
  SESSION_KEY: 'satria_session',
  USER_KEY: 'satria_user',

  getSession() {
    try {
      const session = localStorage.getItem(this.SESSION_KEY);
      return session ? JSON.parse(session) : null;
    } catch { return null; }
  },

  getUser() {
    try {
      const user = localStorage.getItem(this.USER_KEY);
      return user ? JSON.parse(user) : null;
    } catch { return null; }
  },

  setSession(user, token) {
    localStorage.setItem(this.USER_KEY, JSON.stringify(user));
    localStorage.setItem(this.SESSION_KEY, JSON.stringify({
      token,
      userId: user.id,
      deviceId: SatriaUtils.generateDeviceId(),
      loginAt: new Date().toISOString()
    }));
  },

  clearSession() {
    localStorage.removeItem(this.SESSION_KEY);
    localStorage.removeItem(this.USER_KEY);
  },

  isLoggedIn() {
    return !!this.getSession() && !!this.getUser();
  },

  async login(noKpOrUser) {
    let user;
    if (typeof noKpOrUser === 'object' && noKpOrUser?.id) {
      user = noKpOrUser;
    } else {
      const cleanIC = String(noKpOrUser).replace(/[-\s]/g, '');
      if (!SatriaUtils.validateIC(cleanIC)) {
        throw new Error('Nombor kad pengenalan tidak sah. Mesti 12 digit.');
      }
      user = await satriaDB.getUserByIC(cleanIC);
    }

    if (!user) throw new Error('Nombor kad pengenalan tidak dijumpai dalam sistem.');

    const deviceId = SatriaUtils.generateDeviceId();
    SatriaUtils.updateLoading('Menyemak peranti...');

    const [isRegistered, credentials] = await Promise.all([
      satriaDB.isDeviceRegistered(user.id, deviceId),
      SatriaWebAuthn.prefetchCredentials(user.id)
    ]);

    SatriaUtils.updateLoading('Imbas Face ID / Fingerprint...');

    if (isRegistered) {
      await SatriaWebAuthn.authenticate(user, credentials);
    } else {
      const [settings, devices] = await Promise.all([
        satriaDB.getSettings(),
        satriaDB.getDevicesByUser(user.id)
      ]);
      const activeDevices = devices.filter(d => d.status === 'aktif');

      if (activeDevices.length >= (settings?.max_devices_per_user || 1)) {
        throw new Error('Had peranti maksimum dicapai. Sila hubungi pentadbir.');
      }

      await SatriaWebAuthn.register(user);
      await satriaDB.registerDevice(
        user.id, deviceId,
        SatriaUtils.getDeviceName(),
        SatriaUtils.getBrowserInfo()
      );
    }

    SatriaUtils.updateLoading('Menyimpan sesi...');
    const token = await satriaDB.createSession(user.id, deviceId);
    this.setSession(user, token);

    satriaDB.logAudit(user.id, 'Login');
    satriaDB.createNotification(user.id, 'Login Berjaya', `Selamat datang, ${user.nama}!`, 'login');

    return user;
  },

  async logout() {
    const user = this.getUser();
    if (user) {
      satriaDB.logAudit(user.id, 'Logout');
    }
    this.clearSession();
    window.location.href = '/index.html';
  },

  getAdminPanelUrl() {
    const base = SATRIA_CONFIG.app.adminPanelUrl || 'https://satria-v2-ko88.vercel.app';
    return base.replace(/\/$/, '');
  },

  redirectToAdminPanel() {
    window.location.href = `${this.getAdminPanelUrl()}/dashboard`;
  },

  requireAuth(roles = []) {
    if (!this.isLoggedIn()) {
      window.location.href = '/index.html';
      return false;
    }
    const user = this.getUser();
    if (roles.length && !roles.includes(user.role)) {
      if (user.role === 'admin') {
        this.redirectToAdminPanel();
      } else {
        window.location.href = '/pages/teacher/dashboard.html';
      }
      return false;
    }
    return true;
  },

  redirectByRole() {
    const user = this.getUser();
    if (!user) { window.location.href = '/index.html'; return; }
    if (user.role === 'admin') {
      this.redirectToAdminPanel();
      return;
    }
    window.location.href = '/pages/teacher/dashboard.html';
  }
};

window.SatriaAuth = SatriaAuth;
