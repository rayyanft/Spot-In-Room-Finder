import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Plus,
  Pencil,
  QrCode,
  RefreshCw,
  MapPin,
  Users,
  Lock,
  Unlock,
  Printer,
  Copy,
  Check,
  X,
  Crosshair,
  RotateCcw,
  LogOut,
} from 'lucide-react';
import {
  apiFetch,
  isAdminUser,
  formatTimeId,
} from '../lib/spotInHelpers';

const EMPTY_FORM = {
  id: null,
  room_name: '',
  capacity: 15,
  latitude: '-7.284500',
  longitude: '112.796300',
  radius_tolerance: 20,
  status: 'available',
  facilitiesText: 'Wi-Fi Eduroam, AC Dingin, Stopkontak Meja',
  image_url: '',
};

export default function AdminRooms() {
  const hasAccess = isAdminUser();
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(hasAccess);
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Modal Form Tambah / Edit
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [savingForm, setSavingForm] = useState(false);
  const [gpsGrabbing, setGpsGrabbing] = useState(false);

  // Modal Poster QR
  const [posterRoom, setPosterRoom] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const loadAdminRooms = useCallback(async () => {
    if (!hasAccess) return;
    setLoading(true);
    try {
      const { response, data } = await apiFetch('/api/admin/rooms');
      if (response.ok) {
        setRooms(Array.isArray(data.rooms) ? data.rooms : []);
      } else {
        setFeedback({ type: 'error', text: data.error || 'Gagal memuat data pengelola ruangan.' });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Gagal terhubung ke server.' });
    } finally {
      setLoading(false);
    }
  }, [hasAccess]);

  useEffect(() => {
    if (!hasAccess) return;
    let active = true;
    apiFetch('/api/admin/rooms')
      .then(({ response, data }) => {
        if (!active) return;
        if (response.ok) {
          setRooms(Array.isArray(data.rooms) ? data.rooms : []);
        } else {
          setFeedback({ type: 'error', text: data.error || 'Gagal memuat data pengelola ruangan.' });
        }
      })
      .catch(() => {
        if (active) setFeedback({ type: 'error', text: 'Gagal terhubung ke server.' });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hasAccess]);

  if (!hasAccess) {
    return (
      <div className="min-h-screen bg-gray-50 p-6 md:p-10 flex items-center justify-center">
        <div className="max-w-md w-full bg-white rounded-3xl border border-gray-100 p-8 text-center shadow-xs">
          <div className="w-14 h-14 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-bold text-gray-900 mb-2">Halaman Khusus Pengelola Lab</h1>
          <p className="text-sm text-gray-500 mb-6">
            Aktifkan mode Asisten Lab / Pengelola terlebih dahulu melalui halaman Profil Akun untuk mengelola ruangan dan mencetak poster QR.
          </p>
          <Link
            to="/profil"
            className="inline-flex items-center justify-center px-5 py-3 bg-indigo-600 text-white rounded-xl text-sm font-bold hover:bg-indigo-700 transition"
          >
            Buka Pengaturan Profil
          </Link>
        </div>
      </div>
    );
  }

  const openCreateModal = () => {
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEditModal = (room) => {
    setForm({
      id: room.id,
      room_name: room.room_name || '',
      capacity: room.capacity || 15,
      latitude: String(room.latitude ?? ''),
      longitude: String(room.longitude ?? ''),
      radius_tolerance: room.radius_tolerance || 20,
      status: room.status || 'available',
      facilitiesText: Array.isArray(room.facilities) ? room.facilities.join(', ') : '',
      image_url: room.image_url || '',
    });
    setFormOpen(true);
  };

  const handleGrabCurrentGps = () => {
    if (!navigator.geolocation) {
      setFeedback({ type: 'error', text: 'Perangkat ini tidak mendukung GPS.' });
      return;
    }
    setGpsGrabbing(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          latitude: pos.coords.latitude.toFixed(6),
          longitude: pos.coords.longitude.toFixed(6),
        }));
        setGpsGrabbing(false);
      },
      () => {
        setFeedback({ type: 'error', text: 'Gagal mengambil titik GPS perangkat.' });
        setGpsGrabbing(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveRoom = async (e) => {
    e.preventDefault();
    setSavingForm(true);
    setFeedback({ type: '', text: '' });

    const payload = {
      room_name: form.room_name.trim(),
      capacity: Number.parseInt(form.capacity, 10),
      latitude: Number(form.latitude),
      longitude: Number(form.longitude),
      radius_tolerance: Number.parseInt(form.radius_tolerance, 10) || 20,
      status: form.status,
      facilities: form.facilitiesText
        .split(',')
        .map((f) => f.trim())
        .filter(Boolean),
      image_url: form.image_url.trim(),
    };

    try {
      const isEdit = Boolean(form.id);
      const { response, data } = await apiFetch(
        isEdit ? `/api/admin/rooms/${form.id}` : '/api/admin/rooms',
        {
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) {
        setFeedback({ type: 'error', text: data.error || 'Gagal menyimpan ruangan.' });
      } else {
        setFeedback({ type: 'success', text: data.pesan });
        setFormOpen(false);
        await loadAdminRooms();
      }
    } catch {
      setFeedback({ type: 'error', text: 'Gagal terhubung ke server.' });
    } finally {
      setSavingForm(false);
    }
  };

  const handleToggleStatus = async (room) => {
    const nextStatus = room.status === 'available' ? 'unavailable' : 'available';
    setBusyId(room.id);
    setFeedback({ type: '', text: '' });

    try {
      const { response, data } = await apiFetch(`/api/admin/rooms/${room.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          status: nextStatus,
          end_active_sessions: nextStatus === 'unavailable',
        }),
      });
      if (!response.ok) {
        setFeedback({ type: 'error', text: data.error || 'Gagal mengubah status ruangan.' });
      } else {
        setFeedback({ type: 'success', text: data.pesan });
        window.dispatchEvent(new Event('spotin-session-updated'));
        await loadAdminRooms();
      }
    } catch {
      setFeedback({ type: 'error', text: 'Gagal terhubung ke server.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleRegenerateQr = async (room) => {
    setBusyId(room.id);
    try {
      const { response, data } = await apiFetch(`/api/admin/rooms/${room.id}/regenerate-qr`, {
        method: 'POST',
      });
      if (response.ok && data.room) {
        setPosterRoom((prev) => (prev && prev.id === room.id ? { ...prev, ...data.room } : prev));
        setFeedback({ type: 'success', text: data.pesan });
        await loadAdminRooms();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleForceEndSession = async (sessionId) => {
    setBusyId(`ses-${sessionId}`);
    try {
      const { response, data } = await apiFetch(`/api/admin/sessions/${sessionId}/end`, {
        method: 'POST',
      });
      if (response.ok) {
        setFeedback({ type: 'success', text: data.pesan });
        window.dispatchEvent(new Event('spotin-session-updated'));
        await loadAdminRooms();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyCode = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Abaikan bila clipboard diblokir browser
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 pb-24 md:pb-10">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full mb-2">
              <ShieldCheck className="w-3.5 h-3.5" /> PANEL PENGELOLA RUANGAN
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">
              Kelola Lab & Poster QR
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Atur status ruang belajar saat dipakai kelas, kalibrasi titik GPS, dan cetak poster QR pintu ruangan.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah Ruang
            </button>
            <button
              type="button"
              onClick={loadAdminRooms}
              disabled={loading}
              className="p-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition cursor-pointer"
              title="Segarkan"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {feedback.text && (
          <div
            className={`p-4 rounded-2xl text-sm font-medium border ${
              feedback.type === 'success'
                ? 'bg-green-50 text-green-800 border-green-200'
                : 'bg-red-50 text-red-600 border-red-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {loading ? (
          <div className="py-12 flex justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {rooms.map((room) => {
              const isAvailable = room.status === 'available';
              const activeSessions = Array.isArray(room.active_sessions) ? room.active_sessions : [];

              return (
                <div
                  key={room.id}
                  className="bg-white rounded-3xl border border-gray-100 shadow-xs p-5 md:p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full ${
                            isAvailable
                              ? 'bg-green-50 text-green-700 border border-green-200'
                              : 'bg-gray-100 text-gray-700 border border-gray-200'
                          }`}
                        >
                          {isAvailable ? 'Buka untuk Belajar' : 'Ditutup / Dipakai Kelas'}
                        </span>
                        <h2 className="text-lg font-bold text-gray-900 mt-2">{room.room_name}</h2>
                        <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-blue-600" />
                            {room.occupied_count} / {room.capacity} Kursi
                          </span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                            Radius {room.radius_tolerance}m
                          </span>
                          <span>•</span>
                          <span className="font-mono font-bold text-indigo-700">
                            {room.short_qr_code}
                          </span>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => openEditModal(room)}
                        className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition cursor-pointer"
                        title="Edit ruangan"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Daftar Mahasiswa Aktif di Ruangan Ini */}
                    {activeSessions.length > 0 && (
                      <div className="bg-gray-50 rounded-2xl p-3.5 border border-gray-100 space-y-2">
                        <p className="text-xs font-bold text-gray-700">
                          Sesi Aktif Saat Ini ({activeSessions.length})
                        </p>
                        <div className="space-y-1.5 max-h-36 overflow-y-auto">
                          {activeSessions.map((ses) => (
                            <div
                              key={ses.session_id}
                              className="flex items-center justify-between text-xs bg-white px-3 py-2 rounded-xl border border-gray-100"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-gray-900 truncate">{ses.name}</p>
                                <p className="text-[11px] text-gray-500">
                                  Sejak {formatTimeId(ses.check_in_time)}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleForceEndSession(ses.session_id)}
                                disabled={busyId === `ses-${ses.session_id}`}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 hover:bg-red-50 px-2 py-1 rounded-lg transition cursor-pointer shrink-0"
                              >
                                <LogOut className="w-3 h-3" /> Akhiri
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2.5 pt-3 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => setPosterRoom(room)}
                      className="flex-1 py-2.5 px-3.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold hover:bg-indigo-100 transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <QrCode className="w-4 h-4" />
                      Poster QR & Kode
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleStatus(room)}
                      disabled={busyId === room.id}
                      className={`flex-1 py-2.5 px-3.5 rounded-xl text-xs font-bold transition inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        isAvailable
                          ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                          : 'bg-green-600 text-white hover:bg-green-700'
                      }`}
                    >
                      {isAvailable ? (
                        <>
                          <Lock className="w-3.5 h-3.5" /> Tutup (Dipakai Kelas)
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3.5 h-3.5" /> Buka untuk Belajar
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Tambah / Edit Ruangan */}
      {formOpen && (
        <div
          className="fixed inset-0 z-[100] bg-gray-950/40 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setFormOpen(false);
          }}
        >
          <form
            onSubmit={handleSaveRoom}
            className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 md:p-7 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-gray-900">
                {form.id ? 'Edit Data Ruangan' : 'Tambah Ruangan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-2 text-gray-400 hover:bg-gray-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Nama Ruangan</label>
              <input
                type="text"
                value={form.room_name}
                onChange={(e) => setForm({ ...form, room_name: e.target.value })}
                required
                placeholder="Contoh: Laboratorium Jarkom B302"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Kapasitas Kursi</label>
                <input
                  type="number"
                  min={1}
                  value={form.capacity}
                  onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Radius GPS (meter)</label>
                <input
                  type="number"
                  min={5}
                  max={200}
                  value={form.radius_tolerance}
                  onChange={(e) => setForm({ ...form, radius_tolerance: e.target.value })}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-gray-700">Koordinat GPS Ruangan</label>
                <button
                  type="button"
                  onClick={handleGrabCurrentGps}
                  disabled={gpsGrabbing}
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  {gpsGrabbing ? 'Mengambil GPS...' : 'Gunakan Posisi Saya Saat Ini'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={form.latitude}
                  onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                  placeholder="Latitude (-7.2845)"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono outline-none focus:border-blue-600"
                />
                <input
                  type="text"
                  value={form.longitude}
                  onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                  placeholder="Longitude (112.7963)"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Fasilitas (pisahkan dengan koma)
              </label>
              <input
                type="text"
                value={form.facilitiesText}
                onChange={(e) => setForm({ ...form, facilitiesText: e.target.value })}
                placeholder="Wi-Fi Eduroam, AC Dingin, Stopkontak Meja"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                URL Foto Ruangan (opsional)
              </label>
              <input
                type="text"
                value={form.image_url}
                onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                placeholder="/A234.jpeg atau https://..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-3">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingForm}
                className="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                {savingForm ? 'Menyimpan...' : 'Simpan Ruangan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Cetak Poster QR Ruangan */}
      {posterRoom && (
        <div
          className="fixed inset-0 z-[100] bg-gray-950/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPosterRoom(null);
          }}
        >
          <div className="bg-white rounded-3xl max-w-md w-full p-6 md:p-8 shadow-2xl text-center space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-blue-600 uppercase tracking-wider">
                Poster Check-in Spot-In
              </span>
              <button
                type="button"
                onClick={() => setPosterRoom(null)}
                className="p-1.5 text-gray-400 hover:bg-gray-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="border-2 border-dashed border-blue-200 rounded-3xl p-6 bg-blue-50/30 space-y-4">
              <div>
                <p className="text-xs font-semibold text-gray-500">SCAN UNTUK CHECK-IN RUANGAN</p>
                <h3 className="text-xl font-black text-gray-900 mt-0.5">{posterRoom.room_name}</h3>
              </div>

              <div className="bg-white p-4 rounded-2xl shadow-xs inline-block border border-gray-100">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=8&data=${encodeURIComponent(
                    posterRoom.qr_code_token
                  )}`}
                  alt={`QR ${posterRoom.room_name}`}
                  className="w-48 h-48 mx-auto"
                />
              </div>

              <div>
                <p className="text-[11px] text-gray-500 uppercase font-semibold">
                  Kode Manual (Bila Kamera Bermasalah)
                </p>
                <div className="mt-1 inline-flex items-center gap-2 bg-white border border-gray-200 px-3.5 py-1.5 rounded-xl">
                  <span className="font-mono font-black text-base text-blue-700 tracking-wider">
                    {posterRoom.short_qr_code}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(posterRoom.short_qr_code)}
                    className="text-gray-400 hover:text-blue-600 cursor-pointer"
                    title="Salin kode"
                  >
                    {copiedCode ? (
                      <Check className="w-4 h-4 text-green-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-gray-500">
                Kapasitas {posterRoom.capacity} Kursi • Wajib Aktifkan GPS dalam Radius{' '}
                {posterRoom.radius_tolerance}m
              </p>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2.5 px-4 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Cetak Poster
              </button>
              <button
                type="button"
                onClick={() => handleRegenerateQr(posterRoom)}
                disabled={busyId === posterRoom.id}
                className="py-2.5 px-3.5 bg-gray-100 text-gray-700 rounded-xl text-xs font-semibold hover:bg-gray-200 transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
                title="Ganti QR baru bila kode lama bocor"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Ganti QR
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
