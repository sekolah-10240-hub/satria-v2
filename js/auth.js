/**
 * SATRIA Authentication Module
 * IC sahaja → tawaran pengesahan peranti → log masuk peranti seterusnya
 */const SatriaAuth = {
  SESSION_KEY: 'satria_session',
  USER_KEY: 'satria_user',
  LAST_USER_KEY: 'satria_last_user',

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

  getLastUser() {
    try {
      const user = localStorage.getItem(this.LAST_USER_KEY);
      return user ? JSON.parse(user) : null;
    } catch { return null; }
  },

  saveLastUser(user) {
    localStorage.setItem(this.LAST_USER_KEY, JSON.stringify({
      id: user.id,
      nama: user.nama,
      no_kp: user.no_kp,
      jawatan: user.jawatan,
      role: user.role,
      school_id: user.school_id || null,
      avatar_url: user.avatar_url
    }));
  },

  setSession(user, token, deviceId) {
    localStorage.setItem(this.USER_KEY, JSON.stringify(user));
    localStorage.setItem(this.SESSION_KEY, JSON.stringify({
      token,
      userId: user.id,
      deviceId,
      loginAt: new Date().toISOString()
    }));
    this.saveLastUser(user);
    satriaDB.refreshSessionClient();
  },

  clearSession() {
    localStorage.removeItem(this.SESSION_KEY);
    localStorage.removeItem(this.USER_KEY);
  },

  isLoggedIn() {
    return !!this.getSession() && !!this.getUser();
  },

  async canUseBiometricLogin() {
    const lastUser = this.getLastUser();
    if (!lastUser) return false;
    if (!await SatriaWebAuthn.isPlatformAuthenticatorAvailable()) return false;
    const credentials = SatriaWebAuthn.getCachedCredentials(lastUser.id);
    if (credentials?.length) return true;
    const remote = await satriaDB.getBiometricCredentials(lastUser.id);
    return remote.length > 0;
  },

  async hasBiometricRegistered(userId) {
    const cached = SatriaWebAuthn.getCachedCredentials(userId);
    if (cached?.length) return true;
    const remote = await satriaDB.getBiometricCredentials(userId);
    SatriaWebAuthn.cacheCredentials(userId, remote);
    return remote.length > 0;
  },

  async loginWithIC(noKp) {
    const cleanIC = String(noKp).replace(/[-\s]/g, '');
    if (!SatriaUtils.validateIC(cleanIC)) {
      throw new Error('Nombor kad pengenalan tidak sah. Mesti 12 digit.');
    }

    this.clearSession();
    SatriaUtils.updateLoading('Menyemak akaun...');
    const response = await fetch('/api/admin/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portal: 'teacher', no_kp: cleanIC })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.user) throw new Error(result.error || 'Tidak dapat mengesahkan akaun. Sila cuba lagi.');
    const user = result.user;

    await this.completeSession(user);
    return user;
  },

  async loginWithBiometric() {
    const lastUser = this.getLastUser();
    if (!lastUser) throw new Error('Tiada pengguna tersimpan. Sila log masuk dengan nombor IC.');

    SatriaUtils.updateLoading('Menyemak biometrik / PIN peranti...');
    const user = await satriaDB.getUserById(lastUser.id);
    if (!user || user.status !== 'aktif') {
      throw new Error('Akaun tidak aktif, diarkibkan, atau tidak dijumpai.');
    }

    const credentials = await SatriaWebAuthn.prefetchCredentials(user.id);
    if (!credentials.length) {
      throw new Error('Pengesahan peranti belum didaftarkan. Sila log masuk dengan nombor IC.');
    }

    SatriaUtils.updateLoading('Imbas Face ID / Fingerprint...');
    await SatriaWebAuthn.authenticate(user, credentials);

    await this.completeSession(user);
    return user;
  },

  async completeSession(user) {
    const currentUser = user;
    if (!currentUser?.id || currentUser.status !== 'aktif') {
      console.error('Sesi dibatalkan: users.id tidak wujud atau tidak aktif.', {
        userId: user?.id,
      });
      throw new Error('Akaun pengguna tidak sah atau tidak aktif. Sila log masuk semula.');
    }

    const deviceId = SatriaUtils.generateDeviceId();
    SatriaUtils.updateLoading('Menyemak peranti...');

    const isRegistered = await satriaDB.isDeviceRegistered(currentUser.id, deviceId);
    if (!isRegistered) {
      const [settings, devices] = await Promise.all([
        satriaDB.getSettings(currentUser.school_id || null),
        satriaDB.getDevicesByUser(currentUser.id)
      ]);
      const activeDevices = devices.filter((d) => d.status === 'aktif');
      // Admin account should not be locked out by device quota.
      if (currentUser.role !== 'admin' && activeDevices.length >= (settings?.max_devices_per_user || 1)) {
        throw new Error('Had peranti maksimum dicapai. Sila hubungi pentadbir.');
      }
      await satriaDB.registerDevice(
        currentUser.id,
        deviceId,
        SatriaUtils.getDeviceName(),
        SatriaUtils.getBrowserInfo()
      );
    }

    SatriaUtils.updateLoading('Menyimpan sesi...');
    try {
      const token = await satriaDB.createSession(currentUser.id, deviceId, currentUser.school_id || null);
      this.setSession(currentUser, token, deviceId);
    } catch (error) {
      this.clearSession();
      satriaDB.refreshSessionClient();
      throw error;
    }

    satriaDB.logAudit(currentUser.id, 'Login');
    satriaDB.createNotification(currentUser.id, 'Login Berjaya', `Selamat datang, ${currentUser.nama}!`, 'login');
    return currentUser;
  },

  async registerBiometric(user) {
    if (!await SatriaWebAuthn.isPlatformAuthenticatorAvailable()) {
      throw new Error('Peranti anda tidak menyokong Face ID atau Fingerprint.');
    }
    await SatriaWebAuthn.register(user);
    return true;
  },

  async offerBiometricSetup(user) {
    if (!await SatriaWebAuthn.isPlatformAuthenticatorAvailable()) return false;
    if (await this.hasBiometricRegistered(user.id)) return false;

    const choice = await SatriaUtils.showModal(
      'Daftar Biometrik / PIN Peranti',
      `<p>Log masuk berjaya!</p>
       <p>Adakah anda ingin daftar <strong>Face ID</strong> atau <strong>Fingerprint</strong> untuk log masuk pantas pada masa akan datang?</p>`,
      [
        { label: 'Nanti', class: 'btn-secondary' },
        { label: 'Daftar Sekarang', class: 'btn-primary' }
      ]
    );
    if (choice !== 1) return false;

    SatriaUtils.showLoading('Mendaftar biometrik / PIN peranti...');
    try {
      await this.registerBiometric(user);
      SatriaUtils.hideLoading();
      SatriaUtils.showToast('Biometrik / PIN peranti berjaya didaftarkan!', 'success');
      return true;
    } catch (err) {
      SatriaUtils.hideLoading();
      SatriaUtils.showToast(err.message, 'warning');
      return false;
    }
  },

  async logout() {
    const user = this.getUser();
    if (user) satriaDB.logAudit(user.id, 'Logout');
    this.clearSession();
    window.location.replace('/index.html');
  },

  getAdminPanelUrl() {
    const base = SATRIA_CONFIG.app.adminPanelUrl;
    return base ? base.replace(/\/$/, '') : null;
  },

  redirectToAdminPanel() {
    const base = this.getAdminPanelUrl();
    if (!base) {
      SatriaUtils.showToast('Pautan Admin Panel belum ditetapkan.', 'warning');
      return;
    }
    window.location.href = `${base}/login`;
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
