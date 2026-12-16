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
  Timer,
} from 'lucide-react';
import {
  apiFetch,
  FALLBACK_ROOM_IMAGE,
  getStoredUser,
  getOccupancyMeta,
  formatTimeId,
  formatDateTimeId,
  formatDurationBetween,
  formatRemainingMinutes,
} from '../lib/spotInHelpers';

const END_REASON_LABELS = {
  manual: 'Check-out Manual',
  timeout: 'Auto-Timeout (Lupa Check-out)',
  system: 'Ditutup Pengelola Lab',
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
    const [activeResult, historyResult] = await Promise.all([
      apiFetch(`/api/sessions/active/${userId}`),
      apiFetch(`/api/sessions/history/${userId}`),
    ]);
    return { activeResult, historyResult };
  }, [userId]);

  const fetchSessionData = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { activeResult, historyResult } = await loadSessionData();
      if (activeResult.response.ok) {
        setActiveSession(activeResult.data.session || null);
      } else {
        setFeedback({ error: activeResult.data.error || 'Gagal memuat sesi aktif.', success: '' });
      }
      if (historyResult.response.ok) {
        setHistory(Array.isArray(historyResult.data.history) ? historyResult.data.history : []);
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

    loadSessionData()
      .then(({ activeResult, historyResult }) => {
        if (cancelled) return;
        if (activeResult.response.ok) {
          setActiveSession(activeResult.data.session || null);
        } else {
          setFeedback({ error: activeResult.data.error || 'Gagal memuat sesi aktif.', success: '' });
        }
        if (historyResult.response.ok) {
          setHistory(Array.isArray(historyResult.data.history) ? historyResult.data.history : []);
        }
      })
      .catch(() => {
        if (!cancelled) setFeedback({ error: 'Gagal terhubung ke server.', success: '' });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const onExternalUpdate = () => {
      if (!cancelled) fetchSessionData();
    };
    window.addEventListener('spotin-session-updated', onExternalUpdate);

    return () => {
      cancelled = true;
      window.removeEventListener('spotin-session-updated', onExternalUpdate);
    };
  }, [userId, loadSessionData, fetchSessionData]);

  useEffect(() => {
    if (!activeSession?.check_in_time) return;

    const expiresMs = activeSession.expires_at
      ? new Date(activeSession.expires_at).getTime()
      : null;
    let syncedExpiry = false;

    const interval = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (expiresMs && current >= expiresMs && !syncedExpiry) {
        syncedExpiry = true;
        loadSessionData()
          .then(({ activeResult, historyResult }) => {
            if (activeResult.response.ok) {
              setActiveSession(activeResult.data.session || null);
            }
            if (historyResult.response.ok) {
              setHistory(Array.isArray(historyResult.data.history) ? historyResult.data.history : []);
            }
            window.dispatchEvent(new Event('spotin-session-updated'));
          })
          .catch(() => {});
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [activeSession?.check_in_time, activeSession?.expires_at, loadSessionData]);

  const elapsedText = activeSession?.check_in_time
    ? formatDurationBetween(activeSession.check_in_time, nowMs)
    : '00:00:00';

  const liveRemainingSeconds = activeSession?.expires_at
    ? Math.max(0, Math.floor((new Date(activeSession.expires_at).getTime() - nowMs) / 1000))
    : null;

  const isWarningWindow =
    liveRemainingSeconds !== null && liveRemainingSeconds <= 30 * 60;

  const handleConfirmPresence = async () => {
    if (!userId || !activeSession) return;
    setActionLoading(true);
    setFeedback({ error: '', success: '' });

    try {
      const { response, data } = await apiFetch('/api/sessions/confirm', {
        method: 'POST',
        body: JSON.stringify({ session_id: activeSession.id }),
      });

      if (!response.ok) {
        setFeedback({ error: data.error || 'Gagal mengonfirmasi kehadiran.', success: '' });
        await fetchSessionData();
      } else {
        setActiveSession((prev) => (prev ? { ...prev, ...data.session } : prev));
        setFeedback({ error: '', success: data.pesan });
        window.dispatchEvent(new Event('spotin-session-updated'));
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
      const { response, data } = await apiFetch('/api/checkout', {
        method: 'POST',
        body: JSON.stringify({
          session_id: activeSession.id,
          reason: 'manual',
        }),
      });

      if (!response.ok) {
        setFeedback({ error: data.error || 'Gagal memproses check-out.', success: '' });
      } else {
        setFeedback({ error: '', success: data.pesan });
        window.dispatchEvent(new Event('spotin-session-updated'));
        await fetchSessionData();
      }
    } catch {
      setFeedback({ error: 'Gagal terhubung ke server.', success: '' });
    } finally {
      setActionLoading(false);
    }
  };

  const occupancy = activeSession
    ? getOccupancyMeta(
        activeSession.occupied_count,
        activeSession.capacity,
        activeSession.room_status
      )
    : null;

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 pb-24 md:pb-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Sesi Belajar</h1>
            <p className="text-sm text-gray-500">
              Pantau durasi belajarmu, perpanjang konfirmasi kehadiran, dan check-out saat selesai.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchSessionData}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-50 transition w-fit cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
        </div>

        {feedback.error && (
          <div className="bg-red-50 text-red-600 p-4 rounded-2xl border border-red-100 text-sm font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{feedback.error}</span>
          </div>
        )}

        {feedback.success && (
          <div className="bg-green-50 text-green-700 p-4 rounded-2xl border border-green-100 text-sm font-semibold flex items-center gap-2">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{feedback.success}</span>
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-3xl border border-gray-100 p-12 flex justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
          </div>
        ) : activeSession ? (
          <div className="bg-white rounded-3xl border border-gray-100 shadow-xs overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-3">
              <div className="h-48 md:h-auto bg-gray-200 relative">
                <img
                  src={activeSession.image_url || FALLBACK_ROOM_IMAGE}
                  alt={activeSession.room_name}
                  onError={(e) => {
                    e.currentTarget.src = FALLBACK_ROOM_IMAGE;
                  }}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-4 left-4 bg-green-500 text-white text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1.5 shadow-xs">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  Sesi Aktif
                </div>
              </div>

              <div className="md:col-span-2 p-6 md:p-8 flex flex-col justify-between gap-6">
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                    <div>
                      <p className="text-xs font-bold text-blue-600 uppercase tracking-wider mb-1">
                        Lokasi Belajar Saat Ini
                      </p>
                      <h2 className="text-2xl font-bold text-gray-900">{activeSession.room_name}</h2>
                      <p className="text-sm text-gray-500 flex items-center gap-1.5 mt-1">
                        <MapPin className="w-4 h-4 text-blue-600" />
                        Departemen Teknik Komputer ITS
                      </p>
                    </div>

                    <div className="bg-blue-50 border border-blue-100 rounded-2xl px-4 py-2.5 text-right">
                      <p className="text-[11px] font-semibold text-blue-600 uppercase">Durasi Aktif</p>
                      <p className="text-xl font-black text-blue-900 font-mono">{elapsedText}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
                    <div className="p-3 rounded-2xl bg-gray-50 border border-gray-100">
                      <p className="text-xs text-gray-500">Mulai Check-in</p>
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
                        <Users className="w-3.5 h-3.5 text-blue-600" />
                        {occupancy.occupied} / {occupancy.capacity} Kursi
                      </p>
                    </div>
                  </div>

                  {/* Info Auto-Timeout Anti Sesi Hantu */}
                  {liveRemainingSeconds !== null && (
                    <div
                      className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${
                        isWarningWindow
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : 'bg-blue-50/50 border-blue-100 text-gray-700'
                      }`}
                    >
                      <Timer
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          isWarningWindow ? 'text-amber-600' : 'text-blue-600'
                        }`}
                      />
                      <div>
                        <p className="font-bold">
                          Sisa Waktu Sebelum Auto-Checkout:{' '}
                          <span>{formatRemainingMinutes(liveRemainingSeconds)}</span>
                        </p>
                        <p className="mt-0.5 opacity-90">
                          Untuk mencegah kursi penuh palsu jika mahasiswa lupa check-out, tekan tombol{' '}
                          <b>Masih di Ruangan</b> bila kamu belajar lebih dari{' '}
                          {activeSession.timeout_minutes || 120} menit.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={handleConfirmPresence}
                    disabled={actionLoading}
                    className={`flex-1 py-3 px-4 rounded-xl font-bold text-sm transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer ${
                      isWarningWindow
                        ? 'bg-amber-600 text-white hover:bg-amber-700'
                        : 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100'
                    }`}
                  >
                    <CheckCircle className="w-4 h-4" />
                    Masih di Ruangan
                  </button>
                  <button
                    type="button"
                    onClick={handleCheckOut}
                    disabled={actionLoading}
                    className="flex-1 py-3 px-4 bg-red-600 text-white rounded-xl font-bold text-sm hover:bg-red-700 transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    {actionLoading ? 'Memproses...' : 'Check-out'}
                  </button>
                  <Link
                    to={`/room/${activeSession.room_id}`}
                    className="py-3 px-4 bg-white border border-gray-200 text-gray-700 rounded-xl font-semibold text-sm hover:bg-gray-50 transition flex items-center justify-center gap-1.5"
                  >
                    Detail <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-gray-100 shadow-xs p-8 md:p-12 text-center">
            <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-5">
              <Clock className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-gray-900 mb-2">Belum Ada Sesi Belajar Aktif</h2>
            <p className="text-sm text-gray-500 max-w-md mx-auto mb-6">
              Pilih ruangan yang masih tersedia dan lakukan scan poster QR ruangan untuk memulai sesi belajarmu.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-3">
              <Link
                to="/scan"
                className="px-6 py-3 bg-blue-600 text-white rounded-xl font-bold text-sm hover:bg-blue-700 transition inline-flex items-center justify-center gap-2"
              >
                <QrCode className="w-4 h-4" />
                Scan QR Check-in
              </Link>
              <Link
                to="/"
                className="px-6 py-3 bg-white border border-gray-200 text-gray-700 rounded-xl font-semibold text-sm hover:bg-gray-50 transition inline-flex items-center justify-center gap-2"
              >
                <Compass className="w-4 h-4" />
                Jelajah Ruang
              </Link>
            </div>
          </div>
        )}

        <div className="bg-white rounded-3xl border border-gray-100 shadow-xs p-6">
          <div className="flex items-center gap-2 mb-4">
            <History className="w-5 h-5 text-blue-600" />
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
                      className="font-semibold text-gray-900 hover:text-blue-600 transition text-sm"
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
                  <span
                    className={`text-xs font-semibold px-3 py-1 rounded-full w-fit ${
                      item.end_reason === 'timeout'
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : 'bg-gray-100 text-gray-700'
                    }`}
                  >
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
