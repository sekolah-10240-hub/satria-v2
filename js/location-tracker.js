/**
 * SATRIA - Teacher Location Tracker Module
 * Untuk update lokasi guru secara berkala ke database
 */
const SatriaLocationTracker = {
  intervalId: null,
  isTracking: false,
  updateInterval: 1800000, // 30 minit (untuk optimize Supabase Free Tier)

  async start(userId) {
    if (this.isTracking) return;
    
    this.isTracking = true;
    
    // Update lokasi serta-merta
    await this.updateLocation(userId);
    
    // Update lokasi secara berkala
    this.intervalId = setInterval(async () => {
      await this.updateLocation(userId);
    }, this.updateInterval);
    
    console.log('Location tracking started');
  },

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.isTracking = false;
    console.log('Location tracking stopped');
  },

  async updateLocation(userId) {
    try {
      const position = await this.getCurrentPosition();
      const settings = await satriaDB.getSettings();
      const schoolLocation = await satriaDB.getSchoolLocation();
      
      if (!position || !schoolLocation) {
        console.error('Failed to get position or school location');
        return;
      }

      const distance = this.calculateDistance(
        position.coords.latitude,
        position.coords.longitude,
        schoolLocation.latitude,
        schoolLocation.longitude
      );

      const radius = settings?.radius_sekolah || 100;
      const status = distance <= radius ? 'in_school' : 'out_of_school';

      await satriaDB.upsertTeacherLocation(
        userId,
        position.coords.latitude,
        position.coords.longitude,
        position.coords.accuracy,
        status,
        (window.SatriaAuth?.getUser?.() || {}).school_id
      );

      console.log('Location updated:', {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        status,
        distance: distance.toFixed(2) + 'm'
      });

      if (window.SatriaUtils && window.SatriaAuth) {
        const user = SatriaAuth.getUser && SatriaAuth.getUser();
        SatriaUtils.gpsDebugLog('locationTracker_updateLocation', user, {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          positionTimestamp: position.timestamp,
          schoolLatitude: schoolLocation.latitude,
          schoolLongitude: schoolLocation.longitude,
          distance: Math.round(distance),
          radius,
          status
        });
      }
    } catch (error) {
      console.error('Failed to update location:', error);
    }
  },

  getCurrentPosition() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation not supported'));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => resolve(position),
        (error) => reject(error),
        {
          enableHighAccuracy: false, // Disable high accuracy untuk faster response
          timeout: 30000, // Increase ke 30 saat
          maximumAge: 60000 // Allow cached position up to 1 min
        }
      );
    });
  },

  calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371e3; // Earth radius in meters
    const φ1 = lat1 * Math.PI / 180;
    const φ2 = lat2 * Math.PI / 180;
    const Δφ = (lat2 - lat1) * Math.PI / 180;
    const Δλ = (lon2 - lon1) * Math.PI / 180;

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
              Math.cos(φ1) * Math.cos(φ2) *
              Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
  }
};

window.SatriaLocationTracker = SatriaLocationTracker;
