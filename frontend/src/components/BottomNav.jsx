import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Compass, Users, QrCode, Clock, User, ShieldCheck } from 'lucide-react';
import { getStoredUser, isAdminUser } from '../lib/spotInHelpers';

export default function BottomNav() {
  const location = useLocation();
  const pathSaatIni = location.pathname;
  const [isAdmin, setIsAdmin] = useState(() => isAdminUser());

  useEffect(() => {
    const sync = () => setIsAdmin(isAdminUser(getStoredUser()));
    window.addEventListener('spotin-profile-updated', sync);
    return () => window.removeEventListener('spotin-profile-updated', sync);
  }, []);

  const menuItems = [
    { nama: 'Jelajah', rute: '/', ikon: Compass },
    { nama: 'Teman', rute: '/radar', ikon: Users },
    { nama: 'Scan QR', rute: '/scan', ikon: QrCode },
    { nama: 'Sesi', rute: '/sesi', ikon: Clock },
    { nama: 'Profil', rute: '/profil', ikon: User },
  ];

  if (isAdmin) {
    menuItems.push({ nama: 'Admin', rute: '/admin', ikon: ShieldCheck });
  }

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 py-2 px-2 flex justify-around items-center z-50 md:hidden shadow-lg">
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
            className={`flex flex-col items-center gap-1 px-2 py-0.5 rounded-lg ${
              apakahAktif ? 'text-blue-600 font-semibold' : 'text-gray-400'
            }`}
          >
            <Ikon className="w-5 h-5" />
            <span className="text-[10px]">{item.nama}</span>
          </Link>
        );
      })}
    </nav>
  );
}
