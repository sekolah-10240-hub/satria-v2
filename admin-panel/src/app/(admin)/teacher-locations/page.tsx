'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// Fix untuk default icon issue di Next.js
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// Component untuk update map bounds
function MapBounds({ locations }: { locations: TeacherLocation[] }) {
  const map = useMap();

  useEffect(() => {
    if (locations.length > 0) {
      const bounds = L.latLngBounds(
        locations.map(loc => [loc.latitude, loc.longitude])
      );
      map.fitBounds(bounds, { padding: [50, 50] });
    }
  }, [locations, map]);

  return null;
}

interface TeacherLocation {
  id: string;
  user_id: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  status: string;
  last_updated_at: string;
  users: {
    nama: string;
    no_kp: string;
    jawatan: string;
  };
}

export default function TeacherLocationsPage() {
  const [locations, setLocations] = useState<TeacherLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTeacher, setSelectedTeacher] = useState<TeacherLocation | null>(null);
  const [filter, setFilter] = useState<'all' | 'in_school' | 'out_of_school' | 'offline'>('all');

  useEffect(() => {
    loadLocations();
    // Refresh every 60 seconds (untuk optimize Supabase Free Tier)
    const interval = setInterval(loadLocations, 60000);
    return () => clearInterval(interval);
  }, []);

  const loadLocations = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('teacher_locations')
      .select('*, users(nama, no_kp, jawatan, role)')
      .order('last_updated_at', { ascending: false });

    if (error) {
      console.error('Error loading locations:', error);
    } else {
      // Exclude admin users dari teacher locations
      const filtered = (data || []).filter(loc => loc.users?.role !== 'admin');
      setLocations(filtered);
    }
    setLoading(false);
  };

  const filteredLocations = locations.filter(loc => {
    if (filter === 'all') return true;
    if (filter === 'offline') {
      const lastUpdate = new Date(loc.last_updated_at);
      const now = new Date();
      const diffMinutes = (now.getTime() - lastUpdate.getTime()) / (1000 * 60);
      return diffMinutes > 30;
    }
    return loc.status === filter;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'in_school': return 'bg-green-500';
      case 'out_of_school': return 'bg-red-500';
      case 'online': return 'bg-blue-500';
      case 'offline': return 'bg-gray-500';
      default: return 'bg-gray-500';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'in_school': return 'Dalam Sekolah';
      case 'out_of_school': return 'Luar Sekolah';
      case 'online': return 'Online';
      case 'offline': return 'Offline';
      default: return status;
    }
  };

  const isOffline = (loc: TeacherLocation) => {
    const lastUpdate = new Date(loc.last_updated_at);
    const now = new Date();
    const diffMinutes = (now.getTime() - lastUpdate.getTime()) / (1000 * 60);
    return diffMinutes > 30;
  };

  const getMarkerColor = (status: string) => {
    switch (status) {
      case 'in_school': return '#22c55e'; // green
      case 'out_of_school': return '#ef4444'; // red
      case 'online': return '#3b82f6'; // blue
      case 'offline': return '#6b7280'; // gray
      default: return '#6b7280';
    }
  };

  const getInitials = (nama: string) => {
    const words = nama.split(' ');
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return nama.substring(0, 2).toUpperCase();
  };

  const createCustomIcon = (status: string, nama: string, isSelected: boolean) => {
    const color = getMarkerColor(status);
    const initials = getInitials(nama);
    const selectedColor = '#fbbf24'; // yellow untuk selected
    const bgColor = isSelected ? selectedColor : color;
    
    return L.divIcon({
      className: 'custom-marker',
      html: `
        <div style="
          background-color: ${bgColor};
          width: 40px;
          height: 40px;
          border-radius: 50%;
          border: 3px solid white;
          box-shadow: 0 2px 4px rgba(0,0,0,0.3);
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: bold;
          color: white;
          font-size: 12px;
          ${isSelected ? 'border-color: #f59e0b; border-width: 4px;' : ''}
        ">
          ${initials}
        </div>
      `,
      iconSize: [40, 40],
      iconAnchor: [20, 20],
    });
  };

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold mb-2">Lokasi Guru</h1>
        <p className="text-gray-600">Pantau lokasi semasa guru secara langsung</p>
      </div>

      <div className="mb-4 flex gap-2">
        <button
          onClick={() => setFilter('all')}
          className={`px-4 py-2 rounded ${filter === 'all' ? 'bg-blue-500 text-white' : 'bg-gray-200'}`}
        >
          Semua
        </button>
        <button
          onClick={() => setFilter('in_school')}
          className={`px-4 py-2 rounded ${filter === 'in_school' ? 'bg-green-500 text-white' : 'bg-gray-200'}`}
        >
          Dalam Sekolah
        </button>
        <button
          onClick={() => setFilter('out_of_school')}
          className={`px-4 py-2 rounded ${filter === 'out_of_school' ? 'bg-red-500 text-white' : 'bg-gray-200'}`}
        >
          Luar Sekolah
        </button>
        <button
          onClick={() => setFilter('offline')}
          className={`px-4 py-2 rounded ${filter === 'offline' ? 'bg-gray-500 text-white' : 'bg-gray-200'}`}
        >
          Offline
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Teacher List */}
        <div className="lg:col-span-1 bg-white rounded-lg shadow p-4">
          <h2 className="text-lg font-semibold mb-4">Senarai Guru</h2>
          {loading ? (
            <p>Memuatkan...</p>
          ) : filteredLocations.length === 0 ? (
            <p className="text-gray-500">Tiada guru</p>
          ) : (
            <div className="space-y-2">
              {filteredLocations.map((loc) => (
                <div
                  key={loc.id}
                  onClick={() => setSelectedTeacher(loc)}
                  className={`p-3 rounded cursor-pointer hover:bg-gray-100 ${
                    selectedTeacher?.id === loc.id ? 'bg-blue-100' : 'bg-gray-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div className={`w-3 h-3 rounded-full ${getStatusColor(isOffline(loc) ? 'offline' : loc.status)}`} />
                    <div className="flex-1">
                      <p className="font-medium">{loc.users.nama}</p>
                      <p className="text-sm text-gray-600">{loc.users.jawatan}</p>
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {isOffline(loc) ? 'Offline' : getStatusLabel(loc.status)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Map and Details */}
        <div className="lg:col-span-2 space-y-4">
          {/* Map */}
          <div className="bg-white rounded-lg shadow p-4">
            <h2 className="text-lg font-semibold mb-4">Peta</h2>
            {filteredLocations.length > 0 ? (
              <div>
                <MapContainer
                  center={[filteredLocations[0].latitude, filteredLocations[0].longitude]}
                  zoom={13}
                  style={{ height: '400px', width: '100%' }}
                >
                  <TileLayer
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  />
                  <MapBounds locations={filteredLocations} />
                  {filteredLocations.map((loc) => (
                    <Marker
                      key={loc.id}
                      position={[loc.latitude, loc.longitude]}
                      icon={createCustomIcon(
                        isOffline(loc) ? 'offline' : loc.status,
                        loc.users.nama,
                        selectedTeacher?.id === loc.id
                      )}
                      eventHandlers={{
                        click: () => setSelectedTeacher(loc),
                      }}
                    >
                      <Popup>
                        <div className="p-2">
                          <p className="font-semibold">{loc.users.nama}</p>
                          <p className="text-sm text-gray-600">{loc.users.jawatan}</p>
                          <p className="text-sm">
                            Status: {isOffline(loc) ? 'Offline' : getStatusLabel(loc.status)}
                          </p>
                          <p className="text-xs text-gray-500">
                            Update: {new Date(loc.last_updated_at).toLocaleString('ms-MY')}
                          </p>
                        </div>
                      </Popup>
                    </Marker>
                  ))}
                </MapContainer>
                
                {/* Legend */}
                <div className="mt-4 p-4 bg-gray-50 rounded-lg">
                  <h3 className="text-sm font-semibold mb-2">Legend Guru</h3>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                    {filteredLocations.map((loc, index) => (
                      <div
                        key={loc.id}
                        onClick={() => setSelectedTeacher(loc)}
                        className={`flex items-center gap-2 p-2 rounded cursor-pointer hover:bg-gray-200 ${
                          selectedTeacher?.id === loc.id ? 'bg-blue-100' : ''
                        }`}
                      >
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white ${
                            selectedTeacher?.id === loc.id ? 'bg-yellow-500' : getStatusColor(isOffline(loc) ? 'offline' : loc.status)
                          }`}
                        >
                          {index + 1}
                        </div>
                        <span className="text-xs">{loc.users.nama}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-gray-200 rounded h-96 flex items-center justify-center">
                <p className="text-gray-600">Tiada data lokasi untuk dipaparkan</p>
              </div>
            )}
          </div>

          {/* Selected Teacher Details */}
          {selectedTeacher && (
            <div className="bg-white rounded-lg shadow p-4">
              <h2 className="text-lg font-semibold mb-4">Maklumat Guru</h2>
              <div className="space-y-2">
                <div>
                  <p className="text-sm text-gray-600">Nama</p>
                  <p className="font-medium">{selectedTeacher.users.nama}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">No. KP</p>
                  <p className="font-medium">{selectedTeacher.users.no_kp}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Jawatan</p>
                  <p className="font-medium">{selectedTeacher.users.jawatan}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Latitude</p>
                  <p className="font-medium">{selectedTeacher.latitude}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Longitude</p>
                  <p className="font-medium">{selectedTeacher.longitude}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Accuracy</p>
                  <p className="font-medium">{selectedTeacher.accuracy?.toFixed(2)}m</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Status</p>
                  <p className="font-medium">{isOffline(selectedTeacher) ? 'Offline' : getStatusLabel(selectedTeacher.status)}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Terakhir Update</p>
                  <p className="font-medium">{new Date(selectedTeacher.last_updated_at).toLocaleString('ms-MY')}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
