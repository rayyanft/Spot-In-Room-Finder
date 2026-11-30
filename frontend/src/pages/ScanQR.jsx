import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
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
} from 'lucide-react';
import { API_BASE_URL, getStoredUser } from '../lib/spotInHelpers';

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
    // Bukan URL, gunakan teks mentah langsung
  }
  return trimmed;
}

function getGeolocationErrorMessage(err) {
  if (err?.code === 1) {
    return 'Izin lokasi ditolak. Aktifkan izin lokasi di browser untuk check-in.';
  }
  if (err?.code === 2) {
    return 'Sinyal GPS tidak tersedia. Pastikan GPS perangkat aktif.';
  }
  if (err?.code === 3) {
    return 'Waktu permintaan GPS habis. Coba perbarui lokasi lagi.';
  }
  return 'Gagal mendapatkan lokasi GPS.';
}

async function cleanupScannerInstance(scanner) {
  if (!scanner) return;
  try {
    if (scanner.isScanning) {
      await scanner.stop();
    }
    await Promise.resolve(scanner.clear());
  } catch (err) {
    console.error('Gagal menghentikan kamera:', err);
  }
}

export default function ScanQR() {
  const [searchParams] = useSearchParams();
  const initialRoomId = searchParams.get('roomId') || '';

  const [mode, setMode] = useState(initialRoomId ? 'manual' : 'camera'); // 'camera' | 'manual'
  const [manualCode, setManualCode] = useState(initialRoomId);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const hasGeolocation = typeof navigator !== 'undefined' && Boolean(navigator.geolocation);
  const [gps, setGps] = useState({
    loading: hasGeolocation,
    latitude: null,
    longitude: null,
    accuracy: null,
    error: hasGeolocation ? '' : 'Browser kamu tidak mendukung GPS / Geolocation.',
  });

  const [activeSession, setActiveSession] = useState(null);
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
  const userId = storedUser?.id;

  const fetchActiveSession = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/sessions/active/${userId}`);
      if (res.ok) {
        const data = await res.json();
        setActiveSession(data.session || null);
      }
    } catch (err) {
      console.error('Gagal cek sesi aktif:', err);
    }
  }, [userId]);

  const requestLocation = useCallback(() => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        const msg = 'Browser kamu tidak mendukung GPS / Geolocation.';
        setGps({ loading: false, latitude: null, longitude: null, accuracy: null, error: msg });
        reject(new Error(msg));
        return;
      }

      setGps((prev) => ({ ...prev, loading: true, error: '' }));

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const coords = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: Math.round(position.coords.accuracy),
          };
          setGps({ loading: false, ...coords, error: '' });
          resolve(coords);
        },
        (err) => {
          const msg = getGeolocationErrorMessage(err);
          setGps({ loading: false, latitude: null, longitude: null, accuracy: null, error: msg });
          reject(new Error(msg));
        },
        {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 0,
        }
      );
    });
  }, []);

  const stopCamera = useCallback(async () => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    await cleanupScannerInstance(scanner);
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

      if (!userId) {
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
        const response = await fetch(`${API_BASE_URL}/api/checkin`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: userId,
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
    [userId, requestLocation, fetchActiveSession]
  );

  const startCamera = useCallback(async () => {
    setCameraError('');
    setStatus({ loading: false, error: '', success: '', checkedInRoomId: null });
    await stopCamera();

    try {
      const html5QrCode = new Html5Qrcode('qr-reader-region');
      scannerRef.current = html5QrCode;
      isProcessingScanRef.current = false;

      await html5QrCode.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
            const size = Math.max(150, Math.min(240, Math.floor(minEdge * 0.7)));
            return { width: size, height: size };
          },
        },
        async (decodedText) => {
          if (isProcessingScanRef.current) return;
          isProcessingScanRef.current = true;
          await stopCamera();
          await submitCheckIn(decodedText);
          isProcessingScanRef.current = false;
        },
        () => {
          // Abaikan error per-frame saat QR belum terdeteksi di kamera
        }
      );

      setCameraActive(true);
    } catch (err) {
      console.error('Gagal menyalakan kamera:', err);
      setCameraError(
        'Kamera tidak dapat diakses. Pastikan izin kamera diizinkan atau gunakan tab Input Manual di atas.'
      );
      setCameraActive(false);
      scannerRef.current = null;
    }
  }, [stopCamera, submitCheckIn]);

  useEffect(() => {
    let cancelled = false;

    if (userId) {
      fetch(`${API_BASE_URL}/api/sessions/active/${userId}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!cancelled && data) {
            setActiveSession(data.session || null);
          }
        })
        .catch((err) => {
          console.error('Gagal cek sesi aktif:', err);
        });
    }

    if (hasGeolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (cancelled) return;
          setGps({
            loading: false,
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: Math.round(position.coords.accuracy),
            error: '',
          });
        },
        (err) => {
          if (cancelled) return;
          setGps({
            loading: false,
            latitude: null,
            longitude: null,
            accuracy: null,
            error: getGeolocationErrorMessage(err),
          });
        },
        {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 0,
        }
      );
    }

    return () => {
      cancelled = true;
      const scanner = scannerRef.current;
      scannerRef.current = null;
      cleanupScannerInstance(scanner);
    };
  }, [userId, hasGeolocation]);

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
    if (!activeSession || !userId) return;
    setCheckoutLoading(true);
    setStatus({ loading: false, error: '', success: '', checkedInRoomId: null });

    try {
      const response = await fetch(`${API_BASE_URL}/api/checkout`, {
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
        setStatus({ loading: false, error: data.error || 'Gagal check-out.', success: '', checkedInRoomId: null });
      } else {
        setStatus({ loading: false, error: '', success: data.pesan, checkedInRoomId: null });
        setActiveSession(null);
      }
    } catch {
      setStatus({ loading: false, error: 'Gagal terhubung ke server.', success: '', checkedInRoomId: null });
    } finally {
      setCheckoutLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 pb-24 md:pb-8">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full mb-2">
            <QrCode className="w-3.5 h-3.5" /> CHECK-IN RUANGAN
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
              <p className="text-xs font-bold text-green-700 uppercase tracking-wide">Sesi Aktif Saat Ini</p>
              <p className="font-bold text-gray-900 mt-0.5">{activeSession.room_name}</p>
              <Link
                to={`/room/${activeSession.room_id}`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline mt-1"
              >
                Lihat Detail Ruangan <ExternalLink className="w-3 h-3" />
              </Link>
            </div>
            <button
              onClick={handleCheckout}
              disabled={checkoutLoading}
              className="px-4 py-2 bg-red-600 text-white text-xs font-bold rounded-xl hover:bg-red-700 disabled:opacity-60 transition inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              {checkoutLoading ? 'Memproses...' : 'Check-out'}
            </button>
          </div>
        )}

        {/* Status GPS */}
        <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm flex items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`p-2 rounded-xl shrink-0 ${
                gps.error
                  ? 'bg-red-50 text-red-600'
                  : gps.latitude !== null
                    ? 'bg-green-50 text-green-600'
                    : 'bg-blue-50 text-blue-600'
              }`}
            >
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-gray-900">Verifikasi Lokasi GPS (Ketat)</p>
              {gps.loading ? (
                <p className="text-xs text-gray-500">Mengambil koordinat GPS perangkat...</p>
              ) : gps.error ? (
                <p className="text-xs text-red-600">{gps.error}</p>
              ) : (
                <p className="text-xs text-green-700">
                  Aktif ({gps.latitude.toFixed(6)}, {gps.longitude.toFixed(6)}) • Akurasi ±{gps.accuracy}m
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => requestLocation().catch(() => {})}
            disabled={gps.loading}
            className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition cursor-pointer shrink-0"
            title="Perbarui lokasi GPS"
          >
            <RefreshCw className={`w-4 h-4 ${gps.loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Alert Hasil Check-in */}
        {status.error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4 flex items-start gap-3 text-sm">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Check-in Ditolak</p>
              <p className="text-xs mt-0.5">{status.error}</p>
            </div>
          </div>
        )}

        {status.success && (
          <div className="bg-green-50 border border-green-200 text-green-800 rounded-2xl p-4 flex items-start justify-between gap-3 text-sm">
            <div className="flex items-start gap-3">
              <CheckCircle className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Berhasil!</p>
                <p className="text-xs mt-0.5">{status.success}</p>
              </div>
            </div>
            {status.checkedInRoomId && (
              <Link
                to={`/room/${status.checkedInRoomId}`}
                className="px-3 py-1.5 bg-green-600 text-white text-xs font-bold rounded-lg hover:bg-green-700 transition shrink-0"
              >
                Buka Ruangan
              </Link>
            )}
          </div>
        )}

        {/* Kartu Utama: Tab Kamera & Input Manual */}
        <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="grid grid-cols-2 border-b border-gray-100 p-2 gap-2 bg-gray-50/70">
            <button
              type="button"
              onClick={() => handleModeChange('camera')}
              className={`py-2.5 px-4 rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                mode === 'camera'
                  ? 'bg-white text-blue-600 shadow-sm border border-gray-100'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Camera className="w-4 h-4" />
              Scan Kamera
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('manual')}
              className={`py-2.5 px-4 rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                mode === 'manual'
                  ? 'bg-white text-blue-600 shadow-sm border border-gray-100'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Keyboard className="w-4 h-4" />
              Input Manual
            </button>
          </div>

          <div className="p-6">
            {mode === 'camera' ? (
              <div className="space-y-4">
                <div className="relative bg-gray-900 rounded-2xl overflow-hidden min-h-[280px] flex items-center justify-center">
                  <div id="qr-reader-region" className="w-full" />
                  {!cameraActive && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-gray-900/95 text-white">
                      <QrCode className="w-12 h-12 text-blue-400 mb-3" />
                      <p className="font-semibold text-sm mb-1">Kamera Belum Aktif</p>
                      <p className="text-xs text-gray-400 max-w-xs">
                        Klik tombol di bawah untuk mengaktifkan kamera dan arahkan ke QR Code ruangan.
                      </p>
                    </div>
                  )}
                </div>

                {cameraError && (
                  <p className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">
                    {cameraError}
                  </p>
                )}

                <div className="flex gap-3">
                  {!cameraActive ? (
                    <button
                      type="button"
                      onClick={startCamera}
                      disabled={status.loading}
                      className="w-full py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 disabled:opacity-60 transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      {status.loading ? 'Memverifikasi Check-in...' : 'Mulai Scan Kamera'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="w-full py-3 bg-gray-100 text-gray-700 font-bold rounded-xl hover:bg-gray-200 transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <CameraOff className="w-4 h-4" />
                      Matikan Kamera
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleManualSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-1.5">
                    Kode Token QR atau ID Ruangan
                  </label>
                  <input
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="Contoh: 1594d84a-ee75-4d8d-... atau 8"
                    required
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none text-sm"
                  />
                  <p className="text-xs text-gray-500 mt-1.5">
                    Gunakan metode ini jika kamera perangkat bermasalah. Validasi GPS tetap berlaku.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={status.loading}
                  className="w-full py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 disabled:opacity-60 transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  {status.loading ? 'Memverifikasi GPS & Check-in...' : 'Verifikasi & Check-in'}
                  {!status.loading && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
