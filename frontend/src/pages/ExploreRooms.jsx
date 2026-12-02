import { useState, useEffect, useCallback } from 'react';
import { Search, MapPin, Users, RefreshCw, AlertCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  buildApiUrl,
  CACHED_ROOMS_STORAGE_KEY,
  FALLBACK_ROOM_IMAGE,
  getOccupancyMeta,
} from '../lib/spotInHelpers';

function readCachedRooms() {
  try {
    const raw = localStorage.getItem(CACHED_ROOMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function ExploreRooms() {
  const [rooms, setRooms] = useState(readCachedRooms);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [usingCache, setUsingCache] = useState(false);

  const fetchRoomsPayload = useCallback(async () => {
    try {
      const response = await fetch(buildApiUrl('/api/rooms'));
      const data = await response.json();
      if (!response.ok) {
        const cached = readCachedRooms();
        if (cached.length > 0) {
          setRooms(cached);
          setUsingCache(true);
        }
        setError(data.error || 'Gagal mengambil data ruangan.');
      } else {
        const validRooms = Array.isArray(data) ? data : [];
        setRooms(validRooms);
        setError('');
        setUsingCache(false);
        try {
          localStorage.setItem(CACHED_ROOMS_STORAGE_KEY, JSON.stringify(validRooms));
        } catch {
          // Ignore storage quota errors.
        }
      }
    } catch {
      const cached = readCachedRooms();
      if (cached.length > 0) {
        setRooms(cached);
        setUsingCache(true);
        setError('Server belum terjangkau. Menampilkan daftar ruangan terakhir yang tersimpan.');
      } else {
        setError('Gagal terhubung ke server.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const ambilData = useCallback(async () => {
    setLoading(true);
    await fetchRoomsPayload();
  }, [fetchRoomsPayload]);

  useEffect(() => {
    let cancelled = false;

    const loadInitial = async () => {
      try {
        const response = await fetch(buildApiUrl('/api/rooms'));
        const data = await response.json();
        if (cancelled) return;
        if (!response.ok) {
          const cached = readCachedRooms();
          if (cached.length > 0) {
            setRooms(cached);
            setUsingCache(true);
          }
          setError(data.error || 'Gagal mengambil data ruangan.');
        } else {
          const validRooms = Array.isArray(data) ? data : [];
          setRooms(validRooms);
          setError('');
          setUsingCache(false);
          try {
            localStorage.setItem(CACHED_ROOMS_STORAGE_KEY, JSON.stringify(validRooms));
          } catch {
            // Ignore storage quota errors.
          }
        }
      } catch {
        if (cancelled) return;
        const cached = readCachedRooms();
        if (cached.length > 0) {
          setRooms(cached);
          setUsingCache(true);
          setError('Server belum terjangkau. Menampilkan daftar ruangan terakhir yang tersimpan.');
        } else {
          setError('Gagal terhubung ke server.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadInitial();
    window.addEventListener('spotin-network-retry', loadInitial);
    window.addEventListener('spotin-api-url-updated', loadInitial);
    return () => {
      cancelled = true;
      window.removeEventListener('spotin-network-retry', loadInitial);
      window.removeEventListener('spotin-api-url-updated', loadInitial);
    };
  }, []);

  const filteredRooms = rooms.filter((room) => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return true;
    const nameMatch = room.room_name?.toLowerCase().includes(query);
    const facilitiesMatch =
      Array.isArray(room.facilities) &&
      room.facilities.some((facility) => facility.toLowerCase().includes(query));
    return nameMatch || facilitiesMatch;
  });

  return (
    <div className="min-h-full bg-gray-50 p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center gap-3 mb-6 md:mb-8">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Spot-In</h1>
            <p className="text-sm md:text-base text-gray-500">Temukan Tempat Terbaikmu</p>
          </div>
          <button
            type="button"
            onClick={ambilData}
            disabled={loading}
            aria-label="Segarkan daftar ruangan"
            className="min-h-11 px-3.5 py-2 bg-white border border-gray-200 rounded-xl text-xs md:text-sm font-semibold text-gray-700 hover:bg-gray-50 active:scale-95 disabled:opacity-60 transition inline-flex items-center gap-2 shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">Segarkan</span>
          </button>
        </div>

        <div className="relative mb-6 md:mb-8 max-w-2xl">
          <label htmlFor="search-rooms" className="sr-only">
            Cari ruang atau fasilitas
          </label>
          <Search
            className="absolute left-4 top-3.5 text-gray-400 w-5 h-5 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="search-rooms"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari ruang atau fasilitas..."
            className="w-full min-h-12 bg-white py-3 pl-12 pr-4 rounded-xl shadow-sm border border-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 text-base sm:text-sm md:text-base transition"
          />
        </div>

        {error && usingCache && (
          <div
            role="status"
            className="mb-6 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={ambilData}
              className="min-h-10 px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-amber-900 text-xs font-semibold hover:bg-amber-100 active:scale-95 transition"
            >
              Coba Lagi
            </button>
          </div>
        )}

        <h2 className="text-lg md:text-xl font-semibold mb-5 md:mb-6 text-gray-800">
          Spot Coworking Kampus
        </h2>

        {loading && rooms.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12" role="status">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
            <p className="text-sm text-gray-500">Memuat daftar ruangan kampus...</p>
          </div>
        ) : error && rooms.length === 0 ? (
          <div className="bg-white rounded-3xl border border-red-100 p-8 text-center max-w-lg mx-auto shadow-sm">
            <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" aria-hidden="true" />
            <p className="text-base font-bold text-gray-900 mb-1">Daftar Ruangan Belum Tersedia</p>
            <p className="text-sm text-gray-500 mb-5">{error}</p>
            <button
              type="button"
              onClick={ambilData}
              className="min-h-11 px-5 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 active:scale-95 transition"
            >
              Coba Muat Ulang
            </button>
          </div>
        ) : filteredRooms.length === 0 ? (
          <div className="bg-white rounded-3xl border border-gray-100 p-8 text-center max-w-lg mx-auto shadow-sm">
            <p className="text-sm text-gray-600 font-medium">
              {rooms.length === 0
                ? 'Belum ada data ruangan di database.'
                : 'Tidak ada ruangan yang cocok dengan pencarianmu.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
            {filteredRooms.map((room, index) => {
              const occupancy = getOccupancyMeta(room.occupied_count, room.capacity);
              const facilities = Array.isArray(room.facilities) ? room.facilities : [];

              return (
                <div
                  key={room.id}
                  className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition duration-300 flex flex-col"
                >
                  <div className="flex p-4 gap-4 border-b border-gray-50">
                    <div className="w-24 h-24 bg-gray-200 rounded-xl overflow-hidden shrink-0">
                      <img
                        src={room.image_url || FALLBACK_ROOM_IMAGE}
                        alt={room.room_name}
                        width="96"
                        height="96"
                        loading={index < 3 ? undefined : 'lazy'}
                        onError={(e) => {
                          e.currentTarget.src = FALLBACK_ROOM_IMAGE;
                        }}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex flex-col justify-center min-w-0">
                      <div
                        className={`flex items-center gap-1.5 text-xs border w-fit px-2.5 py-1 rounded-full mb-2 font-medium ${occupancy.badgeClass}`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        <span>{occupancy.label}</span>
                      </div>
                      <h3 className="font-bold text-gray-900 leading-tight md:text-lg break-words">
                        {room.room_name}
                      </h3>
                      <p className="text-xs md:text-sm text-gray-500 mt-1.5 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Kampus Utama</span>
                      </p>
                    </div>
                  </div>

                  <div className="p-4 bg-gray-50/50 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-center gap-2 mb-2">
                        <span className="text-xs md:text-sm text-gray-600 font-medium flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                          <span>Okupansi Kursi</span>
                        </span>
                        <span className="text-xs md:text-sm font-bold text-gray-900">
                          {occupancy.occupied} / {occupancy.capacity} Terisi
                        </span>
                      </div>

                      <div className="w-full bg-gray-200 rounded-full h-1.5 mb-3">
                        <div
                          className={`${occupancy.barClass} h-1.5 rounded-full transition-all duration-300`}
                          style={{ width: `${occupancy.percentage}%` }}
                        />
                      </div>

                      {facilities.length > 0 && (
                        <div className="flex flex-wrap gap-2 mb-4">
                          {facilities.slice(0, 3).map((facility, idx) => (
                            <span
                              key={`${facility}-${idx}`}
                              className="text-[11px] md:text-xs text-gray-600 bg-white border border-gray-200 px-2 py-1 rounded-md"
                            >
                              {facility}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <Link
                      to={`/room/${room.id}`}
                      className="w-full min-h-11 py-2.5 bg-white border border-blue-200 text-blue-600 rounded-xl text-sm font-semibold hover:bg-blue-50 hover:border-blue-300 active:scale-[0.99] transition flex items-center justify-center mt-2"
                    >
                      Lihat Ruang
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
