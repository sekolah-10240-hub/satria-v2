'use client';

import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Search } from 'lucide-react';

interface Location {
  id?: string;
  nama_lokasi: string;
  latitude: number;
  longitude: number;
  radius_meter: number;
  jenis_lokasi?: string;
}

interface Pin {
  latitude: number;
  longitude: number;
  radius_meter: number;
}

interface SearchResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

interface Props {
  locations: Location[];
  pin?: Pin | null;
  onMapClick?: (lat: number, lng: number) => void;
  height?: string;
}

const COLORS: Record<string, string> = {
  sekolah: '#184D47', kelas: '#2D6A4F', makmal: '#40916C',
  dewan: '#52B788', bilik_guru: '#74C69D', pejabat: '#95D5B2',
};

const PIN_COLOR = '#dc2626';

export default function LocationMap({ locations, pin, onMapClick, height = '400px' }: Props) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<L.Map | null>(null);
  const savedLayer = useRef<L.LayerGroup | null>(null);
  const pinMarker = useRef<L.Marker | null>(null);
  const pinCircle = useRef<L.Circle | null>(null);
  const onMapClickRef = useRef(onMapClick);
  const fittedRef = useRef(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  useEffect(() => { onMapClickRef.current = onMapClick; }, [onMapClick]);

  useEffect(() => {
    if (!mapRef.current || mapInstance.current) return;

    const map = L.map(mapRef.current).setView(
      locations[0] ? [locations[0].latitude, locations[0].longitude] : [3.139, 101.6869], 16
    );

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    map.on('click', (e) => onMapClickRef.current?.(e.latlng.lat, e.latlng.lng));

    savedLayer.current = L.layerGroup().addTo(map);
    mapInstance.current = map;

    return () => { map.remove(); mapInstance.current = null; savedLayer.current = null; pinMarker.current = null; pinCircle.current = null; };
  }, []);

  useEffect(() => {
    const map = mapInstance.current;
    const layer = savedLayer.current;
    if (!map || !layer) return;

    layer.clearLayers();
    locations.forEach(loc => {
      const color = COLORS[loc.jenis_lokasi || 'sekolah'] || '#184D47';
      L.circle([loc.latitude, loc.longitude], {
        radius: loc.radius_meter, color, fillColor: color, fillOpacity: 0.1, weight: 2, dashArray: '5,5',
      }).addTo(layer).bindPopup(`<b>${loc.nama_lokasi}</b><br>Radius: ${loc.radius_meter}m`);

      L.marker([loc.latitude, loc.longitude]).addTo(layer)
        .bindPopup(`<b>${loc.nama_lokasi}</b>`);
    });

    if (locations.length > 0 && !fittedRef.current) {
      fittedRef.current = true;
      const bounds = L.latLngBounds(locations.map(l => [l.latitude, l.longitude]));
      map.fitBounds(bounds, { padding: [50, 50] });
    }
  }, [locations]);

  useEffect(() => {
    const map = mapInstance.current;
    if (!map) return;

    if (!pin || !Number.isFinite(pin.latitude) || !Number.isFinite(pin.longitude)) {
      pinMarker.current?.remove(); pinMarker.current = null;
      pinCircle.current?.remove(); pinCircle.current = null;
      return;
    }

    const latlng = L.latLng(pin.latitude, pin.longitude);
    if (!pinMarker.current) {
      const icon = L.divIcon({
        className: '',
        html: `<div style="width:22px;height:22px;border-radius:50% 50% 50% 0;background:${PIN_COLOR};border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.5);transform:rotate(-45deg)"></div>`,
        iconSize: [22, 22],
        iconAnchor: [4, 22],
      });
      pinMarker.current = L.marker(latlng, { icon, draggable: true, zIndexOffset: 1000 }).addTo(map);
      pinMarker.current.on('dragend', () => {
        const p = pinMarker.current?.getLatLng();
        if (p) onMapClickRef.current?.(p.lat, p.lng);
      });
    } else {
      pinMarker.current.setLatLng(latlng);
    }

    const radius = Number.isFinite(pin.radius_meter) ? pin.radius_meter : 100;
    if (!pinCircle.current) {
      pinCircle.current = L.circle(latlng, {
        radius, color: PIN_COLOR, fillColor: PIN_COLOR, fillOpacity: 0.15, weight: 2, interactive: false,
      }).addTo(map);
    } else {
      pinCircle.current.setLatLng(latlng).setRadius(radius);
    }
  }, [pin?.latitude, pin?.longitude, pin?.radius_meter]);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (q.length < 3) { setSearchError('Taip sekurang-kurangnya 3 aksara.'); return; }
    setSearching(true); setSearchError(''); setResults([]);
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=my&accept-language=ms&q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error('Carian gagal.');
      const data: SearchResult[] = await res.json();
      if (!data.length) setSearchError('Tiada lokasi dijumpai. Cuba nama lain atau klik terus pada peta.');
      setResults(data);
    } catch {
      setSearchError('Carian gagal. Cuba lagi atau klik terus pada peta.');
    } finally {
      setSearching(false);
    }
  }

  function choose(result: SearchResult) {
    const lat = Number(result.lat);
    const lng = Number(result.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    mapInstance.current?.setView([lat, lng], 18);
    setResults([]);
    setQuery(result.display_name);
    onMapClickRef.current?.(lat, lng);
  }

  return (
    <div>
      <div className="relative border-b bg-white p-3">
        <form onSubmit={search} className="flex gap-2">
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Cari nama sekolah atau alamat…"
            aria-label="Cari lokasi"
            className="h-10 flex-1 rounded-lg border px-3 text-sm"
          />
          <button type="submit" disabled={searching} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-white disabled:opacity-60">
            <Search className="h-4 w-4" />{searching ? 'Mencari…' : 'Cari'}
          </button>
        </form>
        {searchError && <p role="alert" className="mt-2 text-sm text-red-700">{searchError}</p>}
        {results.length > 0 && (
          <ul className="absolute left-3 right-3 top-full z-[1100] mt-1 max-h-64 overflow-auto rounded-lg border bg-white shadow-lg">
            {results.map(r => (
              <li key={r.place_id}>
                <button type="button" onClick={() => choose(r)} className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-50">{r.display_name}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div ref={mapRef} style={{ height, width: '100%' }} />
    </div>
  );
}
