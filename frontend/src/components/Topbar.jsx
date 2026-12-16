import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  Bell,
  Clock,
  CheckCircle,
  UserPlus,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import { apiFetch, formatRemainingMinutes, formatTimeId } from '../lib/spotInHelpers';

export default function TopBar() {
  const [open, setOpen] = useState(false);
  const [notifData, setNotifData] = useState({
    active_session: null,
    incoming_requests: [],
    recent_expired_session: null,
  });
  const [confirming, setConfirming] = useState(false);
  const dropdownRef = useRef(null);

  const loadNotifications = useCallback(async () => {
    try {
      const { response, data } = await apiFetch('/api/notifications');
      if (response.ok) {
        setNotifData({
          active_session: data.active_session || null,
          incoming_requests: Array.isArray(data.incoming_requests) ? data.incoming_requests : [],
          recent_expired_session: data.recent_expired_session || null,
        });
      }
    } catch {
      // Abaikan kegagalan jaringan sementara di polling latar
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch('/api/notifications')
      .then(({ response, data }) => {
        if (!active || !response.ok) return;
        setNotifData({
          active_session: data.active_session || null,
          incoming_requests: Array.isArray(data.incoming_requests) ? data.incoming_requests : [],
          recent_expired_session: data.recent_expired_session || null,
        });
      })
      .catch(() => {});

    const interval = setInterval(loadNotifications, 30000);
    const onRefresh = () => loadNotifications();
    window.addEventListener('spotin-session-updated', onRefresh);
    window.addEventListener('spotin-friends-updated', onRefresh);

    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('spotin-session-updated', onRefresh);
      window.removeEventListener('spotin-friends-updated', onRefresh);
    };
  }, [loadNotifications]);

  useEffect(() => {
    const handleOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleQuickConfirm = async () => {
    if (!notifData.active_session) return;
    setConfirming(true);
    try {
      const { response } = await apiFetch('/api/sessions/confirm', {
        method: 'POST',
        body: JSON.stringify({ session_id: notifData.active_session.id }),
      });
      if (response.ok) {
        window.dispatchEvent(new Event('spotin-session-updated'));
        await loadNotifications();
      }
    } finally {
      setConfirming(false);
    }
  };

  const activeSession = notifData.active_session;
  const incomingCount = notifData.incoming_requests.length;
  const needsConfirmation = Boolean(activeSession?.needs_confirmation);
  const hasExpiredNotice = Boolean(!activeSession && notifData.recent_expired_session);
  const totalAlerts = incomingCount + (needsConfirmation ? 1 : 0) + (hasExpiredNotice ? 1 : 0);

  return (
    <>
      <header className="flex items-center justify-between bg-white border-b border-gray-100 px-4 md:px-8 py-3.5 sticky top-0 z-30">
        {/* Kiri: Brand di Mobile + Lokasi Kampus */}
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/" className="flex md:hidden items-center gap-2 shrink-0">
            <div className="w-8 h-8 bg-blue-600 rounded-xl flex items-center justify-center text-white font-black text-base shadow-sm">
              S
            </div>
            <span className="text-base font-bold text-gray-900">Spot-In</span>
          </Link>
          <div className="hidden sm:flex items-center gap-1.5 text-gray-500 min-w-0">
            <MapPin className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="text-xs font-medium truncate">ITS — Departemen Teknik Komputer</span>
          </div>
        </div>

        {/* Kanan: Indikator Sesi Aktif + Lonceng Notifikasi Live */}
        <div className="flex items-center gap-2.5" ref={dropdownRef}>
          {activeSession && (
            <Link
              to="/sesi"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                needsConfirmation
                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                  : 'bg-green-50 text-green-700 border border-green-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full animate-pulse ${
                  needsConfirmation ? 'bg-amber-500' : 'bg-green-500'
                }`}
              />
              <span className="max-w-[130px] sm:max-w-[200px] truncate">
                {activeSession.room_name}
              </span>
            </Link>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setOpen((prev) => !prev)}
              aria-label="Notifikasi"
              className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition relative cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              {totalAlerts > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                  {totalAlerts}
                </span>
              )}
            </button>

            {open && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-gray-100 p-4 z-50 space-y-3">
                <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
                  <p className="text-sm font-bold text-gray-900">Pusat Notifikasi</p>
                  <span className="text-xs text-gray-400">Live</span>
                </div>

                {needsConfirmation && activeSession && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-2">
                    <div className="flex items-start gap-2 text-amber-900">
                      <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Konfirmasi Kehadiran Ruangan</p>
                        <p className="text-amber-800 mt-0.5">
                          Sesi di <b>{activeSession.room_name}</b> akan berakhir otomatis dalam{' '}
                          <b>{formatRemainingMinutes(activeSession.remaining_seconds)}</b> jika tidak dikonfirmasi.
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleQuickConfirm}
                        disabled={confirming}
                        className="flex-1 py-1.5 px-3 bg-amber-600 text-white font-bold rounded-lg hover:bg-amber-700 transition cursor-pointer"
                      >
                        {confirming ? 'Memperbarui...' : 'Masih di Ruangan'}
                      </button>
                      <Link
                        to="/sesi"
                        onClick={() => setOpen(false)}
                        className="py-1.5 px-3 bg-white text-gray-700 border border-amber-200 font-semibold rounded-lg hover:bg-gray-50"
                      >
                        Kelola
                      </Link>
                    </div>
                  </div>
                )}

                {incomingCount > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                      Permintaan Pertemanan ({incomingCount})
                    </p>
                    {notifData.incoming_requests.slice(0, 3).map((req) => (
                      <Link
                        key={req.friendship_id}
                        to="/radar?tab=requests"
                        onClick={() => setOpen(false)}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-blue-50/60 hover:bg-blue-50 border border-blue-100 transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserPlus className="w-4 h-4 text-blue-600 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-gray-900 truncate">{req.name}</p>
                            <p className="text-[11px] text-gray-500 truncate">Ingin menambahkanmu sebagai teman</p>
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      </Link>
                    ))}
                  </div>
                )}

                {hasExpiredNotice && (
                  <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-xs flex items-start gap-2 text-gray-700">
                    <AlertTriangle className="w-4 h-4 text-gray-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-gray-900">Sesi Sebelumnya Berakhir Otomatis</p>
                      <p className="mt-0.5 text-gray-600">
                        Sesi di <b>{notifData.recent_expired_session.room_name}</b> diakhiri sistem pukul{' '}
                        {formatTimeId(notifData.recent_expired_session.ended_at)} karena melewati batas waktu tanpa konfirmasi.
                      </p>
                    </div>
                  </div>
                )}

                {totalAlerts === 0 && (
                  <div className="py-6 text-center text-xs text-gray-500 space-y-1">
                    <CheckCircle className="w-6 h-6 text-green-500 mx-auto mb-1.5" />
                    <p className="font-semibold text-gray-700">Semua terpantau aman!</p>
                    <p>Tidak ada permintaan teman baru atau peringatan sesi saat ini.</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Banner Peringatan Global bila sesi hampir timeout agar mahasiswa tidak terputus mendadak */}
      {needsConfirmation && activeSession && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 md:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Masih belajar di <b>{activeSession.room_name}</b>? Konfirmasi dalam{' '}
              <b>{formatRemainingMinutes(activeSession.remaining_seconds)}</b> agar kursimu tidak dilepas otomatis.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleQuickConfirm}
              disabled={confirming}
              className="px-3 py-1 bg-amber-600 text-white font-bold rounded-lg hover:bg-amber-700 transition cursor-pointer"
            >
              {confirming ? 'Memproses...' : 'Ya, Masih di Sini'}
            </button>
            <Link
              to="/sesi"
              className="px-3 py-1 bg-white border border-amber-300 text-amber-900 font-semibold rounded-lg hover:bg-amber-100/50 transition"
            >
              Check-out
            </Link>
          </div>
        </div>
      )}
    </>
  );
}
