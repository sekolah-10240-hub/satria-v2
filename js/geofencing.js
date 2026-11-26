/**
 * SATRIA Geofencing Module
 */
const SatriaGeofencing = {
  currentPosition: null,
  watchId: null,

  getCurrentPosition() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('GPS tidak disokong pada peranti ini.'));
        return;
      }
      const acceptPosition = (pos, source) => {
        this.currentPosition = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: pos.timestamp
        };
        this._debugLogPosition(`getCurrentPosition_${source}`, this.currentPosition);
        resolve(this.currentPosition);
      };

      const messages = {
        1: 'Akses GPS ditolak. Sila benarkan lokasi.',
        2: 'GPS tidak tersedia. Sila aktifkan GPS.',
        3: 'GPS tamat masa. Sila cuba lagi.'
      };
      const rejectWithMessage = (err, source) => {
        this._debugLogPosition('getCurrentPosition_error', {
          errorCode: err.code,
          errorMessage: err.message,
          source
        });
        reject(new Error(messages[err.code] || 'Ralat GPS.'));
      };

      navigator.geolocation.getCurrentPosition(
        (pos) => acceptPosition(pos, 'high_accuracy'),
        (highAccuracyError) => {
          if (highAccuracyError.code === 1) {
            rejectWithMessage(highAccuracyError, 'high_accuracy');
            return;
          }
          navigator.geolocation.getCurrentPosition(
            (pos) => acceptPosition(pos, 'low_accuracy_fallback'),
            (fallbackError) => rejectWithMessage(fallbackError, 'low_accuracy_fallback'),
            { enableHighAccuracy: false, timeout: 15000, maximumAge: 30000 }
          );
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
      );
    });
  },

  startWatching(callback) {
    if (!navigator.geolocation) return;
    this.watchId = navigator.geolocation.watchPosition(
      (pos) => {
        this.currentPosition = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          timestamp: pos.timestamp
        };
        this._debugLogPosition('watchPosition', this.currentPosition);
        if (callback) callback(this.currentPosition);
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000 }
    );
  },

  /** Sementara (siasatan GPS): log bacaan mentah untuk pengguna yang diaktifkan sahaja */
  _debugLogPosition(context, data) {
    if (!window.SatriaUtils || !window.SatriaAuth) return;
    const user = SatriaAuth.getUser && SatriaAuth.getUser();
    SatriaUtils.gpsDebugLog(context, user, data);
  },



  stopWatching() {
    if (this.watchId !== null) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }
  },

  calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const dLat = this.toRad(lat2 - lat1);
    const dLon = this.toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(this.toRad(lat1)) * Math.cos(this.toRad(lat2)) *
      Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  },

  toRad(deg) { return deg * (Math.PI / 180); },

  findNearestLocation(position, locations) {
    let nearest = null;
    let minDistance = Infinity;

    for (const loc of locations) {
      const dist = this.calculateDistance(
        position.latitude, position.longitude,
        loc.latitude, loc.longitude
      );
      if (dist < minDistance) {
        minDistance = dist;
        nearest = { ...loc, distance: dist };
      }
    }
    return nearest;
  },

  isWithinRadius(position, location) {
    const distance = this.calculateDistance(
      position.latitude, position.longitude,
      location.latitude, location.longitude
    );
    this._debugLogPosition('isWithinRadius', {
      latitude: position.latitude,
      longitude: position.longitude,
      accuracy: position.accuracy,
      positionTimestamp: position.timestamp,
      schoolLocation: location.nama_lokasi,
      schoolLatitude: location.latitude,
      schoolLongitude: location.longitude,
      distance: Math.round(distance),
      radius: location.radius_meter
    });
    return {
      within: distance <= location.radius_meter,
      distance: Math.round(distance),
      radius: location.radius_meter
    };
  },

  getLocationForPunchType(_punchType, locations) {
    return locations.filter((l) => l.jenis_lokasi === 'sekolah');
  },

  formatDistance(meters) {
    if (meters < 1000) return `${Math.round(meters)}m`;
    return `${(meters / 1000).toFixed(1)}km`;
  }
};

window.SatriaGeofencing = SatriaGeofencing;
