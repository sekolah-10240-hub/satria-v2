export type UserKategori = 'guru' | 'akp' | 'pentadbir';
export type UserRole = 'admin' | 'admin_school' | 'system_admin' | 'super_admin' | 'guru';
export type UserStatus = 'aktif' | 'tidak_aktif' | 'arkib';

export interface User {
  id: string;
  nama: string;
  no_kp: string;
  jawatan: string | null;
  role: UserRole;
  school_id?: string | null;
  kategori: UserKategori;
  status: UserStatus;
  bahagian: string | null;
  telefon: string | null;
  emel: string | null;
  avatar_url: string | null;
  jabatan: string | null;
  biometric_exemption: boolean;
  school_admin_access: boolean;
  arkib_pada?: string | null;
  sebab_arkib?: string | null;
  arkib_oleh?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface Attendance {
  id: string;
  user_id: string;
  tarikh: string;
  masa: string;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  distance: number | null;
  lokasi: string | null;
  location_id: string | null;
  punch_type: 'masuk_sekolah' | 'keluar_sekolah';
  status: 'hadir' | 'lewat' | 'luar_radius' | 'awal' | 'menunggu_pengesahan' | 'ditolak';
  selfie_url: string | null;
  device_id: string | null;
  is_offline?: boolean;
  approval_type?: 'offline' | 'luar_kawasan' | 'offline_luar_kawasan' | null;
  approval_status?: 'pending' | 'approved' | null;
  approved_by?: string | null;
  approved_at?: string | null;
  created_at: string;
  users?: Pick<User, 'nama' | 'no_kp' | 'jawatan' | 'kategori' | 'bahagian' | 'role'>;
}

export interface Location {
  id: string;
  nama_lokasi: string;
  latitude: number;
  longitude: number;
  radius_meter: number;
  jenis_lokasi: 'sekolah' | 'kelas' | 'makmal' | 'dewan' | 'bilik_guru' | 'pejabat' | 'lain';
  status: 'aktif' | 'tidak_aktif';
  created_at: string;
}

export interface Device {
  id: string;
  user_id: string;
  device_id: string;
  device_name: string | null;
  device_type: string | null;
  browser: string | null;
  os: string | null;
  status: 'aktif' | 'tidak_aktif';
  last_used_at: string;
  created_at: string;
  users?: Pick<User, 'nama' | 'no_kp'>;
}

export interface WorkSchedule {
  id: string;
  user_id: string;
  nama_syif: string;
  masa_masuk: string;
  masa_keluar: string;
  waktu_fleksi: boolean;
  fleksi_minit: number;
  hari_bekerja: string[];
  status: 'aktif' | 'tidak_aktif';
  users?: Pick<User, 'nama' | 'kategori'>;
}

export interface LeaveRecord {
  id: string;
  user_id: string;
  jenis: 'cuti_rehat_khas' | 'cuti_sakit' | 'cuti_tanpa_rekod' | 'kursus' | 'mesyuarat' | 'tugas_rasmi' | 'aktiviti_luar' | 'lain_lain_urusan' | 'cuti_guru_sahaja' | 'cuti_peristiwa_ppd';
  tarikh_mula: string;
  tarikh_tamat: string;
  sebab: string | null;
  status: 'pemakluman';
  leave_group_id?: string | null;
  leave_scope?: ('guru' | 'akp' | 'pentadbir')[];
  users?: Pick<User, 'nama' | 'kategori' | 'jawatan' | 'role'>;
}

export interface EmergencyRequest {
  id: string;
  user_id: string;
  sebab: string;
  selfie_url: string | null;
  status: 'menunggu_pengesahan' | 'diluluskan' | 'ditolak';
  ulasan_admin: string | null;
  created_at: string;
  users?: Pick<User, 'nama' | 'no_kp' | 'jawatan'>;
}

export interface AuditLog {
  id: string;
  user_id: string | null;
  aktiviti: string;
  ip_address: string | null;
  browser: string | null;
  device: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  users?: Pick<User, 'nama'>;
}

export interface Announcement {
  id: string;
  tajuk: string;
  kandungan: string;
  jenis: 'pengumuman' | 'makluman' | 'notis';
  sasaran: 'semua' | 'guru' | 'akp' | 'individu';
  target_user_id?: string | null;
  status: 'aktif' | 'tidak_aktif';
  created_at: string;
  expires_at: string | null;
}

export interface Settings {
  id: string;
  school_name: string;
  school_logo: string | null;
  primary_color: string;
  gps_required: boolean;
  selfie_required: boolean;
  biometric_required: boolean;
  max_devices_per_user: number;
  late_threshold_minutes: number;
  radius_sekolah: number;
  radius_kelas: number;
  radius_makmal: number;
  radius_dewan: number;
  radius_pejabat: number;
  gps_min_accuracy: number;
  guru_masa_masuk?: string;
  guru_masa_keluar?: string;
  guru_hari_bekerja?: string[];
  akp_hari_bekerja?: string[];
  akp_masa_masuk?: string;
  akp_masa_keluar?: string;
  guru_masa_keluar_jumaat?: string | null;
  akp_masa_keluar_jumaat?: string | null;
  guru_start_time?: string;
  akp_start_time?: string;
}

export interface DashboardStats {
  totalUsers: number;
  totalGuru: number;
  totalAkp: number;
  hadirHariIni: number;
  belumHadir: number;
  lewat: number;
  luarRadius: number;
  permohonanKecemasan: number;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  created_at: string;
}
