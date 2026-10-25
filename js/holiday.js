/**
 * SATRIA — Takwim cuti. Cuti Kementerian (school_id NULL) dan cuti sekolah dibaca melalui RPC,
 * disimpan dalam peranti supaya semakan cuti tetap berfungsi tanpa internet.
 */
const SatriaHoliday = {
  /**
   * Tentukan status sesuatu hari.
   * Keutamaan: entri sekolah, entri Kementerian, kemudian hujung minggu.
   * Entri is_working_day=true (cth. aktiviti) membatalkan cuti Sabtu.
   */
  resolveDay(dateStr, entries, schoolId) {
    const list = (entries || []).filter((e) => e.calendar_date === dateStr);
    const own = list.find((e) => schoolId && e.school_id === schoolId);
    const national = list.find((e) => !e.school_id);
    const entry = own || national;
    const dow = new Date(`${dateStr}T00:00:00`).getDay();

    if (entry) {
      if (entry.is_working_day) {
        return { holiday: false, name: entry.description || entry.holiday_type || 'Hari bekerja', kind: 'bekerja' };
      }
      return {
        holiday: true,
        name: entry.holiday_type || entry.description || 'Cuti',
        detail: entry.holiday_type && entry.description ? entry.description : null,
        kind: entry.school_id ? 'sekolah' : 'kebangsaan',
      };
    }
    if (dow === 0) return { holiday: true, name: 'Cuti Hujung Minggu (Ahad)', kind: 'hujung_minggu' };
    if (dow === 6) return { holiday: true, name: 'Cuti Hujung Minggu (Sabtu)', kind: 'hujung_minggu' };
    return { holiday: false, name: null, kind: null };
  },

  cacheKey(schoolId) {
    return `satria:holidays:${schoolId || 'all'}`;
  },

  readCache(schoolId) {
    try {
      const stored = JSON.parse(localStorage.getItem(this.cacheKey(schoolId)) || 'null');
      return Array.isArray(stored) ? stored : [];
    } catch {
      return [];
    }
  },

  /** Muat takwim dari server (jika online) dan simpan; jika gagal guna salinan peranti. */
  async load(schoolId, { cacheOnly = false } = {}) {
    if (!cacheOnly && navigator.onLine !== false && window.satriaDB) {
      try {
        const year = new Date().getFullYear();
        const { data, error } = await satriaDB.getCalendarForSchool(schoolId, `${year}-01-01`, `${year + 1}-12-31`);
        if (!error && Array.isArray(data)) {
          try { localStorage.setItem(this.cacheKey(schoolId), JSON.stringify(data)); } catch { /* storan penuh */ }
          return data;
        }
      } catch (err) {
        console.warn('Gagal memuat takwim cuti; guna salinan peranti:', err);
      }
    }
    return this.readCache(schoolId);
  },

  async getToday(schoolId, opts) {
    const entries = await this.load(schoolId, opts);
    return this.resolveDay(SatriaUtils.getToday(), entries, schoolId);
  },

  /** Cuti yang disimpan dalam peranti; dipakai oleh punch (sync, tanpa rangkaian). */
  getTodayFromCache(schoolId) {
    return this.resolveDay(SatriaUtils.getToday(), this.readCache(schoolId), schoolId);
  },
};

if (typeof window !== 'undefined') window.SatriaHoliday = SatriaHoliday;
