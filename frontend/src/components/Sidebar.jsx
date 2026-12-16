import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Compass, Users, QrCode, Clock, User, LogOut, ShieldCheck } from 'lucide-react';
import {
  getStoredUser,
  clearAuthSession,
  isAdminUser,
  getLocalUserPhoto,
  makeAvatarUrl,
} from '../lib/spotInHelpers';

export default function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const pathSaatIni = location.pathname;

  const [userData, setUserData] = useState(() => getStoredUser() || { name: 'Mahasiswa', role: 'Mahasiswa' });
  const [userPhoto, setUserPhoto] = useState(() => getLocalUserPhoto());

  useEffect(() => {
    const syncProfile = () => {
      const latest = getStoredUser() || { name: 'Mahasiswa', role: 'Mahasiswa' };
      setUserData(latest);
      setUserPhoto(getLocalUserPhoto(latest));
    };
    window.addEventListener('spotin-profile-updated', syncProfile);
    return () => window.removeEventListener('spotin-profile-updated', syncProfile);
  }, []);

  const handleLogout = () => {
    clearAuthSession();
    navigate('/login');
  };

  const menuItems = [
    { nama: 'Jelajah ruang', rute: '/', ikon: Compass },
    { nama: 'Radar teman', rute: '/radar', ikon: Users },
    { nama: 'Scan QR', rute: '/scan', ikon: QrCode },
    { nama: 'Sesi belajar', rute: '/sesi', ikon: Clock },
    { nama: 'Profil akun', rute: '/profil', ikon: User },
  ];

  if (isAdminUser(userData)) {
    menuItems.push({ nama: 'Kelola ruangan', rute: '/admin', ikon: ShieldCheck });
  }

  const namaTampil = userData.name || userData.nama || 'Mahasiswa';
  const roleTampil = userData.role || 'Mahasiswa';

  return (
    <aside className="hidden md:flex flex-col w-64 bg-white border-r border-gray-100 min-h-screen p-6 fixed left-0 top-0 bottom-0 justify-between z-40">
      <div>
        <Link to="/" className="flex items-center gap-3 mb-8">
          <div className="w-9 h-9 bg-blue-600 rounded-xl flex items-center justify-center text-white font-black text-xl shadow-md shadow-blue-200">
            S
          </div>
          <span className="text-xl font-bold text-gray-900 tracking-tight">Spot-In</span>
        </Link>

        <nav className="space-y-1.5 mt-4">
          {menuItems.map((item) => {
            const Ikon = item.ikon;
            const apakahAktif =
              item.rute === '/'
                ? pathSaatIni === '/' || pathSaatIni.startsWith('/room/')
                : pathSaatIni === item.rute;
            return (
              <Link
                key={item.rute}
                to={item.rute}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition ${
                  apakahAktif
                    ? 'bg-blue-50 text-blue-600 font-semibold'
                    : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                <Ikon className="w-4 h-4" />
                <span>{item.nama}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 border-t border-gray-100">
        <div className="flex items-center justify-between gap-2.5">
          <Link to="/profil" className="flex items-center gap-3 min-w-0 flex-1 hover:opacity-85 transition">
            <img
              src={makeAvatarUrl(namaTampil, userPhoto)}
              alt="Avatar"
              className="w-9 h-9 rounded-full bg-gray-100 object-cover shrink-0 border border-gray-100"
            />
            <div className="overflow-hidden">
              <p className="text-xs font-bold text-gray-800 truncate">{namaTampil}</p>
              <p className="text-[10px] text-gray-400 truncate">{roleTampil}</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            title="Keluar / Logout"
            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
