import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: string | Date) {
  return new Date(date).toLocaleDateString('ms-MY', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

export function formatDateTime(date: string | Date) {
  return new Date(date).toLocaleString('ms-MY', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

export function formatIC(noKp: string) {
  const clean = noKp.replace(/\D/g, '');
  if (clean.length <= 6) return clean;
  if (clean.length <= 8) return `${clean.slice(0, 6)}-${clean.slice(6)}`;
  return `${clean.slice(0, 6)}-${clean.slice(6, 8)}-${clean.slice(8)}`;
}

export function getInitials(name: string) {
  return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
}

export function getToday() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;  // Offset dalam ms
  const localDate = new Date(now.getTime() - offset);
  return localDate.toISOString().split('T')[0];
}

export function getMonthEndDate(bulan: string) {
  const [y, m] = bulan.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
}

export const KATEGORI_LABELS: Record<string, string> = {
  guru: 'Guru',
  akp: 'AKP',
  pentadbir: 'Pentadbir',
};

export const PUNCH_LABELS: Record<string, string> = {
  masuk_sekolah: 'Punch Masuk',
  keluar_sekolah: 'Punch Keluar',
};

export const STATUS_LABELS: Record<string, string> = {
  hadir: 'Hadir',
  lewat: 'Lewat',
  luar_radius: 'Luar Radius',
  awal: 'Keluar Awal',
  menunggu_pengesahan: 'Menunggu',
  ditolak: 'Ditolak',
  aktif: 'Aktif',
  tidak_aktif: 'Tidak Aktif',
  arkib: 'Arkib',
};

export const LEAVE_LABELS: Record<string, string> = {
  cuti_rehat_khas: 'Cuti Rehat Khas',
  cuti_sakit: 'Cuti Sakit',
  cuti_tanpa_rekod: 'Cuti Tanpa Rekod',
  kursus: 'Kursus',
  mesyuarat: 'Mesyuarat',
  tugas_rasmi: 'Tugas Rasmi',
  aktiviti_luar: 'Aktiviti Luar Sekolah',
  lain_lain_urusan: 'Lain-lain Urusan',
  cuti_guru_sahaja: 'Cuti Guru Sahaja',
  cuti_peristiwa_ppd: 'Cuti Peristiwa PPD',
};

export const LOCATION_LABELS: Record<string, string> = {
  sekolah: 'Sekolah',
  kelas: 'Kelas',
  makmal: 'Makmal',
  dewan: 'Dewan',
  bilik_guru: 'Bilik Guru',
  pejabat: 'Pejabat',
  lain: 'Lain-lain',
};
