import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Clock,
  MapPin,
  Users,
  LogOut,
  CheckCircle,
  QrCode,
  Compass,
  RefreshCw,
  AlertTriangle,
  History,
  ArrowRight,
} from 'lucide-react';
import {
  buildApiUrl,
  FALLBACK_ROOM_IMAGE,
  getStoredUser,
  getOccupancyMeta,
  formatTimeId,
  formatDateTimeId,
  formatDurationBetween,
} from '../lib/spotInHelpers';

const END_REASON_LABELS = {
  manual: 'Check-out Manual',
  timeout: 'Sesi Timeout',
  system: 'Diakhiri Sistem',
};

export default function StudySession() {
  const user = getStoredUser();
  const userId = user?.id;

  const [activeSession, setActiveSession] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(() => Boolean(userId));
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState({ error: '', success: '' });
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadSessionData = useCallback(async () => {
    const [activeRes, historyRes] = await Promise.all([
      fetch(buildApiUrl(`/api/sessions/active/${userId}`)),
      fetch(buildApiUrl(`/api/sessions/history/${userId}`)),
    ]);

    const activeData = await activeRes.json();
    const historyData = await historyRes.json();

    return { activeRes, activeData, historyRes, historyData };
  }, [userId]);

  const fetchSessionData = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { activeRes, activeData, historyRes, historyData } = await loadSessionData();
      if (activeRes.ok) {
        setActiveSession(activeData.session || null);
        setFeedback((prev) => ({ ...prev, error: '' }));
      } else {
        setFeedback({ error: activeData.error || 'Gagal memuat sesi aktif.', success: '' });
      }
      if (historyRes.ok) {
        setHistory(Array.isArray(historyData.history) ? historyData.history : []);
      }
    } catch {
      setFeedback({ error: 'Gagal terhubung ke server.', success: '' });
    } finally {
      setLoading(false);
    }
  }, [userId, loadSessionData]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    const runLoad = () => {
      loadSessionData()
        .then(({ activeRes, activeData, historyRes, historyData }) => {
          if (cancelled) return;
          if (activeRes.ok) {
            setActiveSession(activeData.session || null);
            setFeedback((prev) => ({ ...prev, error: '' }));
          } else {
            setFeedback({ error: activeData.error || 'Gagal memuat sesi aktif.', success: '' });
          }
          if (historyRes.ok) {
            setHistory(Array.isArray(historyData.history) ? historyData.history : []);
          }
        })
        .catch(() => {
          if (!cancelled) setFeedback({ error: 'Gagal terhubung ke server.', success: '' });
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    };

    runLoad();
    window.addEventListener('spotin-network-retry', runLoad);
    window.addEventListener('spotin-api-url-updated', runLoad);

    return () => {
      cancelled = true;
      window.removeEventListener('spotin-network-retry', runLoad);
      window.removeEventListener('spotin-api-url-updated', runLoad);
    };
  }, [userId, loadSessionData]);

  useEffect(() => {
    if (!activeSession?.check_in_time) return;

    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [activeSession?.check_in_time]);

  const elapsedText = activeSession?.check_in_time
    ? formatDurationBetween(activeSession.check_in_time, nowMs)
    : '00:00:00';

  const handleConfirmPresence = async () => {
    if (!userId || !activeSession) return;
    setActionLoading(true);
    setFeedback({ error: '', success: '' });

    try {
      const response = await fetch(buildApiUrl('/api/sessions/confirm'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, session_id: activeSession.id }),
      });
      const data = await response.json();

      if (!response.ok) {
        setFeedback({ error: data.error || 'Gagal mengonfirmasi kehadiran.', success: '' });
      } else {
        setActiveSession((prev) =>
          prev ? { ...prev, last_confirmed_at: data.session.last_confirmed_at } : prev
        );
        setFeedback({ error: '', success: data.pesan });
      }
    } catch {
      setFeedback({ error: 'Gagal terhubung ke server.', success: '' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleCheckOut = async () => {
    if (!userId || !activeSession) return;
    setActionLoading(true);
    setFeedback({ error: '', success: '' });

    try {
      const response = await fetch(buildApiUrl('/api/checkout'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          session_id: activeSession.id,
          reason: 'manual',
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        setFeedback({ error: data.error || 'Gagal memproses check-out.', success: '' });
      } else {
        setFeedback({ error: '', success: data.pesan });
        await fetchSessionData();
      }
    } catch {
      setFeedback({ error: 'Gagal terhubung ke server.', success: '' });
    } finally {
      setActionLoading(false);
    }
  };

  const occupancy = activeSession
    ? getOccupancyMeta(activeSession.occupied_count, activeSession.capacity)
    : null;

  return (
    <div className="min-h-full bg-gray-50 p-4 md:p-8 pb-6 md:pb-8">
      <div className="max-w-4xl mx-auto space-y-5 md:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Sesi Belajar</h1>
            <p className="text-sm text-gray-500">
              Pantau sesi check-in aktifmu dan lakukan check-out saat meninggalkan ruangan.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchSessionData}
            disabled={loading}
            className="min-h-11 inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-50 active:scale-95 transition w-fit"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Muat Ulang</span>
          </button>
        </div>

        {feedback.error && (
          <div
            role="alert"
            className="bg-red-50 text-red-600 p-4 rounded-2xl border border-red-100 text-sm font-semibold flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{feedback.error}</span>
          </div>
        )}

        {feedback.success && (
          <div
            role="status"
            className="bg-green-50 text-green-700 p-4 rounded-2xl border border-green-100 text-sm font-semibold flex items-center gap-2"
          >
            <CheckCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{feedback.success}</span>
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-3xl border border-gray-100 p-12 flex justify-center" role="status">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
          </div>
        ) : activeSession ? (
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-3">
              <div className="h-48 md:h-auto bg-gray-200 relative">
                <img
                  src={activeSession.image_url || FALLBACK_ROOM_IMAGE}
                  alt={activeSession.room_name}
                  width="640"
                  height="420"
                  onError={(e) => {
                    e.currentTarget.src = FALLBACK_ROOM_IMAGE;
                  }}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-4 left-4 bg-green-600 text-white text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1.5 shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-white" />
                  <span>Sesi Aktif</span>
                </div>
              </div>

              <div className="md:col-span-2 p-5 sm:p-6 md:p-8 flex flex-col justify-between gap-6">
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                    <div>
                      <p className="text-xs font-bold text-blue-600 uppercase tracking-wider mb-1">
                        Lokasi Saat Ini
                      </p>
                      <h2 className="text-2xl font-bold text-gray-900">{activeSession.room_name}</h2>
                      <p className="text-sm text-gray-500 flex items-center gap-1.5 mt-1">
                        <MapPin className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
                        <span>Kampus Utama • ID Ruang #{activeSession.room_id}</span>
                      </p>
                    </div>

                    <div className="bg-blue-50 border border-blue-100 rounded-2xl px-4 py-2.5 text-right">
                      <p className="text-[11px] font-semibold text-blue-600 uppercase">Durasi</p>
                      <p className="text-xl font-black text-blue-900 font-mono">{elapsedText}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-5">
                    <div className="p-3 rounded-2xl bg-gray-50 border border-gray-100">
                      <p className="text-xs text-gray-500">Check-in</p>
                      <p className="text-sm font-bold text-gray-900 mt-0.5">
                        {formatTimeId(activeSession.check_in_time)}
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-gray-50 border border-gray-100">
                      <p className="text-xs text-gray-500">Konfirmasi Terakhir</p>
                      <p className="text-sm font-bold text-gray-900 mt-0.5">
                        {formatTimeId(activeSession.last_confirmed_at)}
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-gray-50 border border-gray-100 col-span-2 sm:col-span-1">
                      <p className="text-xs text-gray-500">Okupansi Ruang</p>
                      <p className="text-sm font-bold text-gray-900 mt-0.5 flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                        <span>
                          {occupancy.occupied} / {occupancy.capacity} Kursi
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 pt-2 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={handleConfirmPresence}
                    disabled={actionLoading}
                    className="flex-1 min-h-12 py-3 px-4 bg-blue-50 text-blue-700 border border-blue-200 rounded-xl font-semibold text-sm hover:bg-blue-100 active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <CheckCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Masih di Ruangan</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCheckOut}
                    disabled={actionLoading}
                    className="flex-1 min-h-12 py-3 px-4 bg-red-600 text-white rounded-xl font-bold text-sm hover:bg-red-700 active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    <span>{actionLoading ? 'Memproses...' : 'Check-out'}</span>
                  </button>
                  <Link
                    to={`/room/${activeSession.room_id}`}
                    className="min-h-12 py-3 px-4 bg-white border border-gray-200 text-gray-700 rounded-xl font-semibold text-sm hover:bg-gray-50 active:scale-[0.99] transition flex items-center justify-center gap-1.5"
                  >
                    <span>Detail</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 sm:p-8 md:p-12 text-center">
            <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-5">
              <Clock className="w-8 h-8" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-gray-900 mb-2">Belum Ada Sesi Belajar Aktif</h2>
            <p className="text-sm text-gray-500 max-w-md mx-auto mb-6">
              Pilih ruangan yang masih tersedia dan lakukan scan QR check-in untuk memulai sesi belajarmu.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-3">
              <Link
                to="/scan"
                className="min-h-12 px-6 py-3 bg-blue-600 text-white rounded-xl font-bold text-sm hover:bg-blue-700 active:scale-[0.99] transition inline-flex items-center justify-center gap-2"
              >
                <QrCode className="w-4 h-4" aria-hidden="true" />
                <span>Scan QR Check-in</span>
              </Link>
              <Link
                to="/"
                className="min-h-12 px-6 py-3 bg-white border border-gray-200 text-gray-700 rounded-xl font-semibold text-sm hover:bg-gray-50 active:scale-[0.99] transition inline-flex items-center justify-center gap-2"
              >
                <Compass className="w-4 h-4" aria-hidden="true" />
                <span>Jelajah Ruang</span>
              </Link>
            </div>
          </div>
        )}

        <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-4">
            <History className="w-5 h-5 text-blue-600" aria-hidden="true" />
            <h3 className="text-lg font-bold text-gray-900">Riwayat Sesi Terakhir</h3>
          </div>

          {history.length === 0 ? (
            <p className="text-sm text-gray-500 py-4 text-center">
              Belum ada riwayat sesi belajar sebelumnya.
            </p>
          ) : (
            <div className="divide-y divide-gray-100">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <Link
                      to={`/room/${item.room_id}`}
                      className="min-h-9 inline-flex items-center font-semibold text-gray-900 hover:text-blue-600 transition text-sm"
                    >
                      {item.room_name}
                    </Link>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {formatDateTimeId(item.check_in_time)} — {formatTimeId(item.ended_at)} • Durasi{' '}
                      <span className="font-mono font-medium">
                        {formatDurationBetween(item.check_in_time, item.ended_at)}
                      </span>
                    </p>
                  </div>
                  <span className="text-xs font-semibold px-3 py-1 rounded-full bg-gray-100 text-gray-700 w-fit">
                    {END_REASON_LABELS[item.end_reason] || item.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
