import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  Pencil,
  Users,
  UserPlus,
  Clock3,
  Mail,
  GraduationCap,
  ImagePlus,
  X,
  Save,
  History,
  Info,
  LogOut,
  Server,
  RotateCcw,
  Check,
} from 'lucide-react';
import {
  getApiBaseUrl,
  getCustomApiBaseUrl,
  getDefaultApiBaseUrl,
  getStoredUser,
  setCustomApiBaseUrl,
} from '../lib/spotInHelpers';

const getProfileKey = (user) => `spotin_profile_${user?.id ?? user?.email ?? 'guest'}`;

const makeAvatar = (name = 'Mahasiswa') =>
  `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`;

function parseSavedJson(raw) {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function readProfileState() {
  const currentUser = getStoredUser() || {};
  const key = getProfileKey(currentUser);
  const parsed = parseSavedJson(localStorage.getItem(key));
  return {
    key,
    name: parsed.name || currentUser.name || currentUser.nama || 'Mahasiswa',
    email: parsed.email || currentUser.email || '-',
    bio: parsed.bio || '',
    photo: parsed.photo || '',
  };
}

export default function Profile() {
  const navigate = useNavigate();
  const photoInputRef = useRef(null);

  const [profile, setProfile] = useState(readProfileState);
  const [draft, setDraft] = useState(profile);
  const [isEditing, setIsEditing] = useState(false);
  const [message, setMessage] = useState('');

  const [serverInput, setServerInput] = useState(() => getCustomApiBaseUrl() || getApiBaseUrl());
  const [serverFeedback, setServerFeedback] = useState('');

  useEffect(() => {
    const syncFromStorage = () => setProfile(readProfileState());
    window.addEventListener('storage', syncFromStorage);
    return () => window.removeEventListener('storage', syncFromStorage);
  }, []);

  useEffect(() => {
    if (!isEditing) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsEditing(false);
      }
    };

    const handleHardwareBack = (e) => {
      e.preventDefault();
      setIsEditing(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('spotin-hardware-back', handleHardwareBack);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('spotin-hardware-back', handleHardwareBack);
    };
  }, [isEditing]);

  const avatar = profile.photo || makeAvatar(profile.name);

  const openEditor = () => {
    setDraft(profile);
    setMessage('');
    setIsEditing(true);
  };

  const handleLogout = () => {
    localStorage.removeItem('user');
    navigate('/login');
  };

  const handleSaveServerUrl = () => {
    const active = setCustomApiBaseUrl(serverInput);
    setServerInput(active);
    setServerFeedback(`Alamat server disimpan: ${active}`);
    setTimeout(() => setServerFeedback(''), 3000);
  };

  const handleResetServerUrl = () => {
    const fallback = setCustomApiBaseUrl('');
    setServerInput(fallback);
    setServerFeedback(`Alamat server dikembalikan ke default: ${fallback}`);
    setTimeout(() => setServerFeedback(''), 3000);
  };

  const handlePhotoChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setMessage('Pilih file gambar seperti JPG, PNG, atau WEBP.');
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage('Ukuran foto maksimal 5 MB.');
      event.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSize = 480;
        const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        setDraft((current) => ({ ...current, photo: canvas.toDataURL('image/jpeg', 0.82) }));
        setMessage('');
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const saveProfile = () => {
    const name = draft.name.trim();
    if (!name) {
      setMessage('Nama tidak boleh kosong.');
      return;
    }
    const updated = {
      key: profile.key,
      name,
      email: draft.email,
      bio: draft.bio.trim(),
      photo: draft.photo || '',
    };
    try {
      localStorage.setItem(
        profile.key,
        JSON.stringify({
          name: updated.name,
          email: updated.email,
          bio: updated.bio,
          photo: updated.photo,
        })
      );
      const currentUser = getStoredUser() || {};
      localStorage.setItem('user', JSON.stringify({ ...currentUser, name: updated.name }));
      setProfile(updated);
      setIsEditing(false);
      window.dispatchEvent(new Event('spotin-profile-updated'));
    } catch {
      setMessage('Penyimpanan gagal. Coba gunakan foto dengan ukuran lebih kecil.');
    }
  };

  return (
    <div className="min-h-full bg-gray-50/70 px-4 py-6 md:px-8 md:py-9">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 md:mb-7">
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 md:text-3xl">
            Profil Akun
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            Kelola informasi akun dan lihat aktivitasmu di Spot-In.
          </p>
        </div>

        {/* Kartu Identitas */}
        <section className="mb-6 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm md:p-7">
          <div className="flex flex-col items-center gap-5 sm:flex-row">
            <div className="relative shrink-0">
              <img
                src={avatar}
                alt="Foto profil"
                width="112"
                height="112"
                className="h-28 w-28 rounded-full border-4 border-blue-50 bg-gray-100 object-cover"
              />
              <button
                type="button"
                onClick={openEditor}
                aria-label="Ubah foto profil"
                className="absolute -bottom-1 -right-1 min-w-11 min-h-11 rounded-full bg-blue-600 p-2 text-white shadow-md transition hover:bg-blue-700 active:scale-95 flex items-center justify-center"
              >
                <Camera size={17} aria-hidden="true" />
              </button>
            </div>
            <div className="min-w-0 flex-1 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <h2 className="text-xl font-bold text-gray-900 md:text-2xl break-words">
                  {profile.name}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                  <GraduationCap size={14} aria-hidden="true" />
                  <span>Akun Mahasiswa</span>
                </span>
              </div>
              <p className="mt-2 flex items-center justify-center gap-2 text-sm text-gray-500 sm:justify-start break-all">
                <Mail size={15} className="shrink-0" aria-hidden="true" />
                <span>{profile.email}</span>
              </p>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-gray-500">
                {profile.bio ||
                  'Belum ada bio. Ceritakan sedikit tentang dirimu dan aktivitas belajarmu.'}
              </p>
            </div>
            <div className="w-full sm:w-auto flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={openEditor}
                className="min-h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 active:scale-[0.99]"
              >
                <Pencil size={16} aria-hidden="true" />
                <span>Edit Profil</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="min-h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-100 active:scale-[0.99]"
              >
                <LogOut size={16} aria-hidden="true" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </section>

        {/* Statistik */}
        <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StatCard
            icon={Users}
            label="Pengikut"
            value="—"
            note="Fitur radar teman belum terhubung"
          />
          <StatCard
            icon={UserPlus}
            label="Mengikuti"
            value="—"
            note="Fitur radar teman belum terhubung"
          />
        </section>

        {/* Riwayat Sesi */}
        <section className="mb-6 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm md:p-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-bold text-gray-900">
                <History size={19} className="text-blue-600" aria-hidden="true" />
                <span>Riwayat Sesi Spot-In</span>
              </h3>
              <p className="mt-1 text-sm text-gray-500">
                Aktivitas check-in ruangan yang pernah kamu lakukan.
              </p>
            </div>
            <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-500">
              Riwayat aktivitas
            </span>
          </div>

          <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/70 px-5 py-10 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              <Clock3 size={23} aria-hidden="true" />
            </div>
            <h4 className="font-semibold text-gray-800">Belum ada riwayat sesi</h4>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-gray-500">
              Riwayat akan ditampilkan setelah kamu melakukan check-in ke ruangan melalui Scan QR.
              Informasi sesi nantinya dapat berisi nama ruangan, waktu mulai, waktu selesai, dan
              durasi penggunaan.
            </p>
          </div>
          <div className="mt-4 flex items-start gap-2 rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-700">
            <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p>
              Data riwayat sesi belum dapat ditampilkan karena endpoint riwayat check-in belum
              tersedia pada backend project saat ini.
            </p>
          </div>
        </section>

        {/* Pengaturan Koneksi Server Mobile */}
        <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm md:p-7">
          <div className="mb-4">
            <h3 className="flex items-center gap-2 text-base font-bold text-gray-900">
              <Server size={18} className="text-blue-600" aria-hidden="true" />
              <span>Koneksi Server API</span>
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-gray-500">
              Atur alamat backend Spot-In bila menjalankan aplikasi pada HP fisik atau jaringan kampus.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <label htmlFor="profile-server-url" className="sr-only">
              URL Server Backend
            </label>
            <input
              id="profile-server-url"
              type="url"
              value={serverInput}
              onChange={(e) => setServerInput(e.target.value)}
              placeholder={getDefaultApiBaseUrl()}
              className="flex-1 min-h-11 rounded-xl border border-gray-200 px-4 py-2.5 text-sm text-gray-800 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSaveServerUrl}
                className="flex-1 sm:flex-none min-h-11 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 active:scale-95 transition inline-flex items-center justify-center gap-1.5"
              >
                <Check size={16} aria-hidden="true" />
                <span>Simpan</span>
              </button>
              <button
                type="button"
                onClick={handleResetServerUrl}
                className="min-h-11 px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-gray-700 text-sm font-semibold hover:bg-gray-50 active:scale-95 transition inline-flex items-center justify-center gap-1.5"
              >
                <RotateCcw size={15} aria-hidden="true" />
                <span>Default</span>
              </button>
            </div>
          </div>
          {serverFeedback && (
            <p className="mt-2.5 text-xs font-semibold text-green-700">{serverFeedback}</p>
          )}
        </section>
      </div>

      {/* Modal Edit Profil */}
      {isEditing && (
        <div
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-gray-950/40 p-0 sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsEditing(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-profile-heading"
            className="max-h-[88dvh] w-full sm:max-w-lg overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white px-5 pt-5 pb-[calc(1.5rem+var(--spotin-safe-bottom))] sm:p-6 shadow-2xl md:p-7"
          >
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h3 id="edit-profile-heading" className="text-xl font-bold text-gray-900">
                  Edit Profil
                </h3>
                <p className="mt-1 text-sm text-gray-500">
                  Perbarui informasi profil Spot-In kamu.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="min-w-11 min-h-11 rounded-xl p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-700 flex items-center justify-center"
                aria-label="Tutup dialog"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>

            <div className="mb-5 flex items-center gap-4">
              <img
                src={draft.photo || makeAvatar(draft.name)}
                alt="Preview foto profil"
                width="80"
                height="80"
                className="h-20 w-20 rounded-full border border-gray-200 bg-gray-50 object-cover shrink-0"
              />
              <div>
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="min-h-11 inline-flex items-center gap-2 rounded-xl border border-blue-200 px-3.5 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 active:scale-95 transition"
                >
                  <ImagePlus size={16} aria-hidden="true" />
                  <span>Pilih Foto</span>
                </button>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handlePhotoChange}
                />
                <p className="mt-2 text-xs text-gray-500">JPG, PNG, atau WEBP. Maksimal 5 MB.</p>
              </div>
            </div>

            <label htmlFor="profile-name-input" className="mb-4 block">
              <span className="mb-2 block text-sm font-semibold text-gray-700">Nama akun</span>
              <input
                id="profile-name-input"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="w-full min-h-12 rounded-xl border border-gray-200 px-4 py-3 text-base sm:text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                placeholder="Masukkan nama"
              />
            </label>
            <label htmlFor="profile-email-input" className="mb-4 block">
              <span className="mb-2 block text-sm font-semibold text-gray-700">Email</span>
              <input
                id="profile-email-input"
                value={draft.email}
                disabled
                className="w-full min-h-12 cursor-not-allowed rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-base sm:text-sm text-gray-500"
              />
              <span className="mt-1 block text-xs text-gray-500">
                Email mengikuti akun yang digunakan untuk login.
              </span>
            </label>
            <label htmlFor="profile-bio-input" className="mb-2 block">
              <span className="mb-2 block text-sm font-semibold text-gray-700">Bio</span>
              <textarea
                id="profile-bio-input"
                value={draft.bio}
                onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                rows={4}
                maxLength={250}
                className="w-full resize-y rounded-xl border border-gray-200 px-4 py-3 text-base sm:text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                placeholder="Ceritakan tentang dirimu..."
              />
              <span className="mt-1 block text-right text-xs text-gray-500">
                {draft.bio.length}/250
              </span>
            </label>

            {message && (
              <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
                {message}
              </p>
            )}
            <div className="mt-6 flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="min-h-11 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={saveProfile}
                className="min-h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 active:scale-[0.99]"
              >
                <Save size={16} aria-hidden="true" />
                <span>Simpan Perubahan</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, note }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm md:p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-500">{label}</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">{value}</p>
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <Icon size={21} aria-hidden="true" />
        </div>
      </div>
      <p className="mt-3 text-xs text-gray-500">{note}</p>
    </div>
  );
}
