import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle,
  MapPin,
  Wifi,
  Wind,
  BatteryCharging,
  Droplets,
  Users,
  Clock,
  LogOut,
  QrCode,
  AlertCircle,
  Sparkles,
} from 'lucide-react';

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&q=80&w=1200';

function getFacilityMeta(name) {
  const lower = String(name).toLowerCase();
  if (lower.includes('wifi') || lower.includes('internet') || lower.includes('eduroam')) {
    return { icon: Wifi, bg: 'bg-green-50 text-green-600' };
  }
  if (lower.includes('ac') || lower.includes('suhu') || lower.includes('dingin')) {
    return { icon: Wind, bg: 'bg-blue-50 text-blue-600' };
  }
  if (lower.includes('stopkontak') || lower.includes('listrik') || lower.includes('colokan')) {
    return { icon: BatteryCharging, bg: 'bg-amber-50 text-amber-600' };
  }
  if (lower.includes('air') || lower.includes('dispenser')) {
    return { icon: Droplets, bg: 'bg-cyan-50 text-cyan-600' };
  }
  return { icon: Sparkles, bg: 'bg-indigo-50 text-indigo-600' };
}

function getCrowdBadge(occupancyPct) {
  if (occupancyPct >= 100) {
    return {
      label: 'Penuh',
      desc: 'Tidak ada kursi tersedia',
      className: 'bg-red-50 text-red-700 border-red-100',
    };
  }
  if (occupancyPct >= 70) {
    return {
      label: 'Cukup Ramai',
      desc: 'Kursi tersisa terbatas',
      className: 'bg-orange-50 text-orange-700 border-orange-100',
    };
  }
  if (occupancyPct >= 30) {
    return {
      label: 'Sedang',
      desc: 'Ideal untuk belajar & diskusi',
      className: 'bg-amber-50 text-amber-700 border-amber-100',
    };
  }
  return {
    label: 'Leluasa / Sepi',
    desc: 'Banyak kursi kosong',
    className: 'bg-green-50 text-green-700 border-green-100',
  };
}

function formatCheckInTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export default function RoomDetail() {
  const { id } = useParams();
  const [room, setRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'friends'
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState({ type: '', text: '' });

  const storedUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user'));
    } catch {
      return null;
    }
  })();

  const fetchRoomDetail = useCallback(async () => {
    try {
      setError('');
      const query = storedUser?.id ? `?user_id=${encodeURIComponent(storedUser.id)}` : '';
      const response = await fetch(`http://localhost:5000/api/rooms/${id}${query}`);
      const data = await response.json();

      if (!response.ok) {
        setError(data.error || 'Gagal memuat detail ruangan.');
        setRoom(null);
      } else {
        setRoom(data);
      }
    } catch (err) {
      console.error('Error fetch room detail:', err);
      setError('Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  }, [id, storedUser?.id]);

  useEffect(() => {
    setLoading(true);
    fetchRoomDetail();
  }, [fetchRoomDetail]);

  const handleCheckout = async () => {
    if (!room?.current_user_session) return;
    setCheckoutLoading(true);
    setActionMessage({ type: '', text: '' });

    try {
      const response = await fetch('http://localhost:5000/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: storedUser?.id,
          session_id: room.current_user_session.session_id,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setActionMessage({ type: 'error', text: data.error || 'Gagal melakukan check-out.' });
      } else {
        setActionMessage({ type: 'success', text: data.pesan || 'Berhasil check-out.' });
        await fetchRoomDetail();
      }
    } catch {
      setActionMessage({ type: 'error', text: 'Gagal terhubung ke server.' });
    } finally {
      setCheckoutLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-gray-50 min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600"></div>
          <p className="text-sm text-gray-500">Memuat detail ruangan...</p>
        </div>
      </div>
    );
  }

  if (error || !room) {
    return (
      <div className="bg-gray-50 min-h-screen p-6 md:p-8">
        <div className="max-w-3xl mx-auto">
          <Link to="/" className="inline-flex items-center gap-2 text-gray-700 hover:text-blue-600 font-medium mb-6">
            <ArrowLeft className="w-5 h-5" />
            <span>Kembali ke Jelajah Ruang</span>
          </Link>
          <div className="bg-white rounded-3xl p-8 border border-red-100 shadow-sm text-center">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
            <h2 className="text-lg font-bold text-gray-900 mb-1">Ruangan Tidak Dapat Dimuat</h2>
            <p className="text-sm text-gray-500 mb-5">{error || 'Data ruangan tidak ditemukan.'}</p>
            <button
              onClick={fetchRoomDetail}
              className="px-5 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition"
            >
              Coba Lagi
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeCount = Number(room.active_count) || 0;
  const capacity = Number(room.capacity) || 1;
  const occupancyPct = Math.min(100, Math.round((activeCount / capacity) * 100));
  const emptyPct = Math.max(0, 100 - occupancyPct);
  const crowdBadge = getCrowdBadge(occupancyPct);
  const facilities = Array.isArray(room.facilities) ? room.facilities : [];
  const activeUsers = Array.isArray(room.active_users) ? room.active_users : [];
  const friendsInRoom = activeUsers.filter((u) => u.is_friend);
  const displayedUsers = activeTab === 'friends' ? friendsInRoom : activeUsers;

  return (
    <div className="bg-gray-50 min-h-screen pb-24 md:pb-8">
      <div className="p-4 md:px-8 md:py-4 bg-white/80 backdrop-blur-md sticky top-0 md:static z-20">
        <Link to="/" className="flex items-center gap-2 text-gray-700 hover:text-blue-600 w-fit font-medium">
          <ArrowLeft className="w-5 h-5" />
          <span className="md:hidden">Detail Ruangan</span>
          <span className="hidden md:inline">Kembali ke Jelajah ruang</span>
        </Link>
      </div>

      <div className="max-w-5xl mx-auto px-4 md:px-8">
        <div className="relative bg-white rounded-3xl overflow-hidden shadow-sm border border-gray-100 mb-6">
          <div className="h-48 md:h-72 bg-gray-300 relative">
            <img
              src={room.image_url || FALLBACK_IMAGE}
              onError={(e) => {
                e.currentTarget.src = FALLBACK_IMAGE;
              }}
              alt={room.room_name}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-linear-to-t from-black/80 to-transparent"></div>

            <div className="absolute bottom-4 left-4 right-4 md:bottom-8 md:left-8 text-white">
              <div className="flex items-center gap-1.5 text-xs font-bold text-green-400 mb-2 uppercase tracking-wide">
                <CheckCircle className="w-4 h-4" />
                {room.status === 'available' ? 'RUANG BELAJAR TERSEDIA' : `STATUS: ${room.status}`}
              </div>
              <h1 className="text-2xl md:text-4xl font-bold mb-1">{room.room_name}</h1>
              <p className="text-sm text-gray-200 flex items-center gap-1.5 flex-wrap">
                <MapPin className="w-4 h-4 shrink-0" />
                <span>Kampus ITS • Radius Check-in {room.radius_tolerance || 20}m</span>
              </p>
            </div>
          </div>

          <div className="p-4 md:p-6 bg-white flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex-1">
              <div className="flex justify-between items-end mb-2">
                <div className="text-2xl font-black text-gray-900">
                  {activeCount}{' '}
                  <span className="text-sm text-gray-500 font-medium">/ {capacity} Kursi Terisi</span>
                </div>
                <div className="text-xs font-bold text-green-600">{emptyPct}% Kosong</div>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
                <div
                  className={`h-2.5 rounded-full transition-all duration-500 ${
                    occupancyPct >= 90 ? 'bg-red-500' : occupancyPct >= 70 ? 'bg-orange-500' : 'bg-blue-600'
                  }`}
                  style={{ width: `${occupancyPct}%` }}
                ></div>
              </div>
            </div>
            <div
              className={`px-4 py-2 rounded-xl border text-sm font-semibold flex items-center gap-2 w-fit ${crowdBadge.className}`}
            >
              {crowdBadge.label}
              <span className="text-xs font-normal text-gray-600 hidden md:inline">• {crowdBadge.desc}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 space-y-6">
            {/* Kartu Fasilitas */}
            <div className="bg-white p-4 md:p-6 rounded-3xl shadow-sm border border-gray-100">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-bold text-gray-900">Fasilitas Ruangan</h2>
                <span className="text-sm font-bold text-blue-600">{facilities.length} Tersedia</span>
              </div>

              {facilities.length === 0 ? (
                <p className="text-sm text-gray-500 bg-gray-50 rounded-2xl p-4 border border-gray-100">
                  Belum ada data fasilitas yang ditambahkan untuk ruangan ini.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {facilities.map((facility, idx) => {
                    const { icon: IconComp, bg } = getFacilityMeta(facility);
                    return (
                      <div key={idx} className="p-3 border border-gray-100 rounded-2xl flex gap-3 items-center">
                        <div className={`p-2 rounded-xl ${bg}`}>
                          <IconComp className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="font-bold text-sm text-gray-900">{facility}</p>
                          <p className="text-[11px] text-gray-500">Tersedia</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Daftar Orang yang Sedang di Ruangan */}
            <div className="bg-white p-4 md:p-6 rounded-3xl shadow-sm border border-gray-100">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-gray-900">Sedang di Ruangan</h2>
                  <span className="bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                    Live
                  </span>
                </div>
                <button
                  onClick={fetchRoomDetail}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Segarkan
                </button>
              </div>

              <div className="flex gap-2 mb-4 border-b border-gray-100 pb-4 overflow-x-auto">
                <button
                  onClick={() => setActiveTab('all')}
                  className={`text-sm font-semibold px-4 py-1.5 rounded-full shrink-0 transition ${
                    activeTab === 'all'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  Semua ({activeUsers.length})
                </button>
                <button
                  onClick={() => setActiveTab('friends')}
                  className={`text-sm font-semibold px-4 py-1.5 rounded-full shrink-0 transition ${
                    activeTab === 'friends'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  Teman Kamu ({friendsInRoom.length})
                </button>
              </div>

              {displayedUsers.length === 0 ? (
                <div className="text-center py-8 bg-gray-50 rounded-2xl border border-gray-100">
                  <Users className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-gray-600">
                    {activeTab === 'friends'
                      ? 'Belum ada temanmu yang sedang check-in di ruangan ini.'
                      : 'Belum ada pengguna yang sedang check-in di ruangan ini.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {displayedUsers.map((person) => (
                    <div
                      key={person.session_id}
                      className="flex items-center justify-between p-3 border border-gray-100 rounded-2xl"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(person.name)}`}
                          alt={person.name}
                          className="w-10 h-10 rounded-full bg-blue-50"
                        />
                        <div>
                          <p className="font-bold text-sm text-gray-900 flex items-center gap-1.5 flex-wrap">
                            <span>{person.name}</span>
                            {person.is_me && (
                              <span className="bg-blue-100 text-blue-700 text-[10px] px-1.5 py-0.5 rounded font-semibold">
                                Kamu
                              </span>
                            )}
                            {person.is_friend && (
                              <span className="bg-green-100 text-green-700 text-[10px] px-1.5 py-0.5 rounded font-semibold">
                                Teman
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-gray-500 flex items-center gap-1.5">
                            <span>{person.role}</span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" /> Check-in {formatCheckInTime(person.check_in_time)}
                            </span>
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Kartu Aksi Kanan */}
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 sticky top-24">
              {actionMessage.text && (
                <div
                  className={`p-3 rounded-xl mb-4 text-xs font-medium border ${
                    actionMessage.type === 'success'
                      ? 'bg-green-50 text-green-700 border-green-100'
                      : 'bg-red-50 text-red-600 border-red-100'
                  }`}
                >
                  {actionMessage.text}
                </div>
              )}

              {room.current_user_session ? (
                <>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-green-700 bg-green-50 px-3 py-1 rounded-full mb-3">
                    <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                    Sesi Aktif Sejak {formatCheckInTime(room.current_user_session.check_in_time)}
                  </div>
                  <h3 className="font-bold text-gray-900 mb-2">Kamu sedang di ruangan ini</h3>
                  <p className="text-sm text-gray-500 mb-6">
                    Jangan lupa akhiri sesi saat kamu meninggalkan ruangan agar status kapasitas tetap akurat.
                  </p>
                  <button
                    onClick={handleCheckout}
                    disabled={checkoutLoading}
                    className="w-full bg-red-600 text-white font-bold py-3 rounded-xl hover:bg-red-700 disabled:opacity-60 transition flex justify-center items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    {checkoutLoading ? 'Memproses...' : 'Check-out / Keluar Ruangan'}
                  </button>
                </>
              ) : (
                <>
                  <h3 className="font-bold text-gray-900 mb-2">Siap mulai belajar?</h3>
                  <p className="text-sm text-gray-500 mb-6">
                    Datang ke ruangan ini, aktifkan GPS (radius maks. {room.radius_tolerance || 20}m), lalu pindai QR Code untuk check-in.
                  </p>
                  <Link
                    to="/scan"
                    className="w-full bg-blue-600 text-white font-bold py-3 rounded-xl hover:bg-blue-700 transition flex justify-center items-center gap-2"
                  >
                    <QrCode className="w-4 h-4" />
                    Check-in (Scan QR)
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
