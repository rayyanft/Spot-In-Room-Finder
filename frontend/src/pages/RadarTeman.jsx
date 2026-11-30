import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Search,
  UserPlus,
  UserCheck,
  UserMinus,
  Check,
  X,
  MapPin,
  Clock,
  RefreshCw,
  Bell,
  ArrowRight,
  Radio,
} from 'lucide-react';

function formatTime(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function RadarTeman() {
  const [activeTab, setActiveTab] = useState('radar'); // 'radar' | 'requests' | 'search'
  const [friends, setFriends] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [outgoing, setOutgoing] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);

  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [busyId, setBusyId] = useState(null);

  const storedUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user'));
    } catch {
      return null;
    }
  })();

  const showFeedback = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((prev) => (prev.text === text ? { type: '', text: '' } : prev));
    }, 4000);
  };

  const fetchRadar = useCallback(
    async (silent = false) => {
      if (!storedUser?.id) {
        setLoading(false);
        return;
      }
      if (!silent) setRefreshing(true);
      try {
        const res = await fetch(`http://localhost:5000/api/friends/radar/${storedUser.id}`);
        const data = await res.json();
        if (res.ok) {
          setFriends(data.friends || []);
          setIncoming(data.incoming_requests || []);
          setOutgoing(data.outgoing_requests || []);
        } else {
          showFeedback('error', data.error || 'Gagal memuat Radar Teman.');
        }
      } catch {
        showFeedback('error', 'Gagal terhubung ke server.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [storedUser?.id]
  );

  const fetchSearchUsers = useCallback(
    async (queryText = '') => {
      if (!storedUser?.id) return;
      setSearchLoading(true);
      try {
        const params = new URLSearchParams({
          q: queryText,
          user_id: storedUser.id,
        });
        const res = await fetch(`http://localhost:5000/api/users/search?${params.toString()}`);
        const data = await res.json();
        if (res.ok) {
          setSearchResults(data.users || []);
        }
      } catch {
        showFeedback('error', 'Gagal mencari pengguna.');
      } finally {
        setSearchLoading(false);
      }
    },
    [storedUser?.id]
  );

  useEffect(() => {
    let cancelled = false;

    const loadSilent = async () => {
      if (!storedUser?.id) {
        if (!cancelled) setLoading(false);
        return;
      }
      try {
        const res = await fetch(`http://localhost:5000/api/friends/radar/${storedUser.id}`);
        const data = await res.json();
        if (!cancelled) {
          if (res.ok) {
            setFriends(data.friends || []);
            setIncoming(data.incoming_requests || []);
            setOutgoing(data.outgoing_requests || []);
          } else {
            showFeedback('error', data.error || 'Gagal memuat Radar Teman.');
          }
        }
      } catch {
        if (!cancelled) showFeedback('error', 'Gagal terhubung ke server.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadSilent();
    const interval = setInterval(loadSilent, 30000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [storedUser?.id]);

  useEffect(() => {
    if (activeTab === 'search') {
      const timer = setTimeout(() => {
        fetchSearchUsers(searchQuery);
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [activeTab, searchQuery, fetchSearchUsers]);

  const handleSendRequest = async (targetUserId) => {
    if (!storedUser?.id) return;
    setBusyId(targetUserId);
    try {
      const res = await fetch('http://localhost:5000/api/friends/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: storedUser.id, target_user_id: targetUserId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showFeedback('error', data.error || 'Gagal mengirim permintaan.');
      } else {
        showFeedback('success', data.pesan || 'Permintaan pertemanan terkirim!');
        await Promise.all([fetchRadar(true), fetchSearchUsers(searchQuery)]);
      }
    } catch {
      showFeedback('error', 'Gagal terhubung ke server.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRespond = async (friendshipId, action) => {
    if (!storedUser?.id) return;
    setBusyId(friendshipId);
    try {
      const res = await fetch('http://localhost:5000/api/friends/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ friendship_id: friendshipId, user_id: storedUser.id, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        showFeedback('error', data.error || 'Gagal memproses permintaan.');
      } else {
        showFeedback('success', data.pesan);
        await fetchRadar(true);
        if (activeTab === 'search') {
          await fetchSearchUsers(searchQuery);
        }
      }
    } catch {
      showFeedback('error', 'Gagal terhubung ke server.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveFriendship = async (friendshipId, label = 'Pertemanan dihapus.') => {
    if (!storedUser?.id) return;
    setBusyId(friendshipId);
    try {
      const res = await fetch(
        `http://localhost:5000/api/friends/${friendshipId}?user_id=${encodeURIComponent(storedUser.id)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (!res.ok) {
        showFeedback('error', data.error || 'Gagal menghapus data pertemanan.');
      } else {
        showFeedback('success', label);
        await fetchRadar(true);
        if (activeTab === 'search') {
          await fetchSearchUsers(searchQuery);
        }
      }
    } catch {
      showFeedback('error', 'Gagal terhubung ke server.');
    } finally {
      setBusyId(null);
    }
  };

  const onlineFriendsCount = friends.filter((f) => f.is_online_in_room).length;

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 pb-24 md:pb-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full mb-2">
              <Radio className="w-3.5 h-3.5" /> RADAR LIVE
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Radar Teman</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Lihat teman yang sedang check-in di kampus dan kelola daftar pertemananmu.
            </p>
          </div>
          <button
            onClick={() => fetchRadar(false)}
            disabled={refreshing}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 text-sm font-semibold rounded-xl hover:bg-gray-50 hover:text-blue-600 transition cursor-pointer w-fit"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            Segarkan
          </button>
        </div>

        {/* Ringkasan Statistik */}
        <div className="grid grid-cols-3 gap-3 md:gap-4">
          <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
            <p className="text-xs text-gray-500 font-medium">Sedang di Ruangan</p>
            <p className="text-2xl font-black text-green-600 mt-1">{onlineFriendsCount}</p>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
            <p className="text-xs text-gray-500 font-medium">Total Teman</p>
            <p className="text-2xl font-black text-gray-900 mt-1">{friends.length}</p>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
            <p className="text-xs text-gray-500 font-medium">Permintaan Masuk</p>
            <p className="text-2xl font-black text-blue-600 mt-1">{incoming.length}</p>
          </div>
        </div>

        {/* Feedback Toast */}
        {feedback.text && (
          <div
            className={`p-3.5 rounded-2xl text-sm font-medium border ${
              feedback.type === 'success'
                ? 'bg-green-50 text-green-700 border-green-200'
                : 'bg-red-50 text-red-600 border-red-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Navigasi Tab */}
        <div className="bg-white p-1.5 rounded-2xl border border-gray-100 shadow-sm grid grid-cols-3 gap-1.5">
          <button
            onClick={() => setActiveTab('radar')}
            className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === 'radar'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Teman ({friends.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('requests')}
            className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === 'requests'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            <Bell className="w-4 h-4" />
            <span>Permintaan</span>
            {incoming.length > 0 && (
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                  activeTab === 'requests' ? 'bg-white text-blue-600' : 'bg-red-500 text-white'
                }`}
              >
                {incoming.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('search')}
            className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === 'search'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>Cari Teman</span>
          </button>
        </div>

        {/* ================= TAB 1: RADAR LIVE TEMAN ================= */}
        {activeTab === 'radar' && (
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5 md:p-6">
            {loading ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              </div>
            ) : friends.length === 0 ? (
              <div className="text-center py-12">
                <Users className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <h3 className="font-bold text-gray-900 mb-1">Belum Ada Teman</h3>
                <p className="text-sm text-gray-500 mb-5 max-w-sm mx-auto">
                  Tambahkan teman kampusmu supaya kamu bisa langsung tahu mereka sedang belajar di ruangan mana.
                </p>
                <button
                  onClick={() => setActiveTab('search')}
                  className="px-5 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition inline-flex items-center gap-2 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" /> Cari Teman Sekarang
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {friends.map((friend) => (
                  <div
                    key={friend.friendship_id}
                    className={`p-4 rounded-2xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      friend.is_online_in_room
                        ? 'border-green-200 bg-green-50/40'
                        : 'border-gray-100 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="relative shrink-0">
                        <img
                          src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(friend.name)}`}
                          alt={friend.name}
                          className="w-12 h-12 rounded-full bg-blue-50 border border-gray-100"
                        />
                        <span
                          className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-white ${
                            friend.is_online_in_room ? 'bg-green-500' : 'bg-gray-300'
                          }`}
                        />
                      </div>
                      <div>
                        <p className="font-bold text-gray-900 text-sm md:text-base">{friend.name}</p>
                        <p className="text-xs text-gray-500">{friend.email || friend.role}</p>

                        {friend.is_online_in_room && friend.current_room ? (
                          <div className="mt-1.5 inline-flex items-center gap-2 flex-wrap">
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-100 px-2.5 py-0.5 rounded-full">
                              <MapPin className="w-3 h-3" />
                              {friend.current_room.room_name}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-gray-500">
                              <Clock className="w-3 h-3" />
                              Sejak {formatTime(friend.current_room.check_in_time)}
                            </span>
                          </div>
                        ) : (
                          <p className="text-xs text-gray-400 mt-1">Sedang tidak check-in di ruangan</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      {friend.is_online_in_room && friend.current_room && (
                        <Link
                          to={`/room/${friend.current_room.room_id}`}
                          className="px-3.5 py-2 bg-blue-600 text-white text-xs font-bold rounded-xl hover:bg-blue-700 transition inline-flex items-center gap-1.5"
                        >
                          Lihat Ruang <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      )}
                      <button
                        onClick={() =>
                          handleRemoveFriendship(
                            friend.friendship_id,
                            `${friend.name} dihapus dari daftar teman.`
                          )
                        }
                        disabled={busyId === friend.friendship_id}
                        title="Hapus teman"
                        className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition cursor-pointer"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 2: PERMINTAAN PERTEMANAN ================= */}
        {activeTab === 'requests' && (
          <div className="space-y-6">
            {/* Permintaan Masuk */}
            <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5 md:p-6">
              <h2 className="text-base font-bold text-gray-900 mb-4">
                Permintaan Masuk ({incoming.length})
              </h2>
              {incoming.length === 0 ? (
                <p className="text-sm text-gray-500 bg-gray-50 rounded-2xl p-4 text-center">
                  Tidak ada permintaan pertemanan masuk saat ini.
                </p>
              ) : (
                <div className="space-y-3">
                  {incoming.map((req) => (
                    <div
                      key={req.friendship_id}
                      className="p-4 border border-gray-100 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(req.name)}`}
                          alt={req.name}
                          className="w-10 h-10 rounded-full bg-blue-50"
                        />
                        <div>
                          <p className="font-bold text-sm text-gray-900">{req.name}</p>
                          <p className="text-xs text-gray-500">{req.email || req.role}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 self-end sm:self-center">
                        <button
                          onClick={() => handleRespond(req.friendship_id, 'accept')}
                          disabled={busyId === req.friendship_id}
                          className="px-3.5 py-2 bg-blue-600 text-white text-xs font-bold rounded-xl hover:bg-blue-700 disabled:opacity-60 transition inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Terima
                        </button>
                        <button
                          onClick={() => handleRespond(req.friendship_id, 'reject')}
                          disabled={busyId === req.friendship_id}
                          className="px-3.5 py-2 bg-gray-100 text-gray-700 text-xs font-bold rounded-xl hover:bg-red-50 hover:text-red-600 disabled:opacity-60 transition inline-flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" /> Tolak
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Permintaan Keluar */}
            <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5 md:p-6">
              <h2 className="text-base font-bold text-gray-900 mb-4">
                Permintaan Terkirim ({outgoing.length})
              </h2>
              {outgoing.length === 0 ? (
                <p className="text-sm text-gray-500 bg-gray-50 rounded-2xl p-4 text-center">
                  Belum ada permintaan pertemanan yang sedang menunggu konfirmasi.
                </p>
              ) : (
                <div className="space-y-3">
                  {outgoing.map((req) => (
                    <div
                      key={req.friendship_id}
                      className="p-4 border border-gray-100 rounded-2xl flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(req.name)}`}
                          alt={req.name}
                          className="w-10 h-10 rounded-full bg-gray-100"
                        />
                        <div>
                          <p className="font-bold text-sm text-gray-900">{req.name}</p>
                          <p className="text-xs text-gray-500">{req.email || req.role}</p>
                        </div>
                      </div>
                      <button
                        onClick={() =>
                          handleRemoveFriendship(
                            req.friendship_id,
                            `Permintaan ke ${req.name} dibatalkan.`
                          )
                        }
                        disabled={busyId === req.friendship_id}
                        className="px-3 py-1.5 bg-gray-100 text-gray-600 text-xs font-semibold rounded-xl hover:bg-red-50 hover:text-red-600 transition cursor-pointer"
                      >
                        Batalkan
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= TAB 3: CARI TEMAN ================= */}
        {activeTab === 'search' && (
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5 md:p-6 space-y-5">
            <div className="relative">
              <Search className="absolute left-4 top-3.5 text-gray-400 w-5 h-5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari teman berdasarkan nama atau email kampus..."
                className="w-full bg-gray-50 py-3 pl-12 pr-4 rounded-xl border border-gray-200 focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none text-sm transition"
              />
            </div>

            {searchLoading ? (
              <div className="flex justify-center py-8">
                <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-blue-600"></div>
              </div>
            ) : searchResults.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-8 bg-gray-50 rounded-2xl">
                Tidak ada mahasiswa lain yang cocok dengan pencarianmu.
              </p>
            ) : (
              <div className="space-y-3">
                {searchResults.map((user) => (
                  <div
                    key={user.user_id}
                    className="p-4 border border-gray-100 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user.name)}`}
                        alt={user.name}
                        className="w-10 h-10 rounded-full bg-blue-50"
                      />
                      <div>
                        <p className="font-bold text-sm text-gray-900">{user.name}</p>
                        <p className="text-xs text-gray-500">{user.email || user.role}</p>
                      </div>
                    </div>

                    <div className="self-end sm:self-center">
                      {user.friendship_status === 'accepted' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-green-700 bg-green-50 px-3 py-1.5 rounded-xl border border-green-100">
                          <UserCheck className="w-3.5 h-3.5" /> Berteman
                        </span>
                      ) : user.friendship_status === 'pending_sent' ? (
                        <button
                          onClick={() =>
                            handleRemoveFriendship(
                              user.friendship_id,
                              `Permintaan ke ${user.name} dibatalkan.`
                            )
                          }
                          disabled={busyId === user.friendship_id}
                          className="px-3.5 py-2 bg-gray-100 text-gray-600 text-xs font-semibold rounded-xl hover:bg-red-50 hover:text-red-600 transition cursor-pointer"
                        >
                          Menunggu (Batalkan)
                        </button>
                      ) : user.friendship_status === 'pending_received' ? (
                        <button
                          onClick={() => handleRespond(user.friendship_id, 'accept')}
                          disabled={busyId === user.friendship_id}
                          className="px-3.5 py-2 bg-green-600 text-white text-xs font-bold rounded-xl hover:bg-green-700 transition inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Terima Permintaan
                        </button>
                      ) : (
                        <button
                          onClick={() => handleSendRequest(user.user_id)}
                          disabled={busyId === user.user_id}
                          className="px-3.5 py-2 bg-blue-600 text-white text-xs font-bold rounded-xl hover:bg-blue-700 disabled:opacity-60 transition inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" /> Tambah Teman
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
