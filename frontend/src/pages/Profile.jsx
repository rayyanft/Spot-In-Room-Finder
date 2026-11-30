import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera, Pencil, Users, UserPlus, Clock3,
  Mail, GraduationCap, ImagePlus, X, Save, History, Info
} from 'lucide-react';

const getCurrentUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null');
  } catch {
    return null;
  }
};

const getProfileKey = (user) => `spotin_profile_${user?.id ?? user?.email ?? 'guest'}`;

const makeAvatar = (name = 'Mahasiswa') =>
  `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`;

export default function Profile() {
  const user = getCurrentUser();
  const profileKey = useMemo(() => getProfileKey(user), [user?.id, user?.email]);
  const photoInputRef = useRef(null);

  const [profile, setProfile] = useState(() => {
    const saved = localStorage.getItem(getProfileKey(getCurrentUser()));
    let parsed = {};
    try { parsed = saved ? JSON.parse(saved) : {}; } catch { parsed = {}; }
    const currentUser = getCurrentUser() || {};
    return {
      name: parsed.name || currentUser.name || currentUser.nama || 'Mahasiswa',
      email: parsed.email || currentUser.email || '-',
      bio: parsed.bio || '',
      photo: parsed.photo || '',
    };
  });
  const [draft, setDraft] = useState(profile);
  const [isEditing, setIsEditing] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const saved = localStorage.getItem(profileKey);
    let parsed = {};
    try { parsed = saved ? JSON.parse(saved) : {}; } catch { parsed = {}; }
    const currentUser = getCurrentUser() || {};
    setProfile({
      name: parsed.name || currentUser.name || currentUser.nama || 'Mahasiswa',
      email: parsed.email || currentUser.email || '-',
      bio: parsed.bio || '',
      photo: parsed.photo || '',
    });
  }, [profileKey]);

  const avatar = profile.photo || makeAvatar(profile.name);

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

    // Resize foto agar tidak terlalu besar saat disimpan di localStorage.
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
    const updated = { ...draft, name, bio: draft.bio.trim() };
    try {
      localStorage.setItem(profileKey, JSON.stringify(updated));
      // Sidebar membaca nama dari object user yang sama.
      const currentUser = getCurrentUser() || {};
      localStorage.setItem('user', JSON.stringify({ ...currentUser, name: updated.name }));
      setProfile(updated);
      setIsEditing(false);
      window.dispatchEvent(new Event('spotin-profile-updated'));
    } catch {
      setMessage('Penyimpanan gagal. Coba gunakan foto dengan ukuran lebih kecil.');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50/70 px-4 py-6 md:px-8 md:py-9">
      <div className="mx-auto max-w-6xl">
        <div className="mb-7">
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 md:text-3xl">Profil Akun</h1>
          <p className="mt-2 text-sm text-gray-500">Kelola informasi akun dan lihat aktivitasmu di Spot-In.</p>
        </div>

        {/* Kartu identitas */}
        <section className="mb-6 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm md:p-7">
          <div className="flex flex-col items-center gap-5 sm:flex-row">
            <div className="relative shrink-0">
              <img src={avatar} alt="Foto profil" className="h-28 w-28 rounded-full border-4 border-blue-50 bg-gray-100 object-cover" />
              <button type="button" onClick={openEditor} aria-label="Ubah foto profil" className="absolute bottom-0 right-0 rounded-full bg-blue-600 p-2 text-white shadow-md transition hover:bg-blue-700">
                <Camera size={16} />
              </button>
            </div>
            <div className="min-w-0 flex-1 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <h2 className="text-xl font-bold text-gray-900 md:text-2xl">{profile.name}</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                  <GraduationCap size={14} /> Akun Mahasiswa
                </span>
              </div>
              <p className="mt-2 flex items-center justify-center gap-2 text-sm text-gray-500 sm:justify-start">
                <Mail size={15} /> {profile.email}
              </p>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-gray-500">
                {profile.bio || 'Belum ada bio. Ceritakan sedikit tentang dirimu dan aktivitas belajarmu.'}
              </p>
            </div>
            <button type="button" onClick={openEditor} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700">
              <Pencil size={16} /> Edit Profil
            </button>
          </div>
        </section>

        {/* Statistik: belum ada sumber data sosial pada backend saat ini */}
        <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StatCard icon={Users} label="Pengikut" value="—" note="Fitur radar teman belum terhubung" />
          <StatCard icon={UserPlus} label="Mengikuti" value="—" note="Fitur radar teman belum terhubung" />
        </section>

        {/* Riwayat sesi sesuai konsep check-in Spot-In */}
        <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm md:p-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-bold text-gray-900">
                <History size={19} className="text-blue-600" /> Riwayat Sesi Spot-In
              </h3>
              <p className="mt-1 text-sm text-gray-500">Aktivitas check-in ruangan yang pernah kamu lakukan.</p>
            </div>
            <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-500">Riwayat aktivitas</span>
          </div>

          <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/70 px-5 py-10 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              <Clock3 size={23} />
            </div>
            <h4 className="font-semibold text-gray-800">Belum ada riwayat sesi</h4>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-gray-500">
              Riwayat akan ditampilkan setelah kamu melakukan check-in ke ruangan melalui Scan QR. Informasi sesi nantinya dapat berisi nama ruangan, waktu mulai, waktu selesai, dan durasi penggunaan.
            </p>
          </div>
          <div className="mt-4 flex items-start gap-2 rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-700">
            <Info size={16} className="mt-0.5 shrink-0" />
            <p>Data riwayat sesi belum dapat ditampilkan karena endpoint riwayat check-in belum tersedia pada backend project saat ini.</p>
          </div>
        </section>
      </div>

      {/* Modal edit profil */}
      {isEditing && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsEditing(false); }}>
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl md:p-7">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-gray-900">Edit Profil</h3>
                <p className="mt-1 text-sm text-gray-500">Perbarui informasi profil Spot-In kamu.</p>
              </div>
              <button type="button" onClick={() => setIsEditing(false)} className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Tutup">
                <X size={20} />
              </button>
            </div>

            <div className="mb-5 flex items-center gap-4">
              <img src={draft.photo || makeAvatar(draft.name)} alt="Preview foto profil" className="h-20 w-20 rounded-full border border-gray-200 bg-gray-50 object-cover" />
              <div>
                <button type="button" onClick={() => photoInputRef.current?.click()} className="inline-flex items-center gap-2 rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50">
                  <ImagePlus size={16} /> Pilih Foto
                </button>
                <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoChange} />
                <p className="mt-2 text-xs text-gray-400">JPG, PNG, atau WEBP. Maksimal 5 MB.</p>
              </div>
            </div>

            <label className="mb-4 block">
              <span className="mb-2 block text-sm font-semibold text-gray-700">Nama akun</span>
              <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" placeholder="Masukkan nama" />
            </label>
            <label className="mb-4 block">
              <span className="mb-2 block text-sm font-semibold text-gray-700">Email</span>
              <input value={draft.email} disabled className="w-full cursor-not-allowed rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-500" />
              <span className="mt-1 block text-xs text-gray-400">Email mengikuti akun yang digunakan untuk login.</span>
            </label>
            <label className="mb-2 block">
              <span className="mb-2 block text-sm font-semibold text-gray-700">Bio</span>
              <textarea value={draft.bio} onChange={(e) => setDraft({ ...draft, bio: e.target.value })} rows={4} maxLength={250} className="w-full resize-y rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" placeholder="Ceritakan tentang dirimu..." />
              <span className="mt-1 block text-right text-xs text-gray-400">{draft.bio.length}/250</span>
            </label>

            {message && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{message}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setIsEditing(false)} className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50">Batal</button>
              <button type="button" onClick={saveProfile} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
                <Save size={16} /> Simpan Perubahan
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
          <Icon size={21} />
        </div>
      </div>
      <p className="mt-3 text-xs text-gray-400">{note}</p>
    </div>
  );
}
