import { useState, useEffect } from 'react';
import { Search, MapPin, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  API_BASE_URL,
  FALLBACK_ROOM_IMAGE,
  getOccupancyMeta,
} from '../lib/spotInHelpers';

export default function ExploreRooms() {
  const [rooms, setRooms] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const ambilData = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/rooms`);
        const data = await response.json();
        if (!response.ok) {
          setError(data.error || 'Gagal mengambil data ruangan.');
        } else {
          setRooms(Array.isArray(data) ? data : []);
        }
      } catch {
        setError('Gagal terhubung ke server.');
      } finally {
        setLoading(false);
      }
    };
    ambilData();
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
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Spot-In</h1>
            <p className="text-sm md:text-base text-gray-500">Temukan Tempat Terbaikmu</p>
          </div>
        </div>

        <div className="relative mb-8 max-w-2xl">
          <Search className="absolute left-4 top-3.5 text-gray-400 w-5 h-5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari ruang atau fasilitas..."
            className="w-full bg-white py-3.5 pl-12 pr-4 rounded-xl shadow-sm border border-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm md:text-base transition"
          />
        </div>

        <h2 className="text-lg md:text-xl font-semibold mb-6 text-gray-800">Spot Coworking Kampus</h2>

        {loading ? (
          <div className="flex justify-center py-10">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
          </div>
        ) : error ? (
          <p className="text-center text-red-600 font-medium">{error}</p>
        ) : filteredRooms.length === 0 ? (
          <p className="text-center text-gray-500">
            {rooms.length === 0
              ? 'Belum ada data ruangan di database.'
              : 'Tidak ada ruangan yang cocok dengan pencarianmu.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredRooms.map((room) => {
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
                        onError={(e) => {
                          e.currentTarget.src = FALLBACK_ROOM_IMAGE;
                        }}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex flex-col justify-center">
                      <div
                        className={`flex items-center gap-1.5 text-xs border w-fit px-2.5 py-1 rounded-full mb-2 font-medium ${occupancy.badgeClass}`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        {occupancy.label}
                      </div>
                      <h3 className="font-bold text-gray-900 leading-tight md:text-lg">{room.room_name}</h3>
                      <p className="text-xs md:text-sm text-gray-500 mt-1.5 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" /> Kampus Utama
                      </p>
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

                      {facilities.length > 0 && (
                        <div className="flex flex-wrap gap-2 mb-4">
                          {facilities.slice(0, 3).map((facility, idx) => (
                            <span
                              key={`${facility}-${idx}`}
                              className="text-[10px] md:text-xs text-gray-600 bg-white border border-gray-200 px-2 py-1 rounded-md"
                            >
                              {facility}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <Link
                      to={`/room/${room.id}`}
                      className="w-full py-2.5 bg-white border border-blue-200 text-blue-600 rounded-xl text-sm font-semibold hover:bg-blue-50 hover:border-blue-300 transition flex justify-center mt-2"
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
