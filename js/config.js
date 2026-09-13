/**
 * SATRIA Configuration
 * Gantikan nilai di bawah dengan kredensial Supabase anda
 */
const SATRIA_CONFIG = {
  supabase: {
    url: 'https://yjlhnmdgdincxtlhkwvw.supabase.co',
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlqbGhubWRnZGluY3h0bGhrd3Z3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE3MDYyNjcsImV4cCI6MjA5NzI4MjI2N30.ONMOrQx2Un_Vz0OH0wgWufbXOzm1iCYatTbnv28-BjY'
  },
  app: {
    name: 'SATRIA',
    fullName: 'Sistem Automasi dan Teknologi Rekod Integrasi Kehadiran',
    version: '2.0.0',
    primaryColor: '#184D47',
    adminPanelUrl: 'https://satria-admin-panel.vercel.app'
  },
  webauthn: {
    rpName: 'SATRIA Attendance',
    rpId: window.location.hostname,
    timeout: 30000
  },
  geofencing: {
    defaultRadius: 100,
    maxAccuracy: 50
  },
  // Sementara: senarai no_kp/id pengguna untuk aktifkan log GPS terperinci semasa siasatan.
  // Tiada kesan kepada pengguna lain. Kosongkan selepas siasatan selesai.
  debug: {
    gpsUserIds: ['810512135799']
  },
  storage: {
    selfiesBucket: 'selfies',
    avatarsBucket: 'avatars',
    logosBucket: 'logos'
  }
};

// Prevent modification
Object.freeze(SATRIA_CONFIG);
Object.freeze(SATRIA_CONFIG.supabase);
Object.freeze(SATRIA_CONFIG.app);
Object.freeze(SATRIA_CONFIG.webauthn);
Object.freeze(SATRIA_CONFIG.geofencing);
Object.freeze(SATRIA_CONFIG.debug);
Object.freeze(SATRIA_CONFIG.storage);
