/**
 * SATRIA Punch Attendance Module
 */
function isPunchNetworkError(error) {
  if (!error) return !navigator.onLine;

  const message = String(
    error.message || error.details || error.hint || error
  ).toLowerCase();

  return [
    'failed to fetch',
    'networkerror',
    'network error',
    'err_network',
    'load failed',
    'fetch failed'
  ].some((text) => message.includes(text));
}

function getOnlinePunchContextError(error) {
  if (error?.message === 'OFFLINE_CONTEXT_TIMEOUT') {
    return new Error('Semakan server mengambil masa terlalu lama. Punch belum dihantar; sila cuba semula.');
  }
  if (error?.message?.startsWith('OFFLINE_') || isPunchNetworkError(error)) {
    return new Error('Semakan online gagal. Punch belum dihantar; sila cuba semula.');
  }
  return error;
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const separator = result.indexOf(',');
      if (separator < 0) {
        reject(new Error('Selfie tidak dapat dibaca.'));
        return;
      }
      resolve(result.slice(separator + 1));
    };
    reader.onerror = () => reject(new Error('Selfie tidak dapat dibaca.'));
    reader.readAsDataURL(blob);
  });
}

const PUNCH_CONTEXT_TIMEOUT_MS = 3000;

function withTimeout(promise, ms, code) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(code)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

const SatriaPunch = {
  async primeOfflineContext() {
    if (!navigator.onLine || !window.SatriaOfflinePunch) return false;

    const user = SatriaAuth.getUser();
    if (!user) return false;

    const deviceId = SatriaUtils.generateDeviceId();

    // Status hari ini dan lokasi sekolah disimpan berasingan daripada semakan peranti,
    // supaya tetap ada offline walaupun konteks penuh gagal dibentuk.
    this.getTodayStatus(user.id).catch(() => {});
    window.SatriaHoliday?.load(user.school_id).catch(() => {});
    window.SatriaLeave?.syncCache(user.id).catch(() => {});
    satriaDB.getActiveLocationsForOfflinePunch().then(({ data }) => {
      if (data?.length) {
        SatriaOfflinePunch.setCache(`locations:${user.id}`, data).catch(() => {});
        try { localStorage.setItem(`satria:locations:${user.id}`, JSON.stringify(data)); } catch { /* storan penuh */ }
      }
    }).catch(() => {});

    try {
      const [settingsCheck, deviceCheck, credentials, userCheck, locationCheck] =
        await Promise.all([
          satriaDB.getSettingsForOfflinePunch(),
          satriaDB.checkDeviceForOfflinePunch(user.id, deviceId),
          SatriaWebAuthn.prefetchCredentials(user.id),
          satriaDB.getUserByIdForOfflinePunch(user.id),
          satriaDB.getActiveLocationsForOfflinePunch()
        ]);

      if (
        settingsCheck.error ||
        deviceCheck.error ||
        userCheck.error ||
        locationCheck.error ||
        !deviceCheck.registered ||
        !settingsCheck.data ||
        !userCheck.data ||
        !locationCheck.data?.length
      ) return false;

      await SatriaOfflinePunch.cachePunchContext(user.id, {
        settings: settingsCheck.data,
        deviceOk: true,
        deviceId,
        userDetails: userCheck.data,
        locations: locationCheck.data
      });

      return true;
    } catch (err) {
      console.warn('Offline punch cache prime failed:', err);
      return false;
    }
  },

  async execute(punchType) {
    try {
      return await this._execute(punchType);
    } catch (err) {
      SatriaUtils.hideLoading();
      throw err;
    }
  },

  async _execute(punchType) {
    const user = SatriaAuth.getUser();
    if (!user) throw new Error('Sila log masuk terlebih dahulu.');

    const leaveBlocker = this.getLeaveBlocker(user);
    if (leaveBlocker) throw new Error(`${leaveBlocker.text}. Punch tidak dibenarkan.`);

    const deviceId = SatriaUtils.generateDeviceId();
    SatriaUtils.showLoading('Menyemak peranti...');

      let settings;
      let deviceOk;
      let credentials = [];
      let credentialPrefetch = null;
      let userDetails;
      let offlineMode = false;
      let cachedLocations = null;
      let masukRecordForDuration = null;

      try {
        // Tanpa internet, terus guna data tersimpan supaya pengesahan Face ID
        // masih dalam tempoh sentuhan pengguna (iOS membatalkannya jika terlalu lama).
        if (navigator.onLine === false) throw new Error('OFFLINE_NO_NETWORK');

        credentialPrefetch = SatriaWebAuthn.prefetchCredentials(user.id).catch((error) => {
          console.warn('Kelayakan biometrik gagal dimuatkan:', error);
          return SatriaWebAuthn.getCachedCredentials(user.id) || [];
        });
        const onlineContext = await withTimeout(Promise.all([
          satriaDB.getSettingsForOfflinePunch(),
          satriaDB.checkDeviceForOfflinePunch(user.id, deviceId),
          satriaDB.getUserByIdForOfflinePunch(user.id),
          satriaDB.getActiveLocationsForOfflinePunch()
        ]), PUNCH_CONTEXT_TIMEOUT_MS, 'OFFLINE_CONTEXT_TIMEOUT');

        const settingsCheck = onlineContext[0];
        const deviceCheck = onlineContext[1];
        const userCheck = onlineContext[2];
        const locationCheck = onlineContext[3];

        if (settingsCheck.error) {
          throw new Error('OFFLINE_SETTINGS_CHECK_FAILED');
        }

        if (deviceCheck.error) {
          throw new Error('OFFLINE_DEVICE_CHECK_FAILED');
        }

        if (userCheck.error) {
          throw new Error('OFFLINE_USER_CHECK_FAILED');
        }

        if (locationCheck.error) {
          throw new Error('OFFLINE_LOCATION_CHECK_FAILED');
        }

        settings = settingsCheck.data;
        userDetails = userCheck.data;
        cachedLocations = locationCheck.data;
        credentials = SatriaWebAuthn.getCachedCredentials(user.id) || [];

        if (!settings || !userDetails || !cachedLocations.length) {
          throw new Error('OFFLINE_CONTEXT_INCOMPLETE');
        }

        deviceOk = deviceCheck.registered;

        if (!deviceOk) {
          const err = new Error('Peranti tidak berdaftar. Sila log masuk semula.');
          err.code = 'DEVICE_NOT_REGISTERED';
          throw err;
        }

        try {
          await SatriaOfflinePunch.cachePunchContext(user.id, {
            settings,
            deviceOk: true,
            deviceId,
            userDetails,
            locations: cachedLocations
          });
        } catch (cacheError) {
          console.warn('Konteks offline gagal disimpan; punch online diteruskan:', cacheError);
        }
      } catch (err) {
        if (err?.code === 'DEVICE_NOT_REGISTERED') {
          throw err;
        }

        if (navigator.onLine !== false) {
          throw getOnlinePunchContextError(err);
        }

        const cached = await SatriaOfflinePunch.getPunchContext(user.id);

        if (!cached || cached.deviceOk !== true || cached.deviceId !== deviceId) {
          throw new Error(
            'Internet tiada dan peranti ini belum mempunyai data offline yang sah. Sambung internet dahulu.'
          );
        }

        settings = cached.settings;
        deviceOk = true;
        userDetails = cached.userDetails;
        cachedLocations = cached.locations;
        credentials = SatriaWebAuthn.getCachedCredentials(user.id) || [];
        offlineMode = true;
        SatriaUtils.updateLoading('Mod offline — menggunakan data tersimpan...');
      }

      if (!deviceOk) {
        throw new Error('Peranti tidak berdaftar. Sila log masuk semula.');
      }

      const blocker = this.getBlocker(userDetails);
      if (blocker && (blocker.kind === 'leave' || punchType === 'masuk_sekolah')) {
        SatriaUtils.hideLoading();
        throw new Error(`${blocker.text}. Punch tidak dibenarkan.`);
      }
      if (punchType === 'keluar_sekolah' && userDetails.flexible_workday) {
        const todayState = await this.getTodayStatus(user.id);
        masukRecordForDuration = todayState.records.find((record) => record.punch_type === 'masuk_sekolah') || null;
      }

    // Check biometric requirement (global setting + user exemption)
    const requireBiometric = settings?.biometric_required && !userDetails?.biometric_exemption;

    // Peranti yang tidak menyokong biometrik/WebAuthn platform authenticator langsung
    // dibenarkan punch tanpa pengesahan tambahan (fallback). Peranti yang menyokong
    // (termasuk skrin kunci PIN/pattern/password) tetap guna kaedah WebAuthn sedia ada.
    const platformAuthAvailable = requireBiometric
      ? await SatriaWebAuthn.isPlatformAuthenticatorAvailable()
      : false;

    if (requireBiometric && platformAuthAvailable) {
      SatriaUtils.updateLoading('Sahkan skrin kunci / Face ID / Fingerprint...');
      try {
        if (credentialPrefetch) {
          try {
            credentials = await withTimeout(
              credentialPrefetch,
              PUNCH_CONTEXT_TIMEOUT_MS,
              'BIOMETRIC_CREDENTIALS_TIMEOUT'
            );
          } catch {
            credentials = SatriaWebAuthn.getCachedCredentials(user.id) || [];
            if (!credentials.length) {
              throw new Error('Pengesahan biometrik/PIN belum dapat disemak. Sila cuba semula.');
            }
          }
        }
        await SatriaWebAuthn.authenticate(user, credentials);
      } catch (err) {
        SatriaUtils.hideLoading();
        if (err?.name === 'NotAllowedError') {
          err = new Error('Pengesahan Face ID/PIN dibatalkan atau tamat masa. Sila tekan butang dan sahkan semula.');
        }
        if (!offlineMode) {
          satriaDB.createNotification(user.id, 'Gagal Biometrik', err.message, 'biometric_fail');
        }
        throw err;
      }
    } else if (requireBiometric && !platformAuthAvailable) {
      satriaDB.createNotification(user.id, 'Fallback Peranti',
        'Peranti ini tidak menyokong biometrik/WebAuthn. Punch diteruskan tanpa pengesahan peranti tambahan.', 'biometric_fallback');
    }

    // 3. GPS check
    SatriaUtils.updateLoading('Mengesan lokasi GPS...');
    let position;
    try {
      position = await SatriaGeofencing.getCurrentPosition();
    } catch (gpsErr) {
      SatriaUtils.hideLoading();
      const useEmergency = await SatriaUtils.showModal(
        'GPS Gagal',
        `<p>${gpsErr.message}</p><p>Adakah anda ingin menghantar permohonan kecemasan?</p>`,
        [{ label: 'Batal', class: 'btn-secondary' }, { label: 'Permohonan Kecemasan', class: 'btn-danger' }]
      );
      if (useEmergency === 1) {
        return this.submitEmergency(punchType, gpsErr.message);
      }
      throw gpsErr;
    }

    // 4. Geofencing
    const locations = cachedLocations;
    const relevantLocations = SatriaGeofencing.getLocationForPunchType(punchType, locations);

    let matchedLocation = null;
    let distance = 0;
    let status = 'hadir';

    for (const loc of relevantLocations) {
      const check = SatriaGeofencing.isWithinRadius(position, loc);
      if (check.within) {
        matchedLocation = loc;
        distance = check.distance;
        break;
      }
      if (!matchedLocation || check.distance < distance) {
        matchedLocation = loc;
        distance = check.distance;
      }
    }

    if (!matchedLocation || distance > matchedLocation.radius_meter) {
      SatriaUtils.hideLoading();
      await satriaDB.createNotification(user.id, 'Luar Radius',
        `Anda berada ${SatriaGeofencing.formatDistance(distance)} dari ${matchedLocation?.nama_lokasi || 'lokasi'}.`, 'outside_radius');

      const useEmergency = await SatriaUtils.showModal(
        'Luar Radius',
        `<p>Anda berada <strong>${SatriaGeofencing.formatDistance(distance)}</strong> dari lokasi sasaran (radius: ${matchedLocation?.radius_meter || 0}m).</p>
         <p>Punch ditolak. Hantar permohonan kecemasan?</p>`,
        [{ label: 'Batal', class: 'btn-secondary' }, { label: 'Permohonan Kecemasan', class: 'btn-danger' }]
      );
      if (useEmergency === 1) {
        return this.submitEmergency(punchType, `Luar radius: ${SatriaGeofencing.formatDistance(distance)}`);
      }
      throw new Error('Punch ditolak. Anda berada di luar radius lokasi.');
    }

    // 5. Check late
    const now = new Date();
    const schoolStart = new Date();

    // Set masa lewat berdasarkan kategori user dan settings
    if (userDetails?.kategori === 'akp') {
      const akpStartTime = settings?.akp_start_time || '08:00:00';
      const [hours, minutes, seconds] = akpStartTime.split(':').map(Number);
      schoolStart.setHours(hours, minutes, seconds || 0, 0);
    } else {
      const guruStartTime = settings?.guru_start_time || '07:00:00';
      const [hours, minutes, seconds] = guruStartTime.split(':').map(Number);
      schoolStart.setHours(hours, minutes, seconds || 0, 0);
    }

    if (userDetails?.flexible_workday) {
      status = this.getFlexiblePunchStatus(punchType, now, userDetails) || status;
      if (punchType === 'keluar_sekolah'
        && this.isEarlyExit(settings, userDetails.kategori, now, userDetails, masukRecordForDuration)) {
        status = 'awal';
      }
    } else {
      if (punchType === 'masuk_sekolah' && now > schoolStart) {
        status = 'lewat';
      }
      if (punchType === 'keluar_sekolah' && this.isEarlyExit(settings, userDetails?.kategori, now)) {
        status = 'awal';
      }
    }

    // 7. Save record
    const record = {
      user_id: user.id,
      tarikh: SatriaUtils.getToday(),
      masa: now.toTimeString().split(' ')[0],
      latitude: position.latitude,
      longitude: position.longitude,
      accuracy: position.accuracy,
      distance,
      lokasi: matchedLocation.nama_lokasi,
      location_id: matchedLocation.id,
      punch_type: punchType,
      status,
      selfie_url: null,
      device_id: deviceId
    };
    SatriaUtils.gpsDebugLog('punch_record', user, {
      punchType,
      latitude: position.latitude,
      longitude: position.longitude,
      accuracy: position.accuracy,
      positionTimestamp: position.timestamp,
      distance,
      matchedLocation: matchedLocation.nama_lokasi,
      radius: matchedLocation.radius_meter,
      status
    });

    if (offlineMode) {
      await SatriaOfflinePunch.savePending({
        record
      });

      SatriaUtils.hideLoading();
      SatriaUtils.haptic(50);
      SatriaUtils.showToast(
        `${SatriaUtils.punchTypeLabel(punchType)} disimpan offline. Akan diselaraskan apabila internet kembali.`,
        'success'
      );

      return { offline: true, pending: true };
    }

    let data;
    let error;

    try {
      ({ data, error } = await satriaDB.createAttendance(record));
    } catch (err) {
      if (!isPunchNetworkError(err)) throw err;
      error = err;
    }

    if (error && isPunchNetworkError(error)) {
      if (navigator.onLine !== false) {
        throw new Error('Sambungan ke server gagal semasa menyimpan. Status punch tidak dapat dipastikan; semak rekod sebelum mencuba semula.');
      }

      await SatriaOfflinePunch.savePending({ record });

      SatriaUtils.hideLoading();
      SatriaUtils.haptic(50);
      SatriaUtils.showToast(
        `${SatriaUtils.punchTypeLabel(punchType)} disimpan offline. Akan diselaraskan apabila internet kembali.`,
        'success'
      );

      return { offline: true, pending: true };
    }

    SatriaUtils.hideLoading();

    if (error) throw new Error('Gagal menyimpan rekod kehadiran.');

    if (data) {
      const cachedToday = await this.getCachedTodayRecords(user.id, record.tarikh);
      await this.cacheTodayRecords(user.id, record.tarikh, [
        ...cachedToday.filter((r) => r.punch_type !== data.punch_type),
        data,
      ]);
    }

    satriaDB.logAudit(user.id, `Punch ${SatriaUtils.punchTypeLabel(punchType)}`, { status, distance });
    satriaDB.createNotification(user.id, 'Punch Berjaya',
      `${SatriaUtils.punchTypeLabel(punchType)} berjaya direkod.`, 'punch_success');

    SatriaUtils.haptic(50);
    SatriaUtils.showToast(`${SatriaUtils.punchTypeLabel(punchType)} berjaya!`, 'success');
    return data;
  },

  async submitEmergency(punchType, sebab) {
    const user = SatriaAuth.getUser();
    let selfieBase64;
    let position = SatriaGeofencing.currentPosition;

    try {
      const blob = await SatriaCamera.takeSelfieModal();
      if (!blob) throw new Error('Selfie diperlukan.');
      SatriaUtils.showLoading('Memuat naik...');
      selfieBase64 = await blobToBase64(blob);
    } catch {
      SatriaUtils.hideLoading();
      SatriaUtils.showToast('Selfie diperlukan untuk permohonan kecemasan.', 'warning');
      return null;
    }

    const { data, error } = await satriaDB.createEmergencyRequest({
      sebab,
      selfie_base64: selfieBase64,
      latitude: position?.latitude,
      longitude: position?.longitude,
      accuracy: position?.accuracy,
      punch_type: punchType,
    });

    SatriaUtils.hideLoading();
    if (error) {
      SatriaUtils.showToast(error.message || 'Gagal menghantar permohonan kecemasan.', 'warning');
      return null;
    }

    satriaDB.logAudit(user.id, 'Permohonan Kecemasan', { punchType, sebab });
    satriaDB.createNotification(user.id, 'Permohonan Kecemasan',
      'Permohonan kecemasan anda sedang menunggu pengesahan admin.', 'emergency');

    SatriaUtils.showToast('Permohonan kecemasan berjaya dihantar.', 'info');
    return data;
  },

  todayCacheKey(userId, date) {
    return `attendance-today:${userId}:${date}`;
  },

  async cacheTodayRecords(userId, date, records) {
    try {
      localStorage.setItem(`satria:${this.todayCacheKey(userId, date)}`, JSON.stringify(records));
    } catch { /* storan penuh */ }
    try {
      await SatriaOfflinePunch.setCache(this.todayCacheKey(userId, date), records);
    } catch (err) {
      console.warn('Gagal menyimpan rekod hari ini untuk offline:', err);
    }
  },

  async getCachedTodayRecords(userId, date) {
    try {
      const cached = await SatriaOfflinePunch.getCache(this.todayCacheKey(userId, date));
      if (Array.isArray(cached?.value)) return cached.value;
    } catch (err) {
      console.warn('Gagal membaca rekod hari ini yang tersimpan:', err);
    }
    try {
      const stored = JSON.parse(localStorage.getItem(`satria:${this.todayCacheKey(userId, date)}`) || 'null');
      if (Array.isArray(stored)) return stored;
    } catch { /* abaikan */ }
    return [];
  },

  async getTodayStatus(userId, { cacheOnly = false } = {}) {
    const today = SatriaUtils.getToday();
    let userDetails = SatriaAuth.getUser();
    let onlineRecords = null;
    if (!cacheOnly && navigator.onLine !== false) {
      try {
        const result = await withTimeout(
          satriaDB.getAttendanceForOfflineSync(userId, today),
          5000,
          'ATTENDANCE_TIMEOUT'
        );
        if (!result.error) {
          onlineRecords = result.data || [];
          await this.cacheTodayRecords(userId, today, onlineRecords);
        }
      } catch (err) {
        console.warn('Gagal memuat rekod server; guna rekod tersimpan:', err);
      }
      if (typeof satriaDB.getUserByIdForOfflinePunch === 'function') {
        try {
          const result = await withTimeout(
            satriaDB.getUserByIdForOfflinePunch(userId),
            5000,
            'USER_PROFILE_TIMEOUT'
          );
          if (!result.error && result.data) userDetails = result.data;
          else if (result.error) console.warn('Gagal memuat profil pengguna untuk status kehadiran:', result.error);
        } catch (err) {
          console.warn('Gagal memuat profil pengguna; guna profil tersimpan:', err);
        }
      }
    }
    if (onlineRecords === null) {
      onlineRecords = await this.getCachedTodayRecords(userId, today);
    }

    // Offline storage tidak boleh menghalang fungsi Punch online.
    // Jika IndexedDB gagal, gunakan rekod server seperti tingkah laku asal.
    let pendingItems = [];
    try {
      pendingItems = await SatriaOfflinePunch.getPending(userId);
    } catch (err) {
      console.warn('Gagal membaca rekod punch offline; guna rekod server sahaja:', err);
    }

    const pendingRecords = pendingItems
      .map((item) => item.record)
      .filter((record) => record?.tarikh === today);

    const records = [...onlineRecords];

    for (const record of pendingRecords) {
      const duplicate = records.some(
        (existing) => existing.punch_type === record.punch_type
      );

      if (!duplicate) {
        records.push({
          ...record,
          offline_pending: true
        });
      }
    }

    const hasMasuk = records.some((r) => r.punch_type === 'masuk_sekolah');
    const hasKeluar = records.some((r) => r.punch_type === 'keluar_sekolah');
    const masukRecord = records.find((r) => r.punch_type === 'masuk_sekolah');
    const keluarRecord = records.find((r) => r.punch_type === 'keluar_sekolah');
    const masukTime = masukRecord?.masa ? SatriaUtils.formatMasa(masukRecord.masa) : null;
    const keluarTime = keluarRecord?.masa ? SatriaUtils.formatMasa(keluarRecord.masa) : null;

    let status = 'belum';
    let label = 'Belum Punch';
    let heroLabel = 'Belum Punch Masuk';

    if (!hasMasuk) {
      status = 'belum';
      label = 'Belum Punch';
      heroLabel = 'Belum Punch Masuk';
    } else if (masukRecord?.status === 'lewat') {
      status = 'lewat';
      label = 'Lewat';
      heroLabel = masukTime ? `Lewat · Masuk ${masukTime}` : 'Lewat';
    } else if (masukRecord?.status === 'luar_radius') {
      status = 'luar';
      label = 'Luar Radius';
      heroLabel = masukTime ? `Luar Radius · ${masukTime}` : 'Luar Radius';
    } else if (userDetails?.flexible_workday && masukRecord?.status === 'awal') {
      status = 'awal';
      label = 'Masuk Awal';
      heroLabel = masukTime ? `Masuk Awal · ${masukTime}` : 'Masuk Awal';
    } else if (hasMasuk && !hasKeluar) {
      status = 'hadir';
      label = 'Hadir';
      heroLabel = masukTime ? `Hadir · Masuk ${masukTime}` : 'Hadir';
    } else {
      if (keluarRecord?.status === 'awal') {
        status = 'awal';
        label = 'Keluar Awal';
        heroLabel = keluarTime ? `Keluar Awal · ${keluarTime}` : 'Keluar Awal';
      } else if (userDetails?.flexible_workday && keluarRecord?.status === 'lewat') {
        status = 'lewat';
        label = 'Keluar Lewat';
        heroLabel = keluarTime ? `Keluar Lewat · ${keluarTime}` : 'Keluar Lewat';
      } else {
        status = 'hadir';
        label = 'Hadir - Selesai';
        heroLabel = keluarTime ? `Selesai · Keluar ${keluarTime}` : 'Kehadiran Selesai';
      }
    }

    const holiday = this.getBlocker(userDetails || SatriaAuth.getUser());
    const expectedExitTime = userDetails?.flexible_workday
      ? this.resolveFlexibleExitTime(masukRecord, userDetails.required_work_hours, userDetails)
      : null;
    if (!hasMasuk && holiday) {
      status = 'cuti';
      label = holiday.kind === 'leave' ? holiday.name : 'Hari Cuti';
      heroLabel = label;
    }

    return {
      status,
      label,
      heroLabel,
      records,
      hasMasuk,
      hasKeluar,
      masukTime,
      keluarTime,
      holiday,
      userDetails,
      expectedExitTime,
    };
  },

  timeToMinutes(value) {
    const [h, m] = String(value).split(':').map(Number);
    return (h * 60) + (m || 0);
  },

  /** Masa keluar (HH:MM) mengikut kategori; hari Jumaat guna masa khas jika ditetapkan */
  resolveExitTime(settings, kategori, date = new Date()) {
    if (!settings) return null;
    const prefix = kategori === 'akp' ? 'akp' : 'guru';
    const isFriday = date.getDay() === 5;
    const value = (isFriday && settings[`${prefix}_masa_keluar_jumaat`])
      || settings[`${prefix}_masa_keluar`]
      || (prefix === 'akp' ? '17:00:00' : '13:45:00');
    return String(value).slice(0, 5);
  },

  getLeaveBlocker(user) {
    if (!user) return null;
    const leave = window.SatriaLeave?.getActiveFromCache(
      user.id, undefined, { excludeTypes: ['lain_lain_urusan'] }
    );
    if (leave) {
      const name = SatriaUtils.leaveTypeLabel(leave.jenis);
      return { holiday: true, kind: 'leave', name, text: `Status hari ini: ${name}` };
    }
    return null;
  },

  isSchoolTermBreak(day) {
    return ['sekolah', 'kebangsaan'].includes(day?.kind)
      && /^Cuti\s+(?:Sekolah|Penggal(?:\s+\d+)?|Pertengahan\s+Tahun(?:\s+\d+)?|Akhir\s+Tahun)\b/i.test(day.name || '');
  },

  getFlexibleWorkWindows(userDetails) {
    const day = window.SatriaHoliday?.getTodayFromCache(userDetails.school_id);
    const schoolTermBreak = this.isSchoolTermBreak(day);
    return {
      masukMula: schoolTermBreak ? 7 * 60 + 30 : 6 * 60 + 30,
      masukTamat: 9 * 60,
      keluarMula: schoolTermBreak ? 16 * 60 + 30 : 15 * 60 + 30,
      keluarTamat: 18 * 60,
    };
  },

  getFlexiblePunchStatus(punchType, now, userDetails) {
    const windows = this.getFlexibleWorkWindows(userDetails);
    const minutes = now.getHours() * 60 + now.getMinutes();
    const start = punchType === 'masuk_sekolah' ? windows.masukMula : windows.keluarMula;
    const end = punchType === 'masuk_sekolah' ? windows.masukTamat : windows.keluarTamat;
    if (minutes < start) return 'awal';
    if (minutes > end) return 'lewat';
    return null;
  },

  /** Sebab punch disekat: status aktif dan cuti kalendar selain cuti penggal untuk pengguna fleksibel. */
  getBlocker(user) {
    if (!user) return null;
    const leave = this.getLeaveBlocker(user);
    if (leave) return leave;
    const day = window.SatriaHoliday?.getTodayFromCache(user.school_id);
    if (user.flexible_workday && this.isSchoolTermBreak(day)) {
      return null;
    }
    if (day?.holiday) return { ...day, kind: 'holiday', text: `Hari ini cuti: ${day.name}` };
    return null;
  },

  /** Punch keluar sebelum masa keluar yang ditetapkan */
  isEarlyExit(settings, kategori, now = new Date(), userDetails = null, masukRecord = null) {
    if (userDetails?.flexible_workday) {
      if (this.getFlexiblePunchStatus('keluar_sekolah', now, userDetails) === 'awal') return true;
      const requiredHours = Number(userDetails.required_work_hours);
      if (![8, 9].includes(requiredHours) || !masukRecord?.tarikh || !masukRecord?.masa) return false;
      const start = new Date(`${masukRecord.tarikh}T${masukRecord.masa}`);
      if (!Number.isFinite(start.getTime())) return false;
      return now.getTime() - start.getTime() < requiredHours * 60 * 60 * 1000;
    }
    const exitTime = this.resolveExitTime(settings, kategori, now);
    if (!exitTime) return false;
    return (now.getHours() * 60 + now.getMinutes()) < this.timeToMinutes(exitTime);
  },

  resolveFlexibleExitTime(masukRecord, requiredHours, userDetails = null) {
    if (![8, 9].includes(Number(requiredHours)) || !masukRecord?.tarikh || !masukRecord?.masa) return null;
    const start = new Date(`${masukRecord.tarikh}T${masukRecord.masa}`);
    if (!Number.isFinite(start.getTime())) return null;
    const target = new Date(start.getTime() + Number(requiredHours) * 60 * 60 * 1000);
    if (userDetails) {
      const windows = this.getFlexibleWorkWindows(userDetails);
      const earliestExit = new Date(start);
      earliestExit.setHours(Math.floor(windows.keluarMula / 60), windows.keluarMula % 60, 0, 0);
      if (target < earliestExit) target.setTime(earliestExit.getTime());
    }
    return target.toTimeString().slice(0, 5);
  },

  async getExitTimeForUser(userDetails = SatriaAuth.getUser(), masukRecord = null) {
    const user = window.SatriaAuth?.getUser?.();
    if (!user) return null;
    if (userDetails?.flexible_workday) {
      const state = masukRecord ? null : await this.getTodayStatus(user.id);
      const punchIn = masukRecord || state?.records.find((record) => record.punch_type === 'masuk_sekolah');
      return this.resolveFlexibleExitTime(punchIn, userDetails.required_work_hours, userDetails);
    }
    const settings = await satriaDB.getSettings().catch(() => null);
    return this.resolveExitTime(settings, user.kategori);
  },

  applyPunchButtons(state) {
    const masukBtn = document.querySelector('[data-punch="masuk_sekolah"]');
    const keluarBtn = document.querySelector('[data-punch="keluar_sekolah"]');
    const hint = document.getElementById('punch-hint');
    if (!masukBtn || !keluarBtn) return;

    const leaveBlocked = state.holiday?.kind === 'leave';
    const holiday = !state.hasMasuk && state.holiday?.holiday;
    masukBtn.disabled = state.hasMasuk || !!holiday || leaveBlocked;
    masukBtn.classList.toggle('punch-holiday', !!holiday);
    keluarBtn.disabled = !state.hasMasuk || state.hasKeluar || leaveBlocked;
    masukBtn.classList.toggle('punch-done', state.hasMasuk);
    keluarBtn.classList.toggle('punch-done', state.hasKeluar);

    if (hint) {
      if (state.hasMasuk && state.hasKeluar) {
        hint.textContent = 'Kehadiran hari ini selesai';
      } else if (leaveBlocked) {
        hint.textContent = `${state.holiday.text}. Punch tidak dibenarkan`;
      } else if (state.hasMasuk) {
        hint.textContent = 'Sila punch keluar sebelum tamat waktu bekerja';
        this.getExitTimeForUser(state.userDetails, state.records?.find((record) => record.punch_type === 'masuk_sekolah')).then((exit) => {
          if (!exit || state.hasKeluar) return;
          const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
          hint.textContent = nowMin >= this.timeToMinutes(exit)
            ? 'Anda belum punch keluar — sila punch keluar sebelum pulang'
            : `Waktu keluar hari ini: ${exit}. Sila punch keluar sebelum pulang`;
        });
      } else if (holiday) {
        hint.textContent = `${state.holiday.text}. Punch tidak dibenarkan`;
      } else {
        hint.textContent = 'Sila punch masuk untuk merekod kehadiran';
      }
    }
  },

  /** Peringatan 10 minit sebelum lewat jika belum punch masuk */
  async maybeRemindPunchIn(userId, state) {
    if (state.hasMasuk) return;

    const user = SatriaAuth.getUser();
    if (!user) return;

    const settings = await satriaDB.getSettings().catch(() => null);
    const startTimeStr = user.kategori === 'akp'
      ? (settings?.akp_start_time || '08:00:00')
      : (settings?.guru_start_time || '07:00:00');

    const [hours, minutes] = startTimeStr.split(':').map(Number);
    const deadlineMinutes = (hours * 60) + (minutes || 0);
    const now = new Date();
    const currentMinutes = (now.getHours() * 60) + now.getMinutes();
    const diff = deadlineMinutes - currentMinutes;

    // Ingatkan apabila tinggal antara 1 hingga 10 minit sebelum dikira lewat
    if (diff > 0 && diff <= 10) {
      const today = SatriaUtils.getToday();
      const key = `satria_remind_masuk_${userId}_${today}`;
      if (localStorage.getItem(key)) return;

      localStorage.setItem(key, '1');

      const title = 'Peringatan Punch Masuk';
      const message = `Masa tinggal ${diff} minit sebelum dikira lewat (${String(hours).padStart(2, '0')}:${String(minutes || 0).padStart(2, '0')}). Sila punch masuk kehadiran anda sekarang.`;

      satriaDB.createNotification(userId, title, message, 'punch_in_reminder');
      if (window.SatriaNotifications) {
        SatriaNotifications.showBrowserNotification(title, message);
      }
      SatriaUtils.showToast(message, 'warning', 6000);
    }
  },

  /** Peringatan jika sudah masuk tetapi belum keluar: pada masa keluar, +1 jam dan +2 jam */
  async maybeRemindPunchOut(userId, state) {
    if (!state.hasMasuk || state.hasKeluar) return;

    const exit = await this.getExitTimeForUser(state.userDetails, state.records?.find((record) => record.punch_type === 'masuk_sekolah'));
    if (!exit) return;

    const now = new Date();
    const late = (now.getHours() * 60 + now.getMinutes()) - this.timeToMinutes(exit);
    if (late < 0 || late >= 180) return;

    const stage = Math.floor(late / 60);
    const today = SatriaUtils.getToday();
    const key = `satria_remind_keluar_${userId}_${today}_stage_${stage}`;
    if (localStorage.getItem(key)) return;

    localStorage.setItem(key, '1');

    const messages = [
      `Waktu keluar hari ini ${exit}. Anda belum punch keluar, sila punch keluar sebelum pulang.`,
      'Peringatan: Anda belum punch keluar. Sila punch keluar sekarang.',
      'Akhir peringatan: Anda belum punch keluar hari ini.',
    ];
    const message = messages[stage];

    const title = 'Peringatan Punch Keluar';
    satriaDB.createNotification(userId, title, message, 'punch_out_reminder');
    if (window.SatriaNotifications) {
      SatriaNotifications.showBrowserNotification(title, message);
    }
  },

  startAttendanceReminder(userId, getStatus) {
    const tick = async () => {
      try {
        const state = await getStatus();
        this.maybeRemindPunchIn(userId, state);
        this.maybeRemindPunchOut(userId, state);
      } catch { /* abaikan */ }
    };
    tick();
    return setInterval(tick, 30_000);
  },

  startPunchOutReminder(userId, getStatus) {
    return this.startAttendanceReminder(userId, getStatus);
  },
};

window.SatriaPunch = SatriaPunch;
