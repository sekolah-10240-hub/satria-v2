'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface Location {
  id?: string;
  nama_lokasi: string;
  latitude: number;
  longitude: number;
  radius_meter: number;
  jenis_lokasi?: string;
}

interface Props {
  locations: Location[];
  onMapClick?: (lat: number, lng: number) => void;
  height?: string;
}

const COLORS: Record<string, string> = {
  sekolah: '#184D47', kelas: '#2D6A4F', makmal: '#40916C',
  dewan: '#52B788', bilik_guru: '#74C69D', pejabat: '#95D5B2',
};

export default function LocationMap({ locations, onMapClick, height = '400px' }: Props) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!mapRef.current || mapInstance.current) return;

    const map = L.map(mapRef.current).setView(
      locations[0] ? [locations[0].latitude, locations[0].longitude] : [3.139, 101.6869], 16
    );

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    if (onMapClick) {
      map.on('click', (e) => onMapClick(e.latlng.lat, e.latlng.lng));
    }

    mapInstance.current = map;

    return () => { map.remove(); mapInstance.current = null; };
  }, []);

  useEffect(() => {
    const map = mapInstance.current;
    if (!map) return;

    map.eachLayer(layer => {
      if (layer instanceof L.Marker || layer instanceof L.Circle) map.removeLayer(layer);
    });

    locations.forEach(loc => {
      const color = COLORS[loc.jenis_lokasi || 'sekolah'] || '#184D47';
      L.circle([loc.latitude, loc.longitude], {
        radius: loc.radius_meter, color, fillColor: color, fillOpacity: 0.1, weight: 2, dashArray: '5,5',
      }).addTo(map).bindPopup(`<b>${loc.nama_lokasi}</b><br>Radius: ${loc.radius_meter}m`);

      L.marker([loc.latitude, loc.longitude]).addTo(map)
        .bindPopup(`<b>${loc.nama_lokasi}</b>`);
    });

    if (locations.length > 0) {
      const bounds = L.latLngBounds(locations.map(l => [l.latitude, l.longitude]));
      map.fitBounds(bounds, { padding: [50, 50] });
    }
  }, [locations]);

  return <div ref={mapRef} style={{ height, width: '100%' }} />;
}
