import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Compass, Users, QrCode, Clock, User, LogOut } from 'lucide-react';

function readSidebarUser() {
  try {
    const rawUser = localStorage.getItem('user');
    const parsedUser = rawUser ? JSON.parse(rawUser) : null;
    const profileKey = `spotin_profile_${parsedUser?.id ?? parsedUser?.email ?? 'guest'}`;
    const rawProfile = localStorage.getItem(profileKey);
    const parsedProfile = rawProfile ? JSON.parse(rawProfile) : null;

    const name = parsedProfile?.name || parsedUser?.name || parsedUser?.nama || 'Mahasiswa';
    const photo = parsedProfile?.photo || '';
    return { name, photo };
  } catch {
    return { name: 'Mahasiswa', photo: '' };
  }
}

export default function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const pathSaatIni = location.pathname;

  const [userData, setUserData] = useState(readSidebarUser);

  useEffect(() => {
    const syncUser = () => setUserData(readSidebarUser());
    window.addEventListener('spotin-profile-updated', syncUser);
    window.addEventListener('storage', syncUser);
    return () => {
      window.removeEventListener('spotin-profile-updated', syncUser);
      window.removeEventListener('storage', syncUser);
    };
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('user');
    navigate('/login');
  };

  const menuItems = [
    { nama: 'Jelajah ruang', rute: '/', ikon: Compass },
    { nama: 'Radar teman', rute: '/radar', ikon: Users },
    { nama: 'Scan QR', rute: '/scan', ikon: QrCode },
    { nama: 'Sesi belajar', rute: '/sesi', ikon: Clock },
    { nama: 'Profil akun', rute: '/profil', ikon: User },
  ];

  const namaTampil = userData.name || 'Mahasiswa';
  const avatarSrc =
    userData.photo ||
    `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(namaTampil)}`;

  return (
    <aside className="hidden md:flex flex-col w-64 bg-white border-r border-gray-100 min-h-dvh p-6 fixed left-0 top-0 bottom-0 justify-between z-40">
      <div>
        <div className="flex items-center gap-3 mb-8">
          <div className="w-9 h-9 bg-blue-600 rounded-xl flex items-center justify-center text-white font-black text-xl shadow-md shadow-blue-200">
            S
          </div>
          <span className="text-xl font-bold text-gray-900 tracking-tight">Spot-In</span>
        </div>

        <nav aria-label="Menu utama" className="space-y-1.5 mt-4">
          {menuItems.map((item) => {
            const Ikon = item.ikon;
            const apakahAktif =
              item.rute === '/'
                ? pathSaatIni === '/' || pathSaatIni.startsWith('/room/')
                : pathSaatIni === item.rute;
            return (
              <Link
                key={item.nama}
                to={item.rute}
                aria-current={apakahAktif ? 'page' : undefined}
                className={`flex items-center gap-3 px-3 py-2.5 min-h-11 rounded-xl text-sm transition ${
                  apakahAktif
                    ? 'bg-blue-50 text-blue-600 font-semibold'
                    : 'text-gray-600 hover:bg-gray-50 active:bg-gray-100'
                }`}
              >
                <Ikon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.nama}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 pt-4 border-t border-gray-100">
        <div className="flex items-center gap-3 pt-2 border-t border-gray-100">
          <img
            src={avatarSrc}
            alt={`Avatar ${namaTampil}`}
            width="32"
            height="32"
            className="w-8 h-8 rounded-full bg-gray-100 object-cover shrink-0"
          />
          <div className="overflow-hidden flex-1 min-w-0">
            <p className="text-xs font-bold text-gray-800 truncate">{namaTampil}</p>
            <p className="text-[10px] text-gray-500 truncate">Akun mahasiswa</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Keluar dari akun"
            className="min-w-11 min-h-11 flex items-center justify-center text-gray-500 hover:text-red-600 hover:bg-red-50 active:bg-red-100 rounded-xl transition shrink-0"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}
