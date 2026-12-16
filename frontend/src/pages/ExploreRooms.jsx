import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Search,
  MapPin,
  Users,
  RefreshCw,
  Navigation,
  Sparkles,
  CheckCircle,
  QrCode,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  apiFetch,
  FALLBACK_ROOM_IMAGE,
  getOccupancyMeta,
  haversineMeters,
} from '../lib/spotInHelpers';

const QUICK_FILTERS = [
  { id: 'all', label: 'Semua Ruang' },
  { id: 'available', label: 'Masih Lega' },
  { id: 'with_friends', label: 'Ada Teman' },
  { id: 'wifi', label: 'Wi-Fi' },
  { id: 'ac', label: 'AC' },
  { id: 'power', label: 'Stopkontak' },
];

export default function ExploreRooms() {
  const [rooms, setRooms] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [sortBy, setSortBy] = useState('recommended'); // 'recommended' | 'emptiest' | 'nearest' | 'friends'
  const [userCoords, setUserCoords] = useState(null);
  const [locating, setLocating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchRooms = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const { response, data } = await apiFetch('/api/rooms');
      if (!response.ok) {
        setError(data.error || 'Gagal mengambil data ruangan.');
      } else {
        setError('');
        setRooms(Array.isArray(data) ? data : []);
      }
    } catch {
      setError('Gagal terhubung ke server.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch('/api/rooms')
      .then(({ response, data }) => {
        if (!active) return;
        if (!response.ok) {
          setError(data.error || 'Gagal mengambil data ruangan.');
        } else {
          setRooms(Array.isArray(data) ? data : []);
        }
      })
      .catch(() => {
        if (active) setError('Gagal terhubung ke server.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const interval = setInterval(() => fetchRooms(true), 30000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [fetchRooms]);

  const handleSortChange = (nextSort) => {
    setSortBy(nextSort);
    if (nextSort === 'nearest' && !userCoords && navigator.geolocation) {
      setLocating(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserCoords({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
          setLocating(false);
        },
        () => {
          setLocating(false);
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    }
  };

  const processedRooms = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const withMeta = rooms.map((room) => {
      const occupancy = getOccupancyMeta(room.occupied_count, room.capacity, room.status);
      const facilities = Array.isArray(room.facilities) ? room.facilities : [];
      const distanceMeters =
        userCoords && room.latitude != null && room.longitude != null
          ? Math.round(
              haversineMeters(
                userCoords.latitude,
                userCoords.longitude,
                Number(room.latitude),
                Number(room.longitude)
              )
            )
          : null;

      return {
        ...room,
        _occupancy: occupancy,
        _facilities: facilities,
        _distance: distanceMeters,
      };
    });

    const filtered = withMeta.filter((room) => {
      if (query) {
        const nameMatch = room.room_name?.toLowerCase().includes(query);
        const facMatch = room._facilities.some((f) => f.toLowerCase().includes(query));
        if (!nameMatch && !facMatch) return false;
      }

      if (activeFilter === 'available') {
        return room.status === 'available' && room._occupancy.remaining > 0;
      }
      if (activeFilter === 'with_friends') {
        return Number(room.friends_count) > 0;
      }
      if (activeFilter === 'wifi') {
        return room._facilities.some((f) => /wifi|eduroam|internet/i.test(f));
      }
      if (activeFilter === 'ac') {
        return room._facilities.some((f) => /\bac\b|dingin|sejuk/i.test(f));
      }
      if (activeFilter === 'power') {
        return room._facilities.some((f) => /stopkontak|colokan|listrik|charger/i.test(f));
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      // Utamakan ruangan sesi aktif milik user sendiri di paling atas
      if (Boolean(a.is_my_active_room) !== Boolean(b.is_my_active_room)) {
        return Number(Boolean(b.is_my_active_room)) - Number(Boolean(a.is_my_active_room));
      }

      if (sortBy === 'emptiest') {
        if ((a.status === 'available') !== (b.status === 'available')) {
          return Number(b.status === 'available') - Number(a.status === 'available');
        }
        return a._occupancy.percentage - b._occupancy.percentage;
      }

      if (sortBy === 'nearest' && a._distance !== null && b._distance !== null) {
        return a._distance - b._distance;
      }

      if (sortBy === 'friends') {
        const diff = (Number(b.friends_count) || 0) - (Number(a.friends_count) || 0);
        if (diff !== 0) return diff;
      }

      // Default: available dulu, lalu ada teman, lalu persentase terisi paling rendah
      if ((a.status === 'available') !== (b.status === 'available')) {
        return Number(b.status === 'available') - Number(a.status === 'available');
      }
      if ((Number(b.friends_count) || 0) !== (Number(a.friends_count) || 0)) {
        return (Number(b.friends_count) || 0) - (Number(a.friends_count) || 0);
      }
      return a._occupancy.percentage - b._occupancy.percentage;
    });
  }, [rooms, searchQuery, activeFilter, sortBy, userCoords]);

  const totalAvailableSeats = useMemo(
    () =>
      rooms.reduce((acc, r) => {
        if (r.status !== 'available') return acc;
        return acc + Math.max(0, (Number(r.capacity) || 0) - (Number(r.occupied_count) || 0));
      }, 0),
    [rooms]
  );

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header & Ringkasan Cepat */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Jelajah Ruang Kampus</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {rooms.length > 0
                ? `${totalAvailableSeats} kursi kosong tersedia dari ${rooms.length} ruang belajar hari ini`
                : 'Temukan tempat belajar terbaikmu dan lihat siapa yang sedang di sana'}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <Link
              to="/scan"
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 transition shadow-xs"
            >
              <QrCode className="w-4 h-4" />
              Scan Check-in
            </Link>
            <button
              type="button"
              onClick={() => fetchRooms(false)}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-semibold hover:bg-gray-50 transition cursor-pointer"
              title="Perbarui data okupansi"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Segarkan</span>
            </button>
          </div>
        </div>

        {/* Bar Pencarian & Pengurutan */}
        <div className="flex flex-col md:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-3.5 text-gray-400 w-5 h-5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama lab, ruang diskusi, atau fasilitas (AC, Eduroam, Proyektor)..."
              className="w-full bg-white py-3 pl-12 pr-4 rounded-xl shadow-xs border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm transition"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={sortBy}
              onChange={(e) => handleSortChange(e.target.value)}
              aria-label="Urutkan ruangan"
              className="bg-white border border-gray-200 rounded-xl px-3.5 py-3 text-sm font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="recommended">Urutkan: Rekomendasi</option>
              <option value="emptiest">Urutkan: Paling Lega</option>
              <option value="friends">Urutkan: Ada Teman</option>
              <option value="nearest">
                {locating ? 'Mencari GPS...' : 'Urutkan: Terdekat dari Saya'}
              </option>
            </select>
          </div>
        </div>

        {/* Filter Cepat Kebutuhan Mahasiswa */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-6">
          {QUICK_FILTERS.map((item) => {
            const active = activeFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveFilter(item.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 border transition cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
          </div>
        ) : error ? (
          <div className="bg-white rounded-2xl p-8 border border-red-100 text-center">
            <p className="text-red-600 font-semibold mb-3">{error}</p>
            <button
              type="button"
              onClick={() => fetchRooms(false)}
              className="px-4 py-2 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 cursor-pointer"
            >
              Coba Lagi
            </button>
          </div>
        ) : processedRooms.length === 0 ? (
          <div className="bg-white rounded-2xl p-10 border border-gray-100 text-center space-y-2">
            <Sparkles className="w-8 h-8 text-gray-300 mx-auto" />
            <p className="font-semibold text-gray-800">
              {rooms.length === 0
                ? 'Belum ada data ruangan di database.'
                : 'Tidak ada ruangan yang sesuai filter pencarianmu.'}
            </p>
            {activeFilter !== 'all' || searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setActiveFilter('all');
                  setSearchQuery('');
                }}
                className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
              >
                Reset Filter Pencarian
              </button>
            ) : null}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {processedRooms.map((room) => {
              const occupancy = room._occupancy;
              const facilities = room._facilities;
              const friendsCount = Number(room.friends_count) || 0;
              const isUnavailable = room.status !== 'available';

              return (
                <div
                  key={room.id}
                  className={`bg-white rounded-2xl shadow-xs border overflow-hidden hover:shadow-md transition duration-300 flex flex-col ${
                    room.is_my_active_room
                      ? 'border-blue-300 ring-2 ring-blue-100'
                      : isUnavailable
                        ? 'border-gray-200 opacity-85'
                        : 'border-gray-100'
                  }`}
                >
                  <div className="flex p-4 gap-4 border-b border-gray-50">
                    <div className="w-24 h-24 bg-gray-200 rounded-xl overflow-hidden shrink-0 relative">
                      <img
                        src={room.image_url || FALLBACK_ROOM_IMAGE}
                        alt={room.room_name}
                        onError={(e) => {
                          e.currentTarget.src = FALLBACK_ROOM_IMAGE;
                        }}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex flex-col justify-center min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] border px-2.5 py-0.5 rounded-full font-semibold ${occupancy.badgeClass}`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-current" />
                          {occupancy.label}
                        </span>
                        {room.is_my_active_room && (
                          <span className="inline-flex items-center gap-1 text-[11px] bg-blue-600 text-white px-2 py-0.5 rounded-full font-semibold">
                            <CheckCircle className="w-3 h-3" /> Sesi Kamu
                          </span>
                        )}
                      </div>

                      <h3 className="font-bold text-gray-900 leading-snug md:text-lg truncate">
                        {room.room_name}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-gray-500 mt-1">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-blue-600" />
                          Teknik Komputer ITS
                        </span>
                        {room._distance !== null && (
                          <span className="inline-flex items-center gap-1 text-blue-700 font-semibold">
                            <Navigation className="w-3 h-3" />
                            {room._distance}m
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-4 bg-gray-50/50 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-xs md:text-sm text-gray-600 font-medium flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-blue-600" />
                          Okupansi Kursi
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

                      {friendsCount > 0 && (
                        <div className="mb-3 px-2.5 py-1.5 rounded-xl bg-green-50 border border-green-100 text-green-800 text-xs font-semibold flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                          {friendsCount} temanmu sedang belajar di sini
                        </div>
                      )}

                      {facilities.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-4">
                          {facilities.slice(0, 4).map((facility, idx) => (
                            <span
                              key={`${facility}-${idx}`}
                              className="text-[11px] text-gray-600 bg-white border border-gray-200 px-2 py-0.5 rounded-md"
                            >
                              {facility}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <Link
                      to={`/room/${room.id}`}
                      className={`w-full py-2.5 rounded-xl text-sm font-semibold transition flex justify-center mt-1 ${
                        room.is_my_active_room
                          ? 'bg-blue-600 text-white hover:bg-blue-700'
                          : 'bg-white border border-blue-200 text-blue-600 hover:bg-blue-50 hover:border-blue-300'
                      }`}
                    >
                      {room.is_my_active_room ? 'Kelola Sesi di Ruangan Ini' : 'Lihat Detail & Orang'}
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
