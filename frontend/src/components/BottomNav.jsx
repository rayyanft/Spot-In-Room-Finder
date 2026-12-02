import { Link, useLocation } from 'react-router-dom';
import { Compass, Users, QrCode, Clock, User } from 'lucide-react';

export default function BottomNav() {
  const location = useLocation();
  const pathSaatIni = location.pathname;

  const menuItems = [
    { nama: 'Jelajah', rute: '/', ikon: Compass },
    { nama: 'Teman', rute: '/radar', ikon: Users },
    { nama: 'Scan QR', rute: '/scan', ikon: QrCode },
    { nama: 'Sesi', rute: '/sesi', ikon: Clock },
    { nama: 'Profil', rute: '/profil', ikon: User },
  ];

  return (
    <nav
      aria-label="Navigasi bawah"
      className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-gray-100 pt-1.5 safe-pb pl-[max(0.5rem,var(--spotin-safe-left))] pr-[max(0.5rem,var(--spotin-safe-right))] flex justify-around items-center gap-1 z-50 md:hidden shadow-lg"
    >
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
            className={`flex-1 min-w-[52px] min-h-12 py-1 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition active:scale-95 ${
              apakahAktif
                ? 'text-blue-600 font-semibold bg-blue-50/70'
                : 'text-gray-500 hover:text-gray-800 active:bg-gray-100'
            }`}
          >
            <Ikon className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span className="text-[11px] leading-none truncate max-w-full">{item.nama}</span>
          </Link>
        );
      })}
    </nav>
  );
}
