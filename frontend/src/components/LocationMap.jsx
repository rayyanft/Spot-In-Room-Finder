import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, Building2 } from 'lucide-react';
import { haversineMeters } from '../lib/spotInHelpers';

const DEFAULT_CENTER = [-7.2845, 112.7963]; // Kampus ITS

const userDotIcon = L.divIcon({
  className: '',
  html: `
    <div style="position:relative;width:18px;height:18px;">
      <span style="position:absolute;inset:-6px;border-radius:9999px;background:rgba(37,99,235,0.28);"></span>
      <span style="position:absolute;inset:0;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></span>
    </div>
  `,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

function createRoomPinIcon(isTarget, isAvailable) {
  const bg = !isAvailable ? '#6b7280' : isTarget ? '#d97706' : '#059669';
  const size = isTarget ? 18 : 14;
  return L.divIcon({
    className: '',
    html: `
      <div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:2.5px solid #ffffff;box-shadow:0 2px 5px rgba(0,0,0,0.35);"></div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export default function LocationMap({ userLocation, rooms = [], targetRoomId = null }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const hasFittedRef = useRef(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: DEFAULT_CENTER,
      zoom: 17,
      zoomControl: true,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 20,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      hasFittedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const hasUser =
      userLocation &&
      userLocation.latitude !== null &&
      userLocation.longitude !== null;

    rooms.forEach((room) => {
      const rLat = Number(room.latitude);
      const rLon = Number(room.longitude);
      const radius = Number(room.radius_tolerance) || 20;
      if (Number.isNaN(rLat) || Number.isNaN(rLon)) return;

      const isTarget = targetRoomId !== null && Number(room.id) === Number(targetRoomId);
      const isAvailable = room.status !== 'unavailable';
      const strokeColor = !isAvailable ? '#6b7280' : isTarget ? '#d97706' : '#059669';
      const fillColor = !isAvailable ? '#9ca3af' : isTarget ? '#f59e0b' : '#10b981';

      const distText = hasUser
        ? `<br/><span style="color:#4b5563;">Jarak dari kamu: <b>${Math.round(
            haversineMeters(userLocation.latitude, userLocation.longitude, rLat, rLon)
          )}m</b></span>`
        : '';

      L.circle([rLat, rLon], {
        radius,
        color: strokeColor,
        weight: isTarget ? 2.5 : 1.5,
        fillColor,
        fillOpacity: isTarget ? 0.24 : 0.16,
      }).addTo(group);

      L.marker([rLat, rLon], { icon: createRoomPinIcon(isTarget, isAvailable) })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.4;"><b>${room.room_name}</b><br/>Radius dasar: ${radius}m${distText}</div>`
        )
        .addTo(group);
    });

    if (hasUser) {
      const uLat = userLocation.latitude;
      const uLon = userLocation.longitude;
      const acc = Number(userLocation.accuracy) || 0;

      if (acc > 0) {
        L.circle([uLat, uLon], {
          radius: Math.min(acc, 1000),
          color: '#2563eb',
          weight: 1,
          dashArray: '4 4',
          fillColor: '#3b82f6',
          fillOpacity: 0.12,
        }).addTo(group);
      }

      L.marker([uLat, uLon], { icon: userDotIcon, zIndexOffset: 1000 })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.4;"><b>Posisi Terdeteksi</b><br/>Akurasi perangkat: ±${acc}m</div>`
        )
        .addTo(group);

      if (!hasFittedRef.current) {
        map.setView([uLat, uLon], acc > 150 ? 15 : 18);
        hasFittedRef.current = true;
      }
    } else if (rooms.length > 0 && !hasFittedRef.current) {
      const validCoords = rooms
        .map((r) => [Number(r.latitude), Number(r.longitude)])
        .filter(([lat, lon]) => !Number.isNaN(lat) && !Number.isNaN(lon));
      if (validCoords.length > 0) {
        map.fitBounds(validCoords, { padding: [40, 40], maxZoom: 18 });
      }
    }
  }, [userLocation, rooms, targetRoomId]);

  const focusUser = () => {
    const map = mapRef.current;
    if (!map || userLocation?.latitude == null || userLocation?.longitude == null) return;
    map.flyTo([userLocation.latitude, userLocation.longitude], 18, { duration: 0.6 });
  };

  const focusRooms = () => {
    const map = mapRef.current;
    if (!map || rooms.length === 0) return;
    const validCoords = rooms
      .map((r) => [Number(r.latitude), Number(r.longitude)])
      .filter(([lat, lon]) => !Number.isNaN(lat) && !Number.isNaN(lon));
    if (validCoords.length > 0) {
      map.fitBounds(validCoords, { padding: [40, 40], maxZoom: 18 });
    }
  };

  return (
    <div className="relative rounded-2xl overflow-hidden border border-gray-200 bg-gray-100">
      <div ref={containerRef} className="w-full h-60 md:h-64 z-0" />

      <div className="absolute top-3 right-3 z-400 flex flex-col gap-1.5">
        {userLocation?.latitude != null && (
          <button
            type="button"
            onClick={focusUser}
            className="bg-white/95 hover:bg-white text-gray-700 hover:text-blue-600 px-2.5 py-1.5 rounded-xl shadow-sm border border-gray-200 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition"
          >
            <Crosshair className="w-3.5 h-3.5 text-blue-600" />
            Posisi Saya
          </button>
        )}
        {rooms.length > 0 && (
          <button
            type="button"
            onClick={focusRooms}
            className="bg-white/95 hover:bg-white text-gray-700 hover:text-emerald-600 px-2.5 py-1.5 rounded-xl shadow-sm border border-gray-200 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition"
          >
            <Building2 className="w-3.5 h-3.5 text-emerald-600" />
            Ruangan ITS
          </button>
        )}
      </div>

      <div className="absolute bottom-2.5 left-2.5 z-400 bg-white/90 backdrop-blur-sm px-2.5 py-1.5 rounded-xl border border-gray-200 text-[10px] text-gray-600 flex items-center gap-3 shadow-xs">
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" />
          Posisi Kamu
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
          Area Check-in
        </span>
      </div>
    </div>
  );
}
