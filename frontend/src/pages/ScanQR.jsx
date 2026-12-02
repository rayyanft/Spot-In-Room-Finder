import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import LocationMap from '../components/LocationMap';
import { buildApiUrl, getStoredUser, haversineMeters } from '../lib/spotInHelpers';
import { isNativeApp, requestDeviceLocation } from '../lib/nativeBridge';
import {
  QrCode,
  Camera,
  CameraOff,
  Keyboard,
  MapPin,
  RefreshCw,
  CheckCircle,
  AlertTriangle,
  ArrowRight,
  LogOut,
  ExternalLink,
  Smartphone,
} from 'lucide-react';

function extractQrCode(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    const tokenParam = url.searchParams.get('token') || url.searchParams.get('qr_token');
    if (tokenParam) return tokenParam.trim();
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  } catch {
    // Teks mentah langsung dipakai bila bukan URL.
  }
  return trimmed;
}

export default function ScanQR() {
  const [searchParams] = useSearchParams();
  const initialRoomParam = searchParams.get('roomId') || '';

  const [mode, setMode] = useState('camera'); // 'camera' | 'manual'
  const [manualCode, setManualCode] = useState(initialRoomParam);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const [gps, setGps] = useState({
    loading: true,
    latitude: null,
    longitude: null,
    accuracy: null,
    error: '',
  });

  const [activeSession, setActiveSession] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  const [status, setStatus] = useState({
    loading: false,
    error: '',
    success: '',
    checkedInRoomId: null,
  });

  const scannerRef = useRef(null);
  const isProcessingScanRef = useRef(false);

  const storedUser = getStoredUser();

  const fetchActiveSession = useCallback(async () => {
    if (!storedUser?.id) return;
    try {
      const res = await fetch(buildApiUrl(`/api/sessions/active/${storedUser.id}`));
      if (res.ok) {
        const data = await res.json();
        setActiveSession(data.session || null);
      }
    } catch (err) {
      console.error('Gagal cek sesi aktif:', err);
    }
  }, [storedUser?.id]);

  const requestLocation = useCallback(async () => {
    setGps((prev) => ({ ...prev, loading: true, error: '' }));
    try {
      const coords = await requestDeviceLocation({ timeout: 12000 });
      setGps({ loading: false, ...coords, error: '' });
      return coords;
    } catch (err) {
      const msg = err?.message || 'Gagal mendapatkan lokasi GPS.';
      setGps({ loading: false, latitude: null, longitude: null, accuracy: null, error: msg });
      throw new Error(msg, { cause: err });
    }
  }, []);

  const stopCamera = useCallback(async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        await scannerRef.current.clear();
      } catch (err) {
        console.error('Gagal menghentikan kamera:', err);
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const submitCheckIn = useCallback(
    async (rawCode) => {
      const code = extractQrCode(rawCode);
      if (!code) {
        setStatus({
          loading: false,
          error: 'Kode QR atau ID ruangan tidak boleh kosong.',
          success: '',
          checkedInRoomId: null,
        });
        return;
      }

      if (!storedUser?.id) {
        setStatus({
          loading: false,
          error: 'Sesi login tidak ditemukan. Silakan login ulang.',
          success: '',
          checkedInRoomId: null,
        });
        return;
      }

      setStatus({ loading: true, error: '', success: '', checkedInRoomId: null });

      let coords;
      try {
        coords = await requestLocation();
      } catch (gpsErr) {
        setStatus({
          loading: false,
          error: gpsErr.message,
          success: '',
          checkedInRoomId: null,
        });
        return;
      }

      try {
        const response = await fetch(buildApiUrl('/api/checkin'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: storedUser.id,
            qr_token: code,
            latitude: coords.latitude,
            longitude: coords.longitude,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          setStatus({
            loading: false,
            error: data.error || 'Check-in gagal.',
            success: '',
            checkedInRoomId: null,
          });
        } else {
          setStatus({
            loading: false,
            error: '',
            success:
              data.distance_meters !== undefined
                ? `${data.pesan} (Jarak terverifikasi: ${data.distance_meters}m)`
                : data.pesan,
            checkedInRoomId: data.room?.id || data.session?.room_id || null,
          });
          setManualCode('');
          await fetchActiveSession();
        }
      } catch {
        setStatus({
          loading: false,
          error: 'Gagal terhubung ke server backend.',
          success: '',
          checkedInRoomId: null,
        });
      }
    },
    [storedUser?.id, requestLocation, fetchActiveSession]
  );

  const startCamera = useCallback(async () => {
    setCameraError('');
    setStatus({ loading: false, error: '', success: '', checkedInRoomId: null });
    await stopCamera();

    try {
      const html5QrCode = new Html5Qrcode('qr-reader-region');
      scannerRef.current = html5QrCode;
      isProcessingScanRef.current = false;

      const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 360;
      const boxEdge = Math.max(180, Math.min(240, viewportWidth - 110));

      await html5QrCode.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: boxEdge, height: boxEdge } },
        async (decodedText) => {
          if (isProcessingScanRef.current) return;
          isProcessingScanRef.current = true;
          await stopCamera();
          await submitCheckIn(decodedText);
          isProcessingScanRef.current = false;
        },
        () => {
          // Abaikan frame tanpa QR terdeteksi.
        }
      );

      setCameraActive(true);
    } catch (err) {
      console.error('Gagal menyalakan kamera:', err);
      setCameraError(
        'Kamera tidak dapat diakses. Pastikan izin kamera aplikasi aktif atau gunakan tab Input Manual.'
      );
      setCameraActive(false);
      scannerRef.current = null;
    }
  }, [stopCamera, submitCheckIn]);

  useEffect(() => {
    let cancelled = false;

    const bootstrapScan = async () => {
      if (storedUser?.id) {
        try {
          const sessionRes = await fetch(buildApiUrl(`/api/sessions/active/${storedUser.id}`));
          if (sessionRes.ok && !cancelled) {
            const sessionData = await sessionRes.json();
            if (!cancelled) setActiveSession(sessionData.session || null);
          }
        } catch {
          // Abaikan kegagalan awal saat offline.
        }
      }

      try {
        const roomsRes = await fetch(buildApiUrl('/api/rooms'));
        if (roomsRes.ok && !cancelled) {
          const roomsData = await roomsRes.json();
          if (!cancelled && Array.isArray(roomsData)) {
            setRooms(roomsData);
          }
        }
      } catch {
        // Abaikan kegagalan muat peta ruangan saat offline.
      }

      try {
        const coords = await requestDeviceLocation({ timeout: 12000 });
        if (!cancelled) {
          setGps({ loading: false, ...coords, error: '' });
        }
      } catch (err) {
        if (!cancelled) {
          setGps({
            loading: false,
            latitude: null,
            longitude: null,
            accuracy: null,
            error: err?.message || 'Gagal mendapatkan lokasi GPS.',
          });
        }
      }
    };

    bootstrapScan();
    window.addEventListener('spotin-network-retry', bootstrapScan);

    return () => {
      cancelled = true;
      window.removeEventListener('spotin-network-retry', bootstrapScan);
      stopCamera();
    };
  }, [storedUser?.id, stopCamera]);

  const nearestRoomInfo = useMemo(() => {
    if (gps.latitude === null || gps.longitude === null || rooms.length === 0) return null;
    let best = null;
    for (const room of rooms) {
      const rLat = Number(room.latitude);
      const rLon = Number(room.longitude);
      if (Number.isNaN(rLat) || Number.isNaN(rLon)) continue;
      const dist = Math.round(haversineMeters(gps.latitude, gps.longitude, rLat, rLon));
      if (!best || dist < best.distance) {
        best = {
          room,
          distance: dist,
          tolerance: Number(room.radius_tolerance) || 20,
        };
      }
    }
    return best;
  }, [gps.latitude, gps.longitude, rooms]);

  const isLowAccuracy = gps.accuracy !== null && gps.accuracy > 50;
  const runningNative = isNativeApp();

  const handleModeChange = async (nextMode) => {
    if (nextMode !== 'camera') {
      await stopCamera();
    }
    setCameraError('');
    setMode(nextMode);
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    await submitCheckIn(manualCode);
  };

  const handleCheckout = async () => {
    if (!activeSession) return;
    setCheckoutLoading(true);
    setStatus({ loading: false, error: '', success: '', checkedInRoomId: null });

    try {
      const response = await fetch(buildApiUrl('/api/checkout'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: storedUser?.id,
          session_id: activeSession.id,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setStatus({
          loading: false,
          error: data.error || 'Gagal check-out.',
          success: '',
          checkedInRoomId: null,
        });
      } else {
        setStatus({ loading: false, error: '', success: data.pesan, checkedInRoomId: null });
        setActiveSession(null);
      }
    } catch {
      setStatus({
        loading: false,
        error: 'Gagal terhubung ke server.',
        success: '',
        checkedInRoomId: null,
      });
    } finally {
      setCheckoutLoading(false);
    }
  };

  return (
    <div className="min-h-full bg-gray-50 p-4 md:p-8 pb-6 md:pb-8">
      <div className="max-w-2xl mx-auto space-y-5 md:space-y-6">
        {/* Header */}
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full mb-2">
            <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
            <span>CHECK-IN RUANGAN</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Scan QR Ruangan</h1>
          <p className="text-sm text-gray-500 mt-1">
            Pindai QR Code di ruangan atau masukkan kode token manual. Lokasi GPS wajib berada dalam radius ruangan.
          </p>
        </div>

        {/* Banner Sesi Aktif */}
        {activeSession && (
          <div className="bg-green-50 border border-green-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-green-700 uppercase tracking-wide">
                Sesi Aktif Saat Ini
              </p>
              <p className="font-bold text-gray-900 mt-0.5">{activeSession.room_name}</p>
              <Link
                to={`/room/${activeSession.room_id}`}
                className="min-h-9 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline mt-1"
              >
                <span>Lihat Detail Ruangan</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </Link>
            </div>
            <button
              type="button"
              onClick={handleCheckout}
              disabled={checkoutLoading}
              className="min-h-11 px-4 py-2 bg-red-600 text-white text-xs font-bold rounded-xl hover:bg-red-700 active:scale-95 disabled:opacity-60 transition inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{checkoutLoading ? 'Memproses...' : 'Check-out'}</span>
            </button>
          </div>
        )}

        {/* Status GPS & Peta Lokasi Live */}
        <div className="bg-white rounded-3xl p-4 md:p-5 border border-gray-100 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`p-2 rounded-xl shrink-0 ${
                  gps.error
                    ? 'bg-red-50 text-red-600'
                    : isLowAccuracy
                      ? 'bg-amber-50 text-amber-600'
                      : gps.latitude !== null
                        ? 'bg-green-50 text-green-600'
                        : 'bg-blue-50 text-blue-600'
                }`}
              >
                <MapPin className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-gray-900">Verifikasi Lokasi GPS (Ketat 20m)</p>
                {gps.loading ? (
                  <p className="text-xs text-gray-500">Mengambil koordinat GPS perangkat...</p>
                ) : gps.error ? (
                  <p className="text-xs text-red-600">{gps.error}</p>
                ) : (
                  <p className={`text-xs break-words ${isLowAccuracy ? 'text-amber-700' : 'text-green-700'}`}>
                    Aktif ({gps.latitude.toFixed(6)}, {gps.longitude.toFixed(6)}) • Akurasi ±{gps.accuracy}m
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => requestLocation().catch(() => {})}
              disabled={gps.loading}
              aria-label="Perbarui lokasi GPS"
              className="min-w-11 min-h-11 px-2.5 text-gray-600 hover:text-blue-600 hover:bg-blue-50 active:scale-95 rounded-xl transition inline-flex items-center justify-center gap-1.5 shrink-0 text-xs font-semibold"
            >
              <RefreshCw className={`w-4 h-4 ${gps.loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span className="hidden sm:inline">Perbarui</span>
            </button>
          </div>

          <LocationMap userLocation={gps} rooms={rooms} />

          {nearestRoomInfo && (
            <div
              className={`px-3.5 py-2.5 rounded-xl text-xs font-medium flex flex-wrap items-center justify-between gap-2 border ${
                nearestRoomInfo.distance <= nearestRoomInfo.tolerance
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-gray-50 text-gray-700 border-gray-200'
              }`}
            >
              <span>
                Ruangan terdekat: <b>{nearestRoomInfo.room.room_name}</b>
              </span>
              <span className="font-bold">
                {nearestRoomInfo.distance <= nearestRoomInfo.tolerance
                  ? `Dalam radius (${nearestRoomInfo.distance}m)`
                  : `Jarak ${nearestRoomInfo.distance}m (maks. ${nearestRoomInfo.tolerance}m)`}
              </span>
            </div>
          )}

          {isLowAccuracy && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-900">
              <Smartphone className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-bold">Akurasi GPS Perangkat Rendah (±{gps.accuracy}m)</p>
                <p className="text-amber-800 mt-0.5">
                  {runningNative
                    ? 'Pastikan mode Lokasi Akurasi Tinggi aktif di pengaturan HP dan ketuk tombol perbarui GPS di dekat jendela/area terbuka.'
                    : 'Perangkat tanpa chip GPS satelit menebak lokasi lewat Wi-Fi/IP sehingga titik di peta bisa meleset. Untuk check-in akurat (radius 20m), gunakan aplikasi mobile dengan GPS aktif.'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Alert Hasil Check-in */}
        {status.error && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4 flex items-start gap-3 text-sm"
          >
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold">Check-in Ditolak</p>
              <p className="text-xs mt-0.5">{status.error}</p>
            </div>
          </div>
        )}

        {status.success && (
          <div
            role="status"
            className="bg-green-50 border border-green-200 text-green-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
          >
            <div className="flex items-start gap-3">
              <CheckCircle className="w-5 h-5 text-green-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-bold">Berhasil!</p>
                <p className="text-xs mt-0.5">{status.success}</p>
              </div>
            </div>
            {status.checkedInRoomId && (
              <Link
                to={`/room/${status.checkedInRoomId}`}
                className="min-h-10 px-3.5 py-2 bg-green-600 text-white text-xs font-bold rounded-xl hover:bg-green-700 active:scale-95 transition inline-flex items-center justify-center shrink-0"
              >
                Buka Ruangan
              </Link>
            )}
          </div>
        )}

        {/* Kartu Utama: Tab Kamera & Input Manual */}
        <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
          <div
            role="tablist"
            aria-label="Metode Check-in"
            className="grid grid-cols-2 border-b border-gray-100 p-2 gap-2 bg-gray-50/70"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'camera'}
              onClick={() => handleModeChange('camera')}
              className={`min-h-11 py-2.5 px-3 sm:px-4 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition ${
                mode === 'camera'
                  ? 'bg-white text-blue-600 shadow-sm border border-gray-100'
                  : 'text-gray-600 hover:text-gray-900 active:bg-gray-100'
              }`}
            >
              <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Scan Kamera</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'manual'}
              onClick={() => handleModeChange('manual')}
              className={`min-h-11 py-2.5 px-3 sm:px-4 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition ${
                mode === 'manual'
                  ? 'bg-white text-blue-600 shadow-sm border border-gray-100'
                  : 'text-gray-600 hover:text-gray-900 active:bg-gray-100'
              }`}
            >
              <Keyboard className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Input Manual</span>
            </button>
          </div>

          <div className="p-4 sm:p-6">
            {mode === 'camera' ? (
              <div className="space-y-4">
                <div className="relative bg-gray-900 rounded-2xl overflow-hidden min-h-[260px] sm:min-h-[280px] flex items-center justify-center">
                  <div id="qr-reader-region" className="w-full" />
                  {!cameraActive && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-gray-900/95 text-white">
                      <QrCode className="w-12 h-12 text-blue-400 mb-3" aria-hidden="true" />
                      <p className="font-semibold text-sm mb-1">Kamera Belum Aktif</p>
                      <p className="text-xs text-gray-300 max-w-xs">
                        Ketuk tombol di bawah untuk mengaktifkan kamera dan arahkan ke QR Code ruangan.
                      </p>
                    </div>
                  )}
                </div>

                {cameraError && (
                  <p role="alert" className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">
                    {cameraError}
                  </p>
                )}

                <div className="flex gap-3">
                  {!cameraActive ? (
                    <button
                      type="button"
                      onClick={startCamera}
                      disabled={status.loading}
                      className="w-full min-h-12 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60 transition flex items-center justify-center gap-2"
                    >
                      <Camera className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {status.loading ? 'Memverifikasi Check-in...' : 'Mulai Scan Kamera'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="w-full min-h-12 py-3 bg-gray-100 text-gray-700 font-bold rounded-xl hover:bg-gray-200 active:scale-[0.99] transition flex items-center justify-center gap-2"
                    >
                      <CameraOff className="w-4 h-4" aria-hidden="true" />
                      <span>Matikan Kamera</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleManualSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="manual-qr-code"
                    className="block text-sm font-bold text-gray-700 mb-1.5"
                  >
                    Kode Token QR atau ID Ruangan
                  </label>
                  <input
                    id="manual-qr-code"
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="Contoh: 1594d84a-ee75-4d8d-... atau 8"
                    required
                    className="w-full min-h-12 px-4 py-3 rounded-xl border border-gray-200 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none text-base sm:text-sm"
                  />
                  <p className="text-xs text-gray-500 mt-1.5">
                    Gunakan metode ini jika kamera perangkat bermasalah. Validasi GPS tetap berlaku.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={status.loading}
                  className="w-full min-h-12 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60 transition flex items-center justify-center gap-2"
                >
                  <span>
                    {status.loading ? 'Memverifikasi GPS & Check-in...' : 'Verifikasi & Check-in'}
                  </span>
                  {!status.loading && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
