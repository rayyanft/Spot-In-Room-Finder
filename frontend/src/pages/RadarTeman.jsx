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
import { buildApiUrl, getStoredUser } from '../lib/spotInHelpers';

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
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);

  const storedUser = getStoredUser();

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
        const res = await fetch(buildApiUrl(`/api/friends/radar/${storedUser.id}`));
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
        const res = await fetch(buildApiUrl(`/api/users/search?${params.toString()}`));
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
        const res = await fetch(buildApiUrl(`/api/friends/radar/${storedUser.id}`));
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
    window.addEventListener('spotin-network-retry', loadSilent);
    window.addEventListener('spotin-api-url-updated', loadSilent);
    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener('spotin-network-retry', loadSilent);
      window.removeEventListener('spotin-api-url-updated', loadSilent);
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
      const res = await fetch(buildApiUrl('/api/friends/request'), {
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
      const res = await fetch(buildApiUrl('/api/friends/respond'), {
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
    setConfirmRemoveId(null);
    try {
      const res = await fetch(
        buildApiUrl(`/api/friends/${friendshipId}?user_id=${encodeURIComponent(storedUser.id)}`),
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
    <div className="min-h-full bg-gray-50 p-4 md:p-8 pb-6 md:pb-8">
      <div className="max-w-5xl mx-auto space-y-5 md:space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full mb-2">
              <Radio className="w-3.5 h-3.5" aria-hidden="true" />
              <span>RADAR LIVE</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Radar Teman</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Lihat teman yang sedang check-in di kampus dan kelola daftar pertemananmu.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fetchRadar(false)}
            disabled={refreshing}
            className="min-h-11 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 text-sm font-semibold rounded-xl hover:bg-gray-50 hover:text-blue-600 active:scale-95 transition w-fit"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Segarkan</span>
          </button>
        </div>

        {/* Ringkasan Statistik */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 md:gap-4">
          <div className="min-w-0 bg-white rounded-2xl p-3 sm:p-4 border border-gray-100 shadow-sm">
            <p className="text-[11px] sm:text-xs text-gray-500 font-medium leading-tight">
              Sedang di Ruangan
            </p>
            <p className="text-xl sm:text-2xl font-black text-green-600 mt-1">
              {onlineFriendsCount}
            </p>
          </div>
          <div className="min-w-0 bg-white rounded-2xl p-3 sm:p-4 border border-gray-100 shadow-sm">
            <p className="text-[11px] sm:text-xs text-gray-500 font-medium leading-tight">
              Total Teman
            </p>
            <p className="text-xl sm:text-2xl font-black text-gray-900 mt-1">{friends.length}</p>
          </div>
          <div className="min-w-0 bg-white rounded-2xl p-3 sm:p-4 border border-gray-100 shadow-sm">
            <p className="text-[11px] sm:text-xs text-gray-500 font-medium leading-tight">
              Permintaan Masuk
            </p>
            <p className="text-xl sm:text-2xl font-black text-blue-600 mt-1">{incoming.length}</p>
          </div>
        </div>

        {/* Feedback Toast */}
        {feedback.text && (
          <div
            role="status"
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
        <div
          role="tablist"
          aria-label="Kategori Radar Teman"
          className="bg-white p-1.5 rounded-2xl border border-gray-100 shadow-sm grid grid-cols-3 gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'radar'}
            onClick={() => setActiveTab('radar')}
            className={`min-h-11 min-w-0 py-2 px-2 sm:px-3 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'radar'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-gray-600 hover:bg-gray-50 active:bg-gray-100'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Teman ({friends.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'requests'}
            onClick={() => setActiveTab('requests')}
            className={`min-h-11 min-w-0 py-2 px-2 sm:px-3 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'requests'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-gray-600 hover:bg-gray-50 active:bg-gray-100'
            }`}
          >
            <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Permintaan</span>
            {incoming.length > 0 && (
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                  activeTab === 'requests' ? 'bg-white text-blue-600' : 'bg-red-500 text-white'
                }`}
              >
                {incoming.length}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'search'}
            onClick={() => setActiveTab('search')}
            className={`min-h-11 min-w-0 py-2 px-2 sm:px-3 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'search'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-gray-600 hover:bg-gray-50 active:bg-gray-100'
            }`}
          >
            <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Cari Teman</span>
          </button>
        </div>

        {/* Tab 1: Radar Live Teman */}
        {activeTab === 'radar' && (
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-4 sm:p-5 md:p-6">
            {loading ? (
              <div className="flex justify-center py-12" role="status">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
              </div>
            ) : friends.length === 0 ? (
              <div className="text-center py-10 sm:py-12">
                <Users className="w-12 h-12 text-gray-300 mx-auto mb-3" aria-hidden="true" />
                <h3 className="font-bold text-gray-900 mb-1">Belum Ada Teman</h3>
                <p className="text-sm text-gray-500 mb-5 max-w-sm mx-auto">
                  Tambahkan teman kampusmu supaya kamu bisa langsung tahu mereka sedang belajar di ruangan mana.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('search')}
                  className="min-h-11 px-5 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 active:scale-95 transition inline-flex items-center gap-2"
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>Cari Teman Sekarang</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {friends.map((friend) => {
                  const isConfirmingRemove = confirmRemoveId === friend.friendship_id;

                  return (
                    <div
                      key={friend.friendship_id}
                      className={`p-4 rounded-2xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                        friend.is_online_in_room
                          ? 'border-green-200 bg-green-50/40'
                          : 'border-gray-100 bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="relative shrink-0">
                          <img
                            src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(friend.name)}`}
                            alt={friend.name}
                            width="48"
                            height="48"
                            loading="lazy"
                            className="w-12 h-12 rounded-full bg-blue-50 border border-gray-100"
                          />
                          <span
                            className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-white ${
                              friend.is_online_in_room ? 'bg-green-500' : 'bg-gray-300'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-gray-900 text-sm md:text-base truncate">
                            {friend.name}
                          </p>
                          <p className="text-xs text-gray-500 truncate">
                            {friend.email || friend.role}
                          </p>

                          {friend.is_online_in_room && friend.current_room ? (
                            <div className="mt-1.5 inline-flex items-center gap-2 flex-wrap">
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-100 px-2.5 py-0.5 rounded-full">
                                <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>{friend.current_room.room_name}</span>
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] text-gray-500">
                                <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>Sejak {formatTime(friend.current_room.check_in_time)}</span>
                              </span>
                            </div>
                          ) : (
                            <p className="text-xs text-gray-500 mt-1">
                              Sedang tidak check-in di ruangan
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center flex-wrap">
                        {friend.is_online_in_room && friend.current_room && (
                          <Link
                            to={`/room/${friend.current_room.room_id}`}
                            className="min-h-11 px-3.5 py-2 bg-blue-600 text-white text-xs font-bold rounded-xl hover:bg-blue-700 active:scale-95 transition inline-flex items-center gap-1.5"
                          >
                            <span>Lihat Ruang</span>
                            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </Link>
                        )}

                        {isConfirmingRemove ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleRemoveFriendship(
                                  friend.friendship_id,
                                  `${friend.name} dihapus dari daftar teman.`
                                )
                              }
                              disabled={busyId === friend.friendship_id}
                              className="min-h-11 px-3 py-2 bg-red-600 text-white text-xs font-bold rounded-xl hover:bg-red-700 active:scale-95 disabled:opacity-60 transition"
                            >
                              Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(null)}
                              className="min-h-11 px-3 py-2 bg-gray-100 text-gray-700 text-xs font-semibold rounded-xl hover:bg-gray-200 active:scale-95 transition"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(friend.friendship_id)}
                            disabled={busyId === friend.friendship_id}
                            aria-label={`Hapus pertemanan dengan ${friend.name}`}
                            className="min-w-11 min-h-11 px-2.5 text-gray-500 hover:text-red-600 hover:bg-red-50 active:bg-red-100 rounded-xl transition inline-flex items-center justify-center gap-1.5 text-xs font-medium"
                          >
                            <UserMinus className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span className="sm:hidden">Hapus</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Permintaan Pertemanan */}
        {activeTab === 'requests' && (
          <div className="space-y-6">
            <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-4 sm:p-5 md:p-6">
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
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(req.name)}`}
                          alt={req.name}
                          width="40"
                          height="40"
                          loading="lazy"
                          className="w-10 h-10 rounded-full bg-blue-50 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-gray-900 truncate">{req.name}</p>
                          <p className="text-xs text-gray-500 truncate">{req.email || req.role}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => handleRespond(req.friendship_id, 'accept')}
                          disabled={busyId === req.friendship_id}
                          className="min-h-11 px-3.5 py-2 bg-blue-600 text-white text-xs font-bold rounded-xl hover:bg-blue-700 active:scale-95 disabled:opacity-60 transition inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Terima</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRespond(req.friendship_id, 'reject')}
                          disabled={busyId === req.friendship_id}
                          className="min-h-11 px-3.5 py-2 bg-gray-100 text-gray-700 text-xs font-bold rounded-xl hover:bg-red-50 hover:text-red-600 active:scale-95 disabled:opacity-60 transition inline-flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Tolak</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-4 sm:p-5 md:p-6">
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
                      className="p-4 border border-gray-100 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(req.name)}`}
                          alt={req.name}
                          width="40"
                          height="40"
                          loading="lazy"
                          className="w-10 h-10 rounded-full bg-gray-100 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-gray-900 truncate">{req.name}</p>
                          <p className="text-xs text-gray-500 truncate">{req.email || req.role}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleRemoveFriendship(
                            req.friendship_id,
                            `Permintaan ke ${req.name} dibatalkan.`
                          )
                        }
                        disabled={busyId === req.friendship_id}
                        className="min-h-11 px-3.5 py-2 bg-gray-100 text-gray-600 text-xs font-semibold rounded-xl hover:bg-red-50 hover:text-red-600 active:scale-95 transition self-end sm:self-center shrink-0"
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

        {/* Tab 3: Cari Teman */}
        {activeTab === 'search' && (
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-4 sm:p-5 md:p-6 space-y-5">
            <div className="relative">
              <label htmlFor="radar-search-users" className="sr-only">
                Cari teman berdasarkan nama atau email kampus
              </label>
              <Search
                className="absolute left-4 top-3.5 text-gray-400 w-5 h-5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="radar-search-users"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari teman berdasarkan nama atau email kampus..."
                className="w-full min-h-12 bg-gray-50 py-3 pl-12 pr-4 rounded-xl border border-gray-200 focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none text-base sm:text-sm transition"
              />
            </div>

            {searchLoading ? (
              <div className="flex justify-center py-8" role="status">
                <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-blue-600" />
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
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user.name)}`}
                        alt={user.name}
                        width="40"
                        height="40"
                        loading="lazy"
                        className="w-10 h-10 rounded-full bg-blue-50 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-gray-900 truncate">{user.name}</p>
                        <p className="text-xs text-gray-500 truncate">{user.email || user.role}</p>
                      </div>
                    </div>

                    <div className="self-end sm:self-center shrink-0">
                      {user.friendship_status === 'accepted' ? (
                        <span className="min-h-11 inline-flex items-center gap-1.5 text-xs font-bold text-green-700 bg-green-50 px-3 py-2 rounded-xl border border-green-100">
                          <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Berteman</span>
                        </span>
                      ) : user.friendship_status === 'pending_sent' ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleRemoveFriendship(
                              user.friendship_id,
                              `Permintaan ke ${user.name} dibatalkan.`
                            )
                          }
                          disabled={busyId === user.friendship_id}
                          className="min-h-11 px-3.5 py-2 bg-gray-100 text-gray-600 text-xs font-semibold rounded-xl hover:bg-red-50 hover:text-red-600 active:scale-95 transition"
                        >
                          Menunggu (Batalkan)
                        </button>
                      ) : user.friendship_status === 'pending_received' ? (
                        <button
                          type="button"
                          onClick={() => handleRespond(user.friendship_id, 'accept')}
                          disabled={busyId === user.friendship_id}
                          className="min-h-11 px-3.5 py-2 bg-green-600 text-white text-xs font-bold rounded-xl hover:bg-green-700 active:scale-95 transition inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Terima Permintaan</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSendRequest(user.user_id)}
                          disabled={busyId === user.user_id}
                          className="min-h-11 px-3.5 py-2 bg-blue-600 text-white text-xs font-bold rounded-xl hover:bg-blue-700 active:scale-95 disabled:opacity-60 transition inline-flex items-center gap-1.5"
                        >
                          <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Tambah Teman</span>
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
