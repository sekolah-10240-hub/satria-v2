/**
 * SATRIA Supabase Client
 */
class SatriaDB {
  constructor() {
    this.client = null;
    this.initialized = false;
    this._cache = {
      settings: null,
      settingsAt: 0,
      settingsScope: null,
      locations: null,
      locationsAt: 0
    };
    this.CACHE_TTL = 5 * 60 * 1000;
  }

  init() {
    if (this.initialized) return this.client;
    
    if (typeof supabase === 'undefined') {
      console.error('Supabase JS library not loaded');
      return null;
    }
    
    if (!SATRIA_CONFIG?.supabase?.url || !SATRIA_CONFIG?.supabase?.anonKey) {
      console.error('Supabase config missing or invalid');
      return null;
    }
    
    const session = localStorage.getItem('satria_session');
    let sessionToken = null;
    try {
      sessionToken = session ? JSON.parse(session).token : null;
    } catch {
      sessionToken = null;
    }

    this.client = supabase.createClient(
      SATRIA_CONFIG.supabase.url,
      SATRIA_CONFIG.supabase.anonKey,
      {
        global: {
          headers: sessionToken ? { 'x-satria-session': sessionToken } : {},
        },
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      }
    );
    this.initialized = true;
    return this.client;
  }

  get db() {
    if (!this.init()) {
      console.error('Supabase client not initialized');
      throw new Error('Supabase client not initialized');
    }
    return this.client;
  }

  refreshSessionClient() {
    this.client = null;
    this.initialized = false;
    return this.init();
  }

  // Users
  async getUserByIC(noKp) {
    const { data, error } = await this.db
      .from('users')
      .select('*')
      .eq('no_kp', noKp.replace(/[-\s]/g, ''))
      .eq('status', 'aktif')
      .single();
    if (error) return null;
    return data;
  }

  async getUserByICAny(noKp) {
    const { data, error } = await this.db
      .from('users')
      .select('*')
      .eq('no_kp', noKp.replace(/[-\s]/g, ''))
      .maybeSingle();
    if (error) return null;
    return data;
  }

  async ensureTeacherByIC(noKp) {
    const cleanIC = noKp.replace(/[-\s]/g, '');
    const existing = await this.getUserByICAny(cleanIC);
    if (existing?.status === 'aktif') return existing;

    if (existing) {
      const { data, error } = await this.db
        .from('users')
        .update({ status: 'aktif', role: 'guru' })
        .eq('id', existing.id)
        .select()
        .single();
      if (error || !data) {
        throw new Error(`Gagal memulihkan rekod guru: ${error?.message || 'rekod tidak ditemui'}`);
      }
      return data;
    }

    const { data, error } = await this.db
      .from('users')
      .insert({
        nama: `Guru ${cleanIC}`,
        no_kp: cleanIC,
        role: 'guru',
        status: 'aktif',
      })
      .select()
      .single();
    if (error || !data) {
      const racedUser = await this.getUserByICAny(cleanIC);
      if (racedUser?.status === 'aktif') return racedUser;
      throw new Error(`Gagal mencipta rekod guru: ${error?.message || 'rekod tidak dikembalikan'}`);
    }
    return data;
  }

  async getUserById(id) {
    const { data, error } = await this.db
      .from('users')
      .select('*')
      .eq('id', id)
      .single();
    if (error) return null;
    return data;
  }

  async getUserByIdForOfflinePunch(id) {
    const { data, error } = await this.db
      .from('users')
      .select('*')
      .eq('id', id)
      .single();

    return {
      data,
      error
    };
  }

  async getAllUsers() {
    const { data, error } = await this.db
      .from('users')
      .select('*')
      .order('nama');
    return error ? [] : data;
  }

  async createUser(user) {
    const { data, error } = await this.db
      .from('users')
      .insert(user)
      .select()
      .single();
    return { data, error };
  }

  async updateUser(id, updates) {
    const { data, error } = await this.db
      .from('users')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    return { data, error };
  }

  async deleteUser(id) {
    const { error } = await this.db.from('users').delete().eq('id', id);
    return !error;
  }

  // Devices
  async getDevicesByUser(userId) {
    const { data } = await this.db
      .from('devices')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    return data || [];
  }

  async registerDevice(userId, deviceId, deviceName, browser) {
    const { data, error } = await this.db
      .from('devices')
      .upsert({
        user_id: userId,
        device_id: deviceId,
        device_name: deviceName,
        browser,
        status: 'aktif',
        last_used_at: new Date().toISOString()
      }, { onConflict: 'user_id,device_id' })
      .select()
      .single();
    return { data, error };
  }

  async isDeviceRegistered(userId, deviceId) {
    const { data } = await this.db
      .from('devices')
      .select('id, status')
      .eq('user_id', userId)
      .eq('device_id', deviceId)
      .eq('status', 'aktif')
      .single();
    return !!data;
  }

  async checkDeviceForOfflinePunch(userId, deviceId) {
    const { data, error } = await this.db
      .from('devices')
      .select('id, status')
      .eq('user_id', userId)
      .eq('device_id', deviceId)
      .eq('status', 'aktif')
      .maybeSingle();

    return {
      registered: !!data,
      error
    };
  }

  async deactivateDevice(id) {
    return this.db.from('devices').update({ status: 'tidak_aktif' }).eq('id', id);
  }

  async resetDevicesForUser(userId) {
    return this.db
      .from('devices')
      .update({ status: 'tidak_aktif' })
      .eq('user_id', userId)
      .eq('status', 'aktif');
  }

  async getAllDevices() {
    const { data } = await this.db
      .from('devices')
      .select('*, users(nama, no_kp)')
      .order('created_at', { ascending: false });
    return data || [];
  }

  // Teacher Locations
  async upsertTeacherLocation(userId, latitude, longitude, accuracy, status) {
    const { data, error } = await this.db
      .from('teacher_locations')
      .upsert({
        user_id: userId,
        latitude,
        longitude,
        accuracy,
        status,
        last_updated_at: new Date().toISOString()
      }, { onConflict: 'user_id' })
      .select()
      .single();
    return { data, error };
  }

  async getTeacherLocation(userId) {
    const { data } = await this.db
      .from('teacher_locations')
      .select('*')
      .eq('user_id', userId)
      .single();
    return data;
  }

  async getAllTeacherLocations() {
    const { data } = await this.db
      .from('teacher_locations')
      .select('*, users(nama, no_kp, jawatan)')
      .order('last_updated_at', { ascending: false });
    return data || [];
  }

  async updateTeacherLocationStatus(userId, status) {
    const { data, error } = await this.db
      .from('teacher_locations')
      .update({ status, last_updated_at: new Date().toISOString() })
      .eq('user_id', userId)
      .select()
      .single();
    return { data, error };
  }

  // Biometric
  async saveBiometricCredential(userId, credentialId, publicKey, deviceId) {
    const { data, error } = await this.db
      .from('biometric_credentials')
      .upsert({
        user_id: userId,
        credential_id: credentialId,
        public_key: publicKey,
        device_id: deviceId
      }, { onConflict: 'credential_id' })
      .select()
      .single();
    return { data, error };
  }

  async deleteBiometricCredentials(userId) {
    await this.db.from('biometric_credentials').delete().eq('user_id', userId);
    localStorage.removeItem(`${SatriaWebAuthn.CRED_CACHE_PREFIX}${userId}`);
  }

  async getBiometricCredentials(userId) {
    const { data } = await this.db
      .from('biometric_credentials')
      .select('credential_id, public_key, device_id')
      .eq('user_id', userId);
    return data || [];
  }

  // Locations
  _currentSchoolId() {
    return window.SatriaAuth?.getUser?.()?.school_id || null;
  }

  async getActiveLocations() {
    const schoolId = this._currentSchoolId();
    if (this._cache.locations && this._cache.locationsSchoolId === schoolId && Date.now() - this._cache.locationsAt < this.CACHE_TTL) {
      return this._cache.locations;
    }
    let query = this.db
      .from('locations')
      .select('*')
      .eq('status', 'aktif');
    if (schoolId) query = query.eq('school_id', schoolId);
    const { data, error } = await query.order('nama_lokasi');
    // Jangan simpan hasil kosong akibat ralat rangkaian dalam cache memori.
    if (error || !data) return [];
    this._cache.locationsSchoolId = schoolId;
    this._cache.locations = data;
    this._cache.locationsAt = Date.now();
    return data;
  }

  async getActiveLocationsForOfflinePunch() {
    const schoolId = this._currentSchoolId();
    let query = this.db
      .from('locations')
      .select('*')
      .eq('status', 'aktif');
    if (schoolId) query = query.eq('school_id', schoolId);
    const { data, error } = await query.order('nama_lokasi');

    return {
      data: data || [],
      error
    };
  }

  async getSchoolLocation() {
    const schoolId = this._currentSchoolId();
    let query = this.db
      .from('locations')
      .select('*')
      .eq('jenis_lokasi', 'sekolah')
      .eq('status', 'aktif');
    if (schoolId) query = query.eq('school_id', schoolId);
    const { data } = await query.order('nama_lokasi').limit(1).maybeSingle();
    return data;
  }

  async getAllLocations() {
    const { data } = await this.db
      .from('locations')
      .select('*')
      .order('nama_lokasi');
    return data || [];
  }

  async createLocation(location) {
    const { data, error } = await this.db
      .from('locations')
      .insert(location)
      .select()
      .single();
    return { data, error };
  }

  async updateLocation(id, updates) {
    const { data, error } = await this.db
      .from('locations')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    return { data, error };
  }

  async deleteLocation(id) {
    const { error } = await this.db.from('locations').delete().eq('id', id);
    return !error;
  }

  // Attendance
  async requestOwnAttendance(path, { method = 'GET', body } = {}) {
    const session = window.SatriaAuth?.getSession?.();
    if (!session?.token) {
      return { data: null, error: new Error('Sesi SATRIA diperlukan.') };
    }

    const headers = { 'x-satria-session': session.token };
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    try {
      const response = await fetch(`/api/attendance${path}`, {
        method,
        cache: 'no-store',
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(result.error || `Permintaan rekod kehadiran gagal (HTTP ${response.status}).`);
        error.status = response.status;
        return { data: null, error };
      }
      return { data: result.data ?? null, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }

  async createAttendance(record) {
    const user = window.SatriaAuth?.getUser?.();
    if (!user?.id || record?.user_id !== user.id) {
      return { data: null, error: new Error('Sesi pengguna tidak sepadan dengan rekod punch.') };
    }
    return this.requestOwnAttendance('', { method: 'POST', body: record });
  }

  async getAttendanceByUser(userId, date) {
    const result = await this.getAttendanceForOfflineSync(userId, date);
    if (result.error) {
      console.error('getAttendanceByUser:', result.error.message);
      return [];
    }
    return result.data;
  }

  async getAttendanceForOfflineSync(userId, date) {
    const user = window.SatriaAuth?.getUser?.();
    if (!user?.id || user.id !== userId) {
      return { data: [], error: new Error('Sesi pengguna tidak sepadan dengan rekod kehadiran.') };
    }
    const result = await this.requestOwnAttendance(`?date=${encodeURIComponent(date)}`);
    return { data: result.data || [], error: result.error };
  }

  async getMyAttendanceFiltered(filters = {}) {
    const user = window.SatriaAuth?.getUser?.();
    if (!user?.id || (filters.user_id && filters.user_id !== user.id)) {
      throw new Error('Sesi pengguna tidak sepadan dengan rekod kehadiran.');
    }
    if (filters.tarikh && filters.bulan) {
      throw new Error('Pilih tarikh atau bulan rekod, bukan kedua-duanya.');
    }
    const query = filters.tarikh
      ? `?date=${encodeURIComponent(filters.tarikh)}`
      : filters.bulan
        ? `?month=${encodeURIComponent(filters.bulan)}`
        : null;
    if (!query) throw new Error('Tarikh atau bulan rekod diperlukan.');

    const result = await this.requestOwnAttendance(query);
    if (result.error) throw result.error;
    return result.data || [];
  }

  async getAttendanceByDate(date) {
    const { data } = await this.db
      .from('attendance')
      .select('*, users(nama, no_kp, jawatan)')
      .eq('tarikh', date)
      .order('masa');
    return data || [];
  }

  async getAttendanceFiltered(filters = {}) {
    let query = this.db
      .from('attendance')
      .select('*, users(nama, no_kp, jawatan, jabatan)');

    if (filters.tarikh) query = query.eq('tarikh', filters.tarikh);
    if (filters.bulan) {
      const start = `${filters.bulan}-01`;
      const end = SatriaUtils.getMonthEndDate(filters.bulan);
      query = query.gte('tarikh', start).lte('tarikh', end);
    }
    if (filters.status) query = query.eq('status', filters.status);
    if (filters.user_id) query = query.eq('user_id', filters.user_id);

    let result = await query.order('tarikh', { ascending: false }).order('masa', { ascending: false });
    let { data, error } = result;
    if (error) {
      let fallback = this.db.from('attendance').select('*');
      if (filters.tarikh) fallback = fallback.eq('tarikh', filters.tarikh);
      if (filters.bulan) {
        const start = `${filters.bulan}-01`;
        const end = SatriaUtils.getMonthEndDate(filters.bulan);
        fallback = fallback.gte('tarikh', start).lte('tarikh', end);
      }
      if (filters.status) fallback = fallback.eq('status', filters.status);
      if (filters.user_id) fallback = fallback.eq('user_id', filters.user_id);
      result = await fallback.order('tarikh', { ascending: false }).order('masa', { ascending: false });
      data = result.data;
      error = result.error;
    }
    if (error) console.error('getAttendanceFiltered:', error.message);
    return data || [];
  }

  async getTodayStats() {
    const today = SatriaUtils.getToday();
    const { data: attendance } = await this.db
      .from('attendance')
      .select('user_id, status, punch_type')
      .eq('tarikh', today)
      .eq('punch_type', 'masuk_sekolah');

    const { count: totalGuru } = await this.db
      .from('users')
      .select('*', { count: 'exact', head: true })
      .eq('role', 'guru')
      .eq('status', 'aktif');

    const hadir = attendance?.filter(a => a.status === 'hadir').length || 0;
    const lewat = attendance?.filter(a => a.status === 'lewat').length || 0;
    const luar = attendance?.filter(a => a.status === 'luar_radius').length || 0;
    const tidakHadir = (totalGuru || 0) - (attendance?.length || 0);

    return { totalGuru: totalGuru || 0, hadir, lewat, luar, tidakHadir };
  }

  // Emergency
  async createEmergencyRequest(request) {
    const { data, error } = await this.db
      .from('emergency_requests')
      .insert(request)
      .select()
      .single();
    return { data, error };
  }

  async getEmergencyRequests(status) {
    let query = this.db
      .from('emergency_requests')
      .select('*, users(nama, no_kp, jawatan)')
      .order('created_at', { ascending: false });
    if (status) query = query.eq('status', status);
    const { data } = await query;
    return data || [];
  }

  async updateEmergencyRequest(id, updates) {
    const { data, error } = await this.db
      .from('emergency_requests')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    return { data, error };
  }

  // Leave / Cuti & Tugas Rasmi
  async createLeaveRecord(record) {
    const session = SatriaAuth.getSession();
    if (!session?.token) {
      return { data: null, error: { message: 'Sesi anda telah tamat. Sila log masuk semula.' } };
    }
    const response = await fetch('/api/leave-record', {
      method: 'POST',
      headers: {
        'x-satria-session': session.token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(record),
      cache: 'no-store',
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const msg = body?.error || body?.message || `HTTP ${response.status}`;
      return { data: null, error: { message: msg } };
    }
    return { data: body?.data ?? null, error: null };
  }

  async getLeaveRecordsByUser(userId, limit) {
    let query = this.db
      .from('leave_records')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (limit != null) query = query.limit(limit);
    const { data } = await query;
    return data || [];
  }

  async hasOverlappingLeave(userId, tarikhMula, tarikhTamat, excludeId = null) {
    const { data } = await this.db
      .from('leave_records')
      .select('id, tarikh_mula, tarikh_tamat, status')
      .eq('user_id', userId);
    return (data || []).some((r) => {
      if (excludeId && r.id === excludeId) return false;
      return !(r.tarikh_tamat < tarikhMula || r.tarikh_mula > tarikhTamat);
    });
  }

  // Audit
  logAudit(userId, aktiviti, metadata = {}) {
    void this._writeAudit(userId, aktiviti, metadata);
  }

  async _writeAudit(userId, aktiviti, metadata = {}) {
    const ip = await SatriaUtils.getIPAddress(1500);
    await this.db.from('audit_logs').insert({
      user_id: userId,
      aktiviti,
      ip_address: ip,
      browser: SatriaUtils.getBrowserInfo(),
      device: SatriaUtils.getDeviceName(),
      metadata
    });
  }

  async getAuditLogs(limit = 100) {
    const { data } = await this.db
      .from('audit_logs')
      .select('*, users(nama)')
      .order('created_at', { ascending: false })
      .limit(limit);
    return data || [];
  }

  // Notifications
  createNotification(userId, title, message, type) {
    void this.db.from('notifications').insert({ user_id: userId, title, message, type });
  }

  async getNotifications(userId) {
    const { data } = await this.db
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);
    return data || [];
  }

  async getAnnouncements(userId) {
    const user = await this.getUserById(userId);
    if (!user) return [];
    const today = new Date().toISOString().slice(0, 10);
    const { data } = await this.db
      .from('announcements')
      .select('*')
      .eq('status', 'aktif')
      .or(`sasaran.eq.semua,sasaran.eq.${user.kategori},and(sasaran.eq.individu,target_user_id.eq.${userId})`)
      .or(`expires_at.is.null,expires_at.gte.${today}`)
      .order('created_at', { ascending: false });
    return data || [];
  }

  async markNotificationRead(id) {
    await this.db.from('notifications').update({ read: true }).eq('id', id);
  }

  async getCalendarForSchool(schoolId, from, to) {
    return this.db.rpc('get_calendar_for_school', { p_school_id: schoolId, p_from: from, p_to: to });
  }

  // Settings
  async getSettings(schoolId = window.SatriaAuth?.getUser?.()?.school_id || null) {
    const scope = schoolId || 'global';
    if (this._cache.settings && this._cache.settingsScope === scope && Date.now() - this._cache.settingsAt < this.CACHE_TTL) {
      return this._cache.settings;
    }
    let query = this.db.from('settings').select('*');
    if (schoolId) query = query.eq('school_id', schoolId);
    const { data } = await query.limit(1).single();
    this._cache.settings = data;
    this._cache.settingsAt = Date.now();
    this._cache.settingsScope = scope;
    return data;
  }

  async getSettingsForOfflinePunch(schoolId = window.SatriaAuth?.getUser?.()?.school_id || null) {
    let query = this.db.from('settings').select('*');
    if (schoolId) query = query.eq('school_id', schoolId);
    const { data, error } = await query.limit(1).single();

    return {
      data,
      error
    };
  }

  async updateSettings(updates) {
    const settings = await this.getSettings();
    if (!settings) return null;
    const { data, error } = await this.db
      .from('settings')
      .update(updates)
      .eq('id', settings.id)
      .select()
      .single();
    if (!error && data) {
      const scope = window.SatriaAuth?.getUser?.()?.school_id || 'global';
      this._cache.settings = data;
      this._cache.settingsAt = Date.now();
      this._cache.settingsScope = scope;
    }
    return { data, error };
  }

  // Storage
  async uploadSelfie(userId, blob) {
    const fileName = `${userId}/${Date.now()}.jpg`;
    const { data, error } = await this.db.storage
      .from(SATRIA_CONFIG.storage.selfiesBucket)
      .upload(fileName, blob, { contentType: 'image/jpeg', upsert: false });
    if (error) return null;
    const { data: urlData } = this.db.storage
      .from(SATRIA_CONFIG.storage.selfiesBucket)
      .getPublicUrl(fileName);
    return urlData?.publicUrl || fileName;
  }

  // Sessions
  async createSession(userId, deviceId) {
    const response = await fetch('/api/session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ userId, deviceId }),
      cache: 'no-store',
    });

    const body = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(`Gagal mencipta sesi: ${body?.error || body?.message || `HTTP ${response.status}`}`);
    }

    if (!body?.token) {
      throw new Error('Gagal mencipta sesi: server tidak mengembalikan token sesi yang sah.');
    }

    return body.token;
  }

  async validateSession(token) {
    const { data } = await this.db
      .from('sessions')
      .select('*, users(*)')
      .eq('token', token)
      .gt('expires_at', new Date().toISOString())
      .single();
    return data;
  }
}

window.satriaDB = new SatriaDB();
