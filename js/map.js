/**
 * SATRIA Map Module (Leaflet + OpenStreetMap)
 */
const SatriaMap = {
  instances: {},

  init(containerId, options = {}) {
    const container = document.getElementById(containerId);
    if (!container || typeof L === 'undefined') return null;

    const defaultLat = options.lat || 3.1390;
    const defaultLng = options.lng || 101.6869;
    const zoom = options.zoom || 16;

    const map = L.map(containerId, {
      zoomControl: true,
      attributionControl: true
    }).setView([defaultLat, defaultLng], zoom);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19
    }).addTo(map);

    this.instances[containerId] = map;
    return map;
  },

  getMap(containerId) {
    return this.instances[containerId];
  },

  addUserMarker(containerId, lat, lng, accuracy) {
    const map = this.getMap(containerId);
    if (!map) return;

    if (map._userMarker) map.removeLayer(map._userMarker);
    if (map._accuracyCircle) map.removeLayer(map._accuracyCircle);

    map._userMarker = L.marker([lat, lng], {
      icon: L.divIcon({
        className: 'user-marker',
        html: '<div style="width:16px;height:16px;background:#184D47;border:3px solid white;border-radius:50%;box-shadow:0 2px 6px rgba(0,0,0,0.3)"></div>',
        iconSize: [16, 16],
        iconAnchor: [8, 8]
      })
    }).addTo(map);

    if (accuracy) {
      map._accuracyCircle = L.circle([lat, lng], {
        radius: accuracy,
        color: '#40916C',
        fillColor: '#40916C',
        fillOpacity: 0.15,
        weight: 1
      }).addTo(map);
    }

    map.setView([lat, lng], map.getZoom());
  },

  addLocationMarker(containerId, location, editable = false) {
    const map = this.getMap(containerId);
    if (!map) return;

    const colors = {
      sekolah: '#184D47', kelas: '#2D6A4F',
      makmal: '#40916C', dewan: '#52B788', bilik_guru: '#74C69D'
    };
    const color = colors[location.jenis_lokasi] || '#184D47';

    const marker = L.marker([location.latitude, location.longitude], {
      draggable: editable,
      icon: L.divIcon({
        className: 'location-marker',
        html: `<div style="background:${color};color:white;padding:4px 8px;border-radius:8px;font-size:11px;font-weight:600;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.2)">${location.nama_lokasi}</div>`,
        iconAnchor: [0, 0]
      })
    }).addTo(map);

    const circle = L.circle([location.latitude, location.longitude], {
      radius: location.radius_meter,
      color,
      fillColor: color,
      fillOpacity: 0.1,
      weight: 2,
      dashArray: '5, 5'
    }).addTo(map);

    marker.bindPopup(`
      <strong>${location.nama_lokasi}</strong><br>
      Jenis: ${location.jenis_lokasi}<br>
      Radius: ${location.radius_meter}m<br>
      Lat: ${location.latitude.toFixed(6)}<br>
      Lng: ${location.longitude.toFixed(6)}
    `);

    if (editable) {
      marker.on('dragend', (e) => {
        const pos = e.target.getLatLng();
        circle.setLatLng(pos);
        if (location.onDrag) location.onDrag(pos.lat, pos.lng);
      });
    }

    return { marker, circle };
  },

  addAllLocations(containerId, locations, editable = false) {
    const map = this.getMap(containerId);
    if (!map) return;

    if (map._locationLayers) {
      map._locationLayers.forEach(l => map.removeLayer(l));
    }
    map._locationLayers = [];

    locations.forEach(loc => {
      const layers = this.addLocationMarker(containerId, loc, editable);
      if (layers) {
        map._locationLayers.push(layers.marker, layers.circle);
      }
    });

    if (locations.length > 0) {
      const bounds = L.latLngBounds(locations.map(l => [l.latitude, l.longitude]));
      map.fitBounds(bounds, { padding: [50, 50] });
    }
  },

  enableClickToPlace(containerId, callback) {
    const map = this.getMap(containerId);
    if (!map) return;

    map.on('click', (e) => {
      callback(e.latlng.lat, e.latlng.lng);
    });
  },

  destroy(containerId) {
    const map = this.instances[containerId];
    if (map) {
      map.remove();
      delete this.instances[containerId];
    }
  }
};

window.SatriaMap = SatriaMap;
