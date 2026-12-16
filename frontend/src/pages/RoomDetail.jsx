import { useState, useEffect, useCallback } from 'react';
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
  UserPlus,
  UserCheck,
  Check,
  EyeOff,
  Lock,
} from 'lucide-react';
import {
  apiFetch,
  FALLBACK_ROOM_IMAGE,
  getOccupancyMeta,
  formatTimeId,
  makeAvatarUrl,
} from '../lib/spotInHelpers';

const FACILITY_ICONS = [
  { match: /wifi|eduroam|internet/i, icon: Wifi, color: 'bg-green-50 text-green-600' },
  { match: /ac|sejuk|dingin|suhu/i, icon: Wind, color: 'bg-blue-50 text-blue-600' },
  { match: /stopkontak|listrik|colokan|charger/i, icon: BatteryCharging, color: 'bg-amber-50 text-amber-600' },
  { match: /air|dispenser|minum/i, icon: Droplets, color: 'bg-cyan-50 text-cyan-600' },
];

function getFacilityVisual(label) {
  const found = FACILITY_ICONS.find((entry) => entry.match.test(label));
  return found || { icon: Sparkles, color: 'bg-indigo-50 text-indigo-600' };
}

export default function RoomDetail() {
  const { id } = useParams();
  const [room, setRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'friends'
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [friendBusyId, setFriendBusyId] = useState(null);
  const [actionMessage, setActionMessage] = useState({ type: '', text: '' });

  const fetchRoomDetail = useCallback(async () => {
    try {
      setError('');
      const { response, data } = await apiFetch(`/api/rooms/${id}`);

      if (!response.ok) {
        setError(data.error || 'Gagal memuat detail ruangan.');
        setRoom(null);
      } else {
        setRoom(data);
      }
    } catch {
      setError('Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    apiFetch(`/api/rooms/${id}`)
      .then(({ response, data }) => {
        if (cancelled) return;
        if (!response.ok) {
          setError(data.error || 'Gagal memuat detail ruangan.');
          setRoom(null);
        } else {
          setError('');
          setRoom(data);
        }
      })
      .catch(() => {
        if (!cancelled) setError('Gagal terhubung ke server.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const interval = setInterval(() => {
      if (!cancelled) fetchRoomDetail();
    }, 30000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [id, fetchRoomDetail]);

  const handleCheckout = async () => {
    if (!room?.current_user_session) return;
    setCheckoutLoading(true);
    setActionMessage({ type: '', text: '' });

    try {
      const { response, data } = await apiFetch('/api/checkout', {
        method: 'POST',
        body: JSON.stringify({
          session_id: room.current_user_session.session_id,
          reason: 'manual',
        }),
      });
      if (!response.ok) {
        setActionMessage({ type: 'error', text: data.error || 'Gagal melakukan check-out.' });
      } else {
        setActionMessage({ type: 'success', text: data.pesan || 'Berhasil check-out.' });
        window.dispatchEvent(new Event('spotin-session-updated'));
        await fetchRoomDetail();
      }
    } catch {
      setActionMessage({ type: 'error', text: 'Gagal terhubung ke server.' });
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleAddFriend = async (targetUserId) => {
    setFriendBusyId(targetUserId);
    try {
      const { response, data } = await apiFetch('/api/friends/request', {
        method: 'POST',
        body: JSON.stringify({ target_user_id: targetUserId }),
      });
      if (!response.ok) {
        setActionMessage({ type: 'error', text: data.error || 'Gagal mengirim permintaan teman.' });
      } else {
        setActionMessage({ type: 'success', text: data.pesan || 'Permintaan teman dikirim!' });
        window.dispatchEvent(new Event('spotin-friends-updated'));
        await fetchRoomDetail();
      }
    } catch {
      setActionMessage({ type: 'error', text: 'Gagal terhubung ke server.' });
    } finally {
      setFriendBusyId(null);
    }
  };

  const handleAcceptFriend = async (friendshipId) => {
    setFriendBusyId(friendshipId);
    try {
      const { response, data } = await apiFetch('/api/friends/respond', {
        method: 'POST',
        body: JSON.stringify({ friendship_id: friendshipId, action: 'accept' }),
      });
      if (!response.ok) {
        setActionMessage({ type: 'error', text: data.error || 'Gagal menerima pertemanan.' });
      } else {
        setActionMessage({ type: 'success', text: data.pesan || 'Pertemanan diterima!' });
        window.dispatchEvent(new Event('spotin-friends-updated'));
        await fetchRoomDetail();
      }
    } catch {
      setActionMessage({ type: 'error', text: 'Gagal terhubung ke server.' });
    } finally {
      setFriendBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="bg-gray-50 min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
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
          <div className="bg-white rounded-3xl p-8 border border-red-100 shadow-xs text-center">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
            <h2 className="text-lg font-bold text-gray-900 mb-1">Ruangan Tidak Dapat Dimuat</h2>
            <p className="text-sm text-gray-500 mb-5">{error || 'Data ruangan tidak ditemukan.'}</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                fetchRoomDetail();
              }}
              className="px-5 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition cursor-pointer"
            >
              Coba Lagi
            </button>
          </div>
        </div>
      </div>
    );
  }

  const occupancy = getOccupancyMeta(
    room.occupied_count ?? room.active_count,
    room.capacity,
    room.status
  );
  const facilities = Array.isArray(room.facilities) ? room.facilities : [];
  const activeUsers = Array.isArray(room.active_users) ? room.active_users : [];
  const friendsInRoom = activeUsers.filter((u) => u.is_friend);
  const displayedUsers = activeTab === 'friends' ? friendsInRoom : activeUsers;
  const hiddenCount = Number(room.hidden_users_count) || 0;
  const isAvailable = room.status === 'available';
  const isFull = occupancy.remaining <= 0 && isAvailable;

  return (
    <div className="bg-gray-50 min-h-screen pb-24 md:pb-8">
      <div className="p-4 md:px-8 md:py-4 bg-white/80 backdrop-blur-md">
        <Link to="/" className="flex items-center gap-2 text-gray-700 hover:text-blue-600 w-fit font-medium text-sm">
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Jelajah Ruang</span>
        </Link>
      </div>

      <div className="max-w-5xl mx-auto px-4 md:px-8">
        <div className="relative bg-white rounded-3xl overflow-hidden shadow-xs border border-gray-100 mb-6">
          <div className="h-48 md:h-72 bg-gray-300 relative">
            <img
              src={room.image_url || FALLBACK_ROOM_IMAGE}
              onError={(e) => {
                e.currentTarget.src = FALLBACK_ROOM_IMAGE;
              }}
              alt={room.room_name}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-linear-to-t from-black/80 to-transparent" />

            <div className="absolute bottom-4 left-4 right-4 md:bottom-8 md:left-8 text-white">
              <div
                className={`flex items-center gap-1.5 text-xs font-bold mb-2 uppercase tracking-wide ${
                  isAvailable ? 'text-green-400' : 'text-amber-300'
                }`}
              >
                {isAvailable ? <CheckCircle className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                {isAvailable ? 'RUANG BELAJAR TERSEDIA' : 'DITUTUP SEMENTARA / DIPAKAI KELAS'}
              </div>
              <h1 className="text-2xl md:text-4xl font-bold mb-1">{room.room_name}</h1>
              <p className="text-sm text-gray-200 flex items-center gap-1.5 flex-wrap">
                <MapPin className="w-4 h-4 shrink-0" />
                <span>Departemen Teknik Komputer ITS • Radius Check-in {room.radius_tolerance || 20}m</span>
              </p>
            </div>
          </div>

          <div className="p-4 md:p-6 bg-white flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex-1">
              <div className="flex justify-between items-end mb-2">
                <div className="text-2xl font-black text-gray-900">
                  {occupancy.occupied}{' '}
                  <span className="text-sm text-gray-500 font-medium">
                    / {occupancy.capacity} Kursi Terisi
                  </span>
                </div>
                <div className={`text-xs font-bold ${isAvailable ? 'text-green-600' : 'text-gray-500'}`}>
                  {isAvailable
                    ? `${occupancy.availablePercent}% Kosong (${occupancy.remaining} kursi)`
                    : 'Tidak menerima check-in baru'}
                </div>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className={`${occupancy.barClass} h-2 rounded-full transition-all duration-300`}
                  style={{ width: `${occupancy.percentage}%` }}
                />
              </div>
            </div>
            <div
              className={`px-4 py-2 rounded-xl border text-sm font-semibold flex items-center gap-2 w-fit ${occupancy.badgeClass}`}
            >
              <span>Status: {occupancy.label}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 space-y-6">
            {/* Kartu Fasilitas */}
            <div className="bg-white p-4 md:p-6 rounded-3xl shadow-xs border border-gray-100">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-bold text-gray-900">Fasilitas Ruangan</h2>
                <span className="text-sm font-bold text-blue-600">{facilities.length} Tersedia</span>
              </div>

              {facilities.length === 0 ? (
                <p className="text-sm text-gray-500 py-2">
                  Belum ada daftar fasilitas khusus yang tercatat untuk ruangan ini.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {facilities.map((facility, idx) => {
                    const visual = getFacilityVisual(facility);
                    const Icon = visual.icon;
                    return (
                      <div
                        key={`${facility}-${idx}`}
                        className="p-3 border border-gray-100 rounded-2xl flex gap-3 items-center"
                      >
                        <div className={`p-2 rounded-xl ${visual.color}`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <p className="font-bold text-sm text-gray-900">{facility}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Daftar Pengguna Aktif */}
            <div className="bg-white p-4 md:p-6 rounded-3xl shadow-xs border border-gray-100">
              <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-gray-900">Sedang di Ruangan</h2>
                  <span className="bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                    Live
                  </span>
                </div>
                {hiddenCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs text-gray-500 bg-gray-100 px-2.5 py-1 rounded-full">
                    <EyeOff className="w-3.5 h-3.5" />
                    +{hiddenCount} mahasiswa mode fokus privat
                  </span>
                )}
              </div>

              <div className="flex gap-2 mb-4 border-b border-gray-100 pb-4 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('all')}
                  className={`text-sm font-semibold px-4 py-1.5 rounded-full shrink-0 transition cursor-pointer ${
                    activeTab === 'all'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  Terlihat ({activeUsers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('friends')}
                  className={`text-sm font-semibold px-4 py-1.5 rounded-full shrink-0 transition cursor-pointer ${
                    activeTab === 'friends'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  Teman Kamu ({friendsInRoom.length})
                </button>
              </div>

              {displayedUsers.length === 0 ? (
                <div className="text-center py-6 text-sm text-gray-500 flex flex-col items-center gap-2">
                  <Users className="w-6 h-6 text-gray-300" />
                  <span>
                    {activeTab === 'friends'
                      ? 'Belum ada temanmu yang sedang check-in di ruangan ini.'
                      : hiddenCount > 0
                        ? `Ada ${hiddenCount} mahasiswa sedang belajar dalam mode fokus privat.`
                        : 'Belum ada pengguna yang sedang check-in di ruangan ini.'}
                  </span>
                </div>
              ) : (
                <div className="space-y-3">
                  {displayedUsers.map((person) => (
                    <div
                      key={person.session_id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 border border-gray-100 rounded-2xl"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={makeAvatarUrl(person.name)}
                          alt={person.name}
                          className="w-10 h-10 rounded-full bg-blue-50 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-gray-900 flex items-center gap-1.5 flex-wrap">
                            <span className="truncate">{person.name}</span>
                            {person.is_me && (
                              <span className="bg-blue-100 text-blue-700 text-[10px] px-1.5 py-0.5 rounded font-semibold">
                                Kamu
                              </span>
                            )}
                            {person.is_me && !person.is_visible && (
                              <span className="bg-gray-100 text-gray-600 text-[10px] px-1.5 py-0.5 rounded font-semibold inline-flex items-center gap-0.5">
                                <EyeOff className="w-2.5 h-2.5" /> Privat
                              </span>
                            )}
                            {person.is_friend && (
                              <span className="bg-green-100 text-green-700 text-[10px] px-1.5 py-0.5 rounded font-semibold">
                                Teman
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-gray-500 flex items-center gap-1.5 flex-wrap">
                            <span>{person.role}</span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" /> Sejak {formatTimeId(person.check_in_time)}
                            </span>
                          </p>
                        </div>
                      </div>

                      {!person.is_me && (
                        <div className="self-end sm:self-center shrink-0">
                          {person.friendship_status === 'accepted' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-50 px-2.5 py-1 rounded-lg">
                              <UserCheck className="w-3.5 h-3.5" /> Berteman
                            </span>
                          ) : person.friendship_status === 'pending_sent' ? (
                            <span className="text-xs font-semibold text-gray-500 bg-gray-100 px-2.5 py-1 rounded-lg">
                              Menunggu Konfirmasi
                            </span>
                          ) : person.friendship_status === 'pending_received' ? (
                            <button
                              type="button"
                              onClick={() => handleAcceptFriend(person.friendship_id)}
                              disabled={friendBusyId === person.friendship_id}
                              className="inline-flex items-center gap-1 text-xs font-bold text-white bg-green-600 hover:bg-green-700 px-3 py-1.5 rounded-xl transition cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> Terima Teman
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAddFriend(person.user_id)}
                              disabled={friendBusyId === person.user_id}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-xl transition cursor-pointer"
                            >
                              <UserPlus className="w-3.5 h-3.5" /> Tambah Teman
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Kartu Aksi Kanan */}
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-3xl shadow-xs border border-gray-100 sticky top-24">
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
                    <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                    Sesi Aktif Sejak {formatTimeId(room.current_user_session.check_in_time)}
                  </div>
                  <h3 className="font-bold text-gray-900 mb-2">Kamu sedang di ruangan ini</h3>
                  <p className="text-sm text-gray-500 mb-6">
                    Jangan lupa check-out saat meninggalkan ruangan agar teman-teman lain tahu kursi sudah kosong.
                  </p>
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={handleCheckout}
                      disabled={checkoutLoading}
                      className="w-full bg-red-600 text-white font-bold py-3 rounded-xl hover:bg-red-700 disabled:opacity-60 transition flex justify-center items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      {checkoutLoading ? 'Memproses...' : 'Check-out / Keluar Ruangan'}
                    </button>
                    <Link
                      to="/sesi"
                      className="w-full bg-gray-100 text-gray-700 font-semibold py-2.5 rounded-xl hover:bg-gray-200 transition flex justify-center items-center gap-2 text-sm"
                    >
                      <Clock className="w-4 h-4" />
                      Lihat Timer Sesi Belajar
                    </Link>
                  </div>
                </>
              ) : !isAvailable ? (
                <>
                  <h3 className="font-bold text-gray-900 mb-2">Ruangan Ditutup Sementara</h3>
                  <p className="text-sm text-gray-500 mb-4">
                    Ruangan ini sedang digunakan untuk perkuliahan, praktikum, atau rapat internal sehingga belum bisa check-in.
                  </p>
                  <Link
                    to="/"
                    className="w-full bg-gray-100 text-gray-700 font-semibold py-3 rounded-xl hover:bg-gray-200 transition flex justify-center items-center gap-2 text-sm"
                  >
                    Cari Ruangan Lain
                  </Link>
                </>
              ) : isFull ? (
                <>
                  <h3 className="font-bold text-gray-900 mb-2">Kapasitas Penuh</h3>
                  <p className="text-sm text-gray-500 mb-4">
                    Seluruh kursi di {room.room_name} sedang terisi penuh saat ini. Coba cek ruangan lain yang masih lega.
                  </p>
                  <Link
                    to="/"
                    className="w-full bg-gray-100 text-gray-700 font-semibold py-3 rounded-xl hover:bg-gray-200 transition flex justify-center items-center gap-2 text-sm"
                  >
                    Cari Ruangan Lain
                  </Link>
                </>
              ) : (
                <>
                  <h3 className="font-bold text-gray-900 mb-2">Siap mulai belajar?</h3>
                  <p className="text-sm text-gray-500 mb-6">
                    Datang langsung ke {room.room_name}, aktifkan GPS perangkat, lalu pindai poster QR Code di ruangan untuk check-in.
                  </p>
                  <Link
                    to={`/scan?roomId=${room.id}`}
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
