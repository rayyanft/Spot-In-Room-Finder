import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Camera,
  Pencil,
  Users,
  Clock3,
  Mail,
  GraduationCap,
  ImagePlus,
  X,
  Save,
  History,
  Eye,
  EyeOff,
  LogOut,
  ShieldCheck,
  CheckCircle,
  KeyRound,
  ArrowRight,
} from 'lucide-react';
import {
  apiFetch,
  getStoredUser,
  updateStoredUser,
  saveAuthSession,
  clearAuthSession,
  isAdminUser,
  getLocalUserPhoto,
  setLocalUserPhoto,
  makeAvatarUrl,
  formatDateTimeId,
  formatTimeId,
  formatDurationBetween,
  formatStudyMinutes,
} from '../lib/spotInHelpers';

const END_REASON_LABELS = {
  manual: 'Check-out Manual',
  timeout: 'Auto-Timeout',
  system: 'Diakhiri Pengelola',
};

export default function Profile() {
  const navigate = useNavigate();
  const initialUser = getStoredUser() || {};
  const userId = initialUser.id;
  const photoInputRef = useRef(null);

  const [profile, setProfile] = useState(() => ({
    name: initialUser.name || initialUser.nama || 'Mahasiswa',
    email: initialUser.email || '-',
    role: initialUser.role || 'Mahasiswa',
    bio: initialUser.bio || '',
    is_visible: initialUser.is_visible !== false,
    photo: getLocalUserPhoto(initialUser),
  }));

  const [stats, setStats] = useState({
    total_friends: 0,
    total_sessions: 0,
    total_study_minutes: 0,
  });
  const [history, setHistory] = useState([]);
  const [loadingData, setLoadingData] = useState(Boolean(userId));

  const [draft, setDraft] = useState(profile);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingVisibility, setTogglingVisibility] = useState(false);
  const [message, setMessage] = useState('');
  const [banner, setBanner] = useState({ type: '', text: '' });

  // Mode Pengelola Lab
  const [showRoleForm, setShowRoleForm] = useState(false);
  const [accessCode, setAccessCode] = useState('');
  const [roleBusy, setRoleBusy] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let active = true;

    Promise.all([
      apiFetch(`/api/profile/${userId}`),
      apiFetch(`/api/sessions/history/${userId}?limit=10`),
    ])
      .then(([profileRes, historyRes]) => {
        if (!active) return;
        if (profileRes.response.ok && profileRes.data.profile) {
          const p = profileRes.data.profile;
          setProfile((prev) => ({
            ...prev,
            name: p.name,
            email: p.email,
            role: p.role || 'Mahasiswa',
            bio: p.bio || '',
            is_visible: p.is_visible !== false,
          }));
          setStats(
            profileRes.data.stats || {
              total_friends: 0,
              total_sessions: 0,
              total_study_minutes: 0,
            }
          );
          updateStoredUser({
            name: p.name,
            email: p.email,
            role: p.role || 'Mahasiswa',
            bio: p.bio || '',
            is_visible: p.is_visible !== false,
          });
        }
        if (historyRes.response.ok) {
          setHistory(Array.isArray(historyRes.data.history) ? historyRes.data.history : []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingData(false);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  const avatar = makeAvatarUrl(profile.name, profile.photo);

  const openEditor = () => {
    setDraft(profile);
    setMessage('');
    setIsEditing(true);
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
        const maxSize = 420;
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

  const saveProfile = async () => {
    const cleanName = draft.name.trim();
    if (cleanName.length < 2) {
      setMessage('Nama minimal 2 karakter.');
      return;
    }

    setSaving(true);
    setMessage('');

    try {
      const { response, data } = await apiFetch('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: cleanName,
          bio: draft.bio.trim(),
          is_visible: draft.is_visible,
        }),
      });

      if (!response.ok) {
        setMessage(data.error || 'Gagal menyimpan profil ke server.');
        return;
      }

      setLocalUserPhoto(getStoredUser(), draft.photo);
      updateStoredUser(data.user);

      setProfile((prev) => ({
        ...prev,
        ...data.user,
        photo: draft.photo,
      }));
      setIsEditing(false);
      setBanner({ type: 'success', text: 'Profil berhasil disimpan ke akun Spot-In kamu!' });
    } catch {
      setMessage('Gagal terhubung ke server.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVisibility = async () => {
    const nextVisible = !profile.is_visible;
    setTogglingVisibility(true);
    setBanner({ type: '', text: '' });

    try {
      const { response, data } = await apiFetch('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({ is_visible: nextVisible }),
      });

      if (response.ok && data.user) {
        setProfile((prev) => ({ ...prev, is_visible: data.user.is_visible }));
        updateStoredUser({ is_visible: data.user.is_visible });
        setBanner({
          type: 'success',
          text: data.user.is_visible
            ? 'Kehadiranmu kini terlihat oleh teman & pengunjung ruangan.'
            : 'Mode Fokus Privat aktif: namamu disembunyikan dari daftar ruangan & Radar Teman (kursi tetap terhitung jujur).',
        });
      } else {
        setBanner({ type: 'error', text: data.error || 'Gagal mengubah pengaturan privasi.' });
      }
    } catch {
      setBanner({ type: 'error', text: 'Gagal terhubung ke server.' });
    } finally {
      setTogglingVisibility(false);
    }
  };

  const handleRoleSwitch = async (targetRole) => {
    setRoleBusy(true);
    setBanner({ type: '', text: '' });
    try {
      const { response, data } = await apiFetch('/api/profile/role', {
        method: 'POST',
        body: JSON.stringify({
          target_role: targetRole,
          access_code: accessCode,
        }),
      });

      if (!response.ok) {
        setBanner({ type: 'error', text: data.error || 'Gagal mengubah peran akun.' });
      } else {
        saveAuthSession(data.user, data.token);
        setProfile((prev) => ({ ...prev, role: data.user.role }));
        setAccessCode('');
        setShowRoleForm(false);
        setBanner({ type: 'success', text: data.pesan });
      }
    } catch {
      setBanner({ type: 'error', text: 'Gagal terhubung ke server.' });
    } finally {
      setRoleBusy(false);
    }
  };

  const handleLogout = () => {
    clearAuthSession();
    navigate('/login');
  };

  const userIsAdmin = isAdminUser(profile);

  return (
    <div className="min-h-screen bg-gray-50/70 px-4 py-6 md:px-8 md:py-9 pb-24 md:pb-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900 md:text-3xl">
              Profil & Privasi Akun
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Kelola identitas, mode privasi kehadiran, dan riwayat belajarmu di Spot-In.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-red-200 text-red-600 rounded-xl text-sm font-bold hover:bg-red-50 transition w-fit cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Keluar Akun
          </button>
        </div>

        {banner.text && (
          <div
            className={`p-4 rounded-2xl text-sm font-medium border flex items-center gap-2 ${
              banner.type === 'success'
                ? 'bg-green-50 text-green-800 border-green-200'
                : 'bg-red-50 text-red-600 border-red-200'
            }`}
          >
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{banner.text}</span>
          </div>
        )}

        {/* Kartu Identitas */}
        <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-xs md:p-7">
          <div className="flex flex-col items-center gap-5 sm:flex-row">
            <div className="relative shrink-0">
              <img
                src={avatar}
                alt="Foto profil"
                className="h-24 w-24 md:h-28 md:w-28 rounded-full border-4 border-blue-50 bg-gray-100 object-cover"
              />
              <button
                type="button"
                onClick={openEditor}
                aria-label="Ubah foto profil"
                className="absolute bottom-0 right-0 rounded-full bg-blue-600 p-2 text-white shadow-md transition hover:bg-blue-700 cursor-pointer"
              >
                <Camera size={15} />
              </button>
            </div>

            <div className="min-w-0 flex-1 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <h2 className="text-xl font-bold text-gray-900 md:text-2xl">{profile.name}</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                  <GraduationCap size={14} /> {profile.role}
                </span>
              </div>
              <p className="mt-1.5 flex items-center justify-center gap-2 text-sm text-gray-500 sm:justify-start">
                <Mail size={15} /> {profile.email}
              </p>
              <p className="mt-2.5 max-w-2xl text-sm leading-6 text-gray-600">
                {profile.bio || 'Belum ada bio. Tambahkan mata kuliah atau topik yang sedang kamu pelajari!'}
              </p>
            </div>

            <button
              type="button"
              onClick={openEditor}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 cursor-pointer shrink-0"
            >
              <Pencil size={15} /> Edit Profil
            </button>
          </div>
        </section>

        {/* Statistik Real-Time dari Database */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard
            icon={Users}
            label="Teman Kampus"
            value={loadingData ? '...' : stats.total_friends}
            note="Terhubung di Radar Teman"
            linkTo="/radar"
          />
          <StatCard
            icon={History}
            label="Total Sesi Check-in"
            value={loadingData ? '...' : stats.total_sessions}
            note="Akumulasi check-in ruangan"
            linkTo="/sesi"
          />
          <StatCard
            icon={Clock3}
            label="Total Waktu Belajar"
            value={loadingData ? '...' : formatStudyMinutes(stats.total_study_minutes)}
            note="Durasi tercatat di kampus"
            linkTo="/sesi"
          />
        </section>

        {/* Pengaturan Mode Privasi Kehadiran (is_visible) */}
        <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-xs md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`p-3 rounded-2xl shrink-0 ${
                profile.is_visible ? 'bg-green-50 text-green-600' : 'bg-gray-100 text-gray-700'
              }`}
            >
              {profile.is_visible ? <Eye className="w-5 h-5" /> : <EyeOff className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="font-bold text-gray-900 text-base">
                {profile.is_visible
                  ? 'Tampilkan Kehadiranku di Radar & Ruangan'
                  : 'Mode Fokus Privat Aktif (Nama Disembunyikan)'}
              </h3>
              <p className="text-xs sm:text-sm text-gray-500 mt-1 max-w-xl">
                {profile.is_visible
                  ? 'Teman kampus dapat melihat ruangan tempat kamu sedang check-in agar mudah belajar bareng.'
                  : 'Saat kamu ingin fokus skripsi/ujian sendiri, namamu disembunyikan dari publik & Radar Teman, tetapi kapasitas kursi ruangan tetap dihitung secara akurat.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleVisibility}
            disabled={togglingVisibility}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold shrink-0 transition cursor-pointer ${
              profile.is_visible
                ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                : 'bg-blue-600 text-white hover:bg-blue-700'
            }`}
          >
            {togglingVisibility
              ? 'Menyimpan...'
              : profile.is_visible
                ? 'Aktifkan Mode Privat'
                : 'Tampilkan Kembali'}
          </button>
        </section>

        {/* Akses Pengelola Lab / Cetak Poster QR */}
        <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-xs md:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="p-3 rounded-2xl bg-indigo-50 text-indigo-600 shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-gray-900 text-base">
                  Akses Asisten Lab & Pengelola Ruangan
                </h3>
                <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                  {userIsAdmin
                    ? 'Akunmu memiliki akses Pengelola untuk mengatur ketersediaan lab, kalibrasi GPS, dan mencetak poster QR ruangan.'
                    : 'Asisten Lab atau Pengurus Himpunan dapat mengaktifkan mode pengelola menggunakan kode akses lab.'}
                </p>
              </div>
            </div>

            {userIsAdmin ? (
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition"
                >
                  Buka Panel Ruangan <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => handleRoleSwitch('Mahasiswa')}
                  disabled={roleBusy}
                  className="px-3 py-2.5 bg-gray-100 text-gray-600 rounded-xl text-xs font-semibold hover:bg-gray-200 transition cursor-pointer"
                >
                  Nonaktifkan
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowRoleForm((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-gray-100 text-gray-700 rounded-xl text-xs font-bold hover:bg-gray-200 transition shrink-0 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {showRoleForm ? 'Tutup' : 'Masukkan Kode Lab'}
              </button>
            )}
          </div>

          {showRoleForm && !userIsAdmin && (
            <div className="mt-4 pt-4 border-t border-gray-100 flex flex-col sm:flex-row gap-2.5">
              <input
                type="password"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                placeholder="Masukkan Kode Akses Pengelola Lab (default kampus: SPOTIN-ITS)"
                className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-indigo-600"
              />
              <button
                type="button"
                onClick={() => handleRoleSwitch('Asisten Lab')}
                disabled={roleBusy || !accessCode.trim()}
                className="px-5 py-2.5 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 disabled:opacity-50 transition cursor-pointer"
              >
                {roleBusy ? 'Memverifikasi...' : 'Aktifkan Mode Asisten Lab'}
              </button>
            </div>
          )}
        </section>

        {/* Riwayat Sesi Asli dari Backend */}
        <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-xs md:p-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-bold text-gray-900">
                <History size={19} className="text-blue-600" /> Riwayat Sesi Spot-In
              </h3>
              <p className="mt-0.5 text-sm text-gray-500">
                Catatan check-in ruangan yang telah kamu selesaikan.
              </p>
            </div>
            <Link to="/sesi" className="text-xs font-bold text-blue-600 hover:underline">
              Lihat Sesi Aktif →
            </Link>
          </div>

          {loadingData ? (
            <div className="py-8 flex justify-center">
              <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-blue-600" />
            </div>
          ) : history.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50/70 px-5 py-10 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                <Clock3 size={23} />
              </div>
              <h4 className="font-semibold text-gray-800">Belum ada riwayat sesi</h4>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-gray-500">
                Lakukan check-in pertamamu lewat menu Scan QR saat belajar di lab atau ruang diskusi kampus.
              </p>
            </div>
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
                      className="font-bold text-gray-900 hover:text-blue-600 transition text-sm"
                    >
                      {item.room_name}
                    </Link>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {formatDateTimeId(item.check_in_time)} — {formatTimeId(item.ended_at)} • Durasi{' '}
                      <span className="font-mono font-semibold text-gray-700">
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
        </section>
      </div>

      {/* Modal Edit Profil */}
      {isEditing && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsEditing(false);
          }}
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl md:p-7">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-gray-900">Edit Profil</h3>
                <p className="mt-1 text-sm text-gray-500">
                  Perubahan nama & bio tersimpan langsung ke database Spot-In.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700 cursor-pointer"
                aria-label="Tutup"
              >
                <X size={20} />
              </button>
            </div>

            <div className="mb-5 flex items-center gap-4">
              <img
                src={makeAvatarUrl(draft.name, draft.photo)}
                alt="Preview foto profil"
                className="h-20 w-20 rounded-full border border-gray-200 bg-gray-50 object-cover"
              />
              <div className="space-y-1.5">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-lg border border-blue-200 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50 cursor-pointer"
                  >
                    <ImagePlus size={15} /> Pilih Foto
                  </button>
                  {draft.photo && (
                    <button
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, photo: '' }))}
                      className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50 cursor-pointer"
                    >
                      Reset Avatar
                    </button>
                  )}
                </div>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handlePhotoChange}
                />
                <p className="text-xs text-gray-400">JPG, PNG, atau WEBP. Maksimal 5 MB.</p>
              </div>
            </div>

            <label className="mb-4 block">
              <span className="mb-1.5 block text-sm font-semibold text-gray-700">Nama Lengkap</span>
              <input
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                placeholder="Masukkan nama lengkap"
              />
            </label>

            <label className="mb-4 block">
              <span className="mb-1.5 block text-sm font-semibold text-gray-700">Email Kampus</span>
              <input
                value={draft.email}
                disabled
                className="w-full cursor-not-allowed rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-500"
              />
            </label>

            <label className="mb-2 block">
              <span className="mb-1.5 block text-sm font-semibold text-gray-700">Bio Singkat</span>
              <textarea
                value={draft.bio}
                onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                rows={3}
                maxLength={250}
                className="w-full resize-y rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                placeholder="Contoh: Semester 5 Teknik Komputer • Sedang garap tugas akhir / praktikum Jarkom"
              />
              <span className="mt-1 block text-right text-xs text-gray-400">
                {draft.bio.length}/250
              </span>
            </label>

            {message && (
              <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{message}</p>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={saveProfile}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
              >
                <Save size={16} /> {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, note, linkTo }) {
  return (
    <Link
      to={linkTo}
      className="rounded-3xl border border-gray-100 bg-white p-5 shadow-xs hover:border-blue-200 transition block"
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-500">{label}</p>
          <p className="mt-1.5 text-2xl md:text-3xl font-black text-gray-900">{value}</p>
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
          <Icon size={21} />
        </div>
      </div>
      <p className="mt-2.5 text-xs text-gray-400">{note}</p>
    </Link>
  );
}
