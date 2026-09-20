/**
 * SATRIA WebAuthn device authentication (biometric or device PIN/passcode)
 */
const SatriaWebAuthn = {
  CRED_CACHE_PREFIX: 'satria_bio_creds_',
  CRED_CACHE_TTL: 96 * 60 * 60 * 1000,

  cacheCredentials(userId, credentials) {
    if (!credentials?.length) return;
    localStorage.setItem(`${this.CRED_CACHE_PREFIX}${userId}`, JSON.stringify({
      data: credentials,
      at: Date.now()
    }));
  },

  getCachedCredentials(userId) {
    try {
      const cached = JSON.parse(localStorage.getItem(`${this.CRED_CACHE_PREFIX}${userId}`));
      if (cached?.data?.length && Date.now() - cached.at < this.CRED_CACHE_TTL) {
        return cached.data;
      }
    } catch { /* ignore */ }
    return null;
  },

  async prefetchCredentials(userId) {
    const cached = this.getCachedCredentials(userId);
    if (cached) return cached;

    const credentials = await satriaDB.getBiometricCredentials(userId);
    this.cacheCredentials(userId, credentials);
    return credentials;
  },

  isSupported() {
    return window.PublicKeyCredential !== undefined &&
           typeof window.PublicKeyCredential === 'function';
  },

  async isPlatformAuthenticatorAvailable() {
    if (!this.isSupported()) return false;
    try {
      return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch {
      return false;
    }
  },

  bufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let str = '';
    for (const byte of bytes) str += String.fromCharCode(byte);
    return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },

  base64ToBuffer(base64) {
    const padded = base64.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  },

  async register(user) {
    if (!await this.isPlatformAuthenticatorAvailable()) {
      throw new Error('Peranti anda tidak menyokong biometrik atau PIN/passcode peranti.');
    }

    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userId = new TextEncoder().encode(user.id);

    const options = {
      challenge,
      rp: {
        name: SATRIA_CONFIG.webauthn.rpName,
        id: SATRIA_CONFIG.webauthn.rpId
      },
      user: {
        id: userId,
        name: user.no_kp,
        displayName: user.nama
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 }
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred'
      },
      timeout: SATRIA_CONFIG.webauthn.timeout,
      attestation: 'none'
    };

    const credential = await navigator.credentials.create({ publicKey: options });
    if (!credential) throw new Error('Pendaftaran biometrik/PIN peranti dibatalkan.');

    const credentialId = this.bufferToBase64(credential.rawId);
    const publicKey = this.bufferToBase64(credential.response.getPublicKey());

    const deviceId = SatriaUtils.generateDeviceId();
    await satriaDB.saveBiometricCredential(user.id, credentialId, publicKey, deviceId);
    this.cacheCredentials(user.id, [{ credential_id: credentialId, public_key: publicKey, device_id: deviceId }]);

    return { credentialId, publicKey };
  },

  async authenticate(user, prefetchedCredentials) {
    if (!await this.isPlatformAuthenticatorAvailable()) {
      throw new Error('Peranti anda tidak menyokong biometrik atau PIN/passcode peranti.');
    }

    const credentials = prefetchedCredentials ?? await this.prefetchCredentials(user.id);
    if (!credentials.length) {
      throw new Error('Pengesahan biometrik/PIN peranti belum didaftarkan pada peranti ini.');
    }

    const challenge = crypto.getRandomValues(new Uint8Array(32));

    const options = {
      challenge,
      rpId: SATRIA_CONFIG.webauthn.rpId,
      allowCredentials: credentials.map(c => ({
        type: 'public-key',
        id: this.base64ToBuffer(c.credential_id),
        transports: ['internal']
      })),
      userVerification: 'required',
      timeout: SATRIA_CONFIG.webauthn.timeout
    };

    const assertion = await navigator.credentials.get({ publicKey: options });
    if (!assertion) throw new Error('Pengesahan biometrik/PIN peranti dibatalkan.');

    return { success: true, credentialId: this.bufferToBase64(assertion.rawId) };
  },

  async verifyForAction(user) {
    try {
      const result = await this.authenticate(user);
      return result;
    } catch (err) {
      if (err.name === 'NotAllowedError') {
        throw new Error('Pengesahan biometrik/PIN peranti ditolak. Sila cuba lagi.');
      }
      throw err;
    }
  }
};

window.SatriaWebAuthn = SatriaWebAuthn;
