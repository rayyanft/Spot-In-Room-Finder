import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  MapPin,
  Bell,
  Menu,
  X,
  Compass,
  Users,
  QrCode,
  Clock,
  User,
  LogOut,
  ChevronRight,
} from 'lucide-react';
import { buildApiUrl, getStoredUser } from '../lib/spotInHelpers';

function readHeaderUser() {
  try {
    const parsedUser = getStoredUser();
    const profileKey = `spotin_profile_${parsedUser?.id ?? parsedUser?.email ?? 'guest'}`;
    const rawProfile = localStorage.getItem(profileKey);
    const parsedProfile = rawProfile ? JSON.parse(rawProfile) : null;
    return {
      id: parsedUser?.id || null,
      name: parsedProfile?.name || parsedUser?.name || parsedUser?.nama || 'Mahasiswa',
      email: parsedProfile?.email || parsedUser?.email || 'Akun mahasiswa',
      photo: parsedProfile?.photo || '',
    };
  } catch {
    return { id: null, name: 'Mahasiswa', email: 'Akun mahasiswa', photo: '' };
  }
}

export default function TopBar() {
  const location = useLocation();
  const navigate = useNavigate();
  const notifContainerRef = useRef(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userData, setUserData] = useState(readHeaderUser);
  const [quickStatus, setQuickStatus] = useState({
    activeRoomName: '',
    incomingRequests: 0,
  });

  useEffect(() => {
    const syncUser = () => setUserData(readHeaderUser());
    window.addEventListener('spotin-profile-updated', syncUser);
    window.addEventListener('storage', syncUser);
    return () => {
      window.removeEventListener('spotin-profile-updated', syncUser);
      window.removeEventListener('storage', syncUser);
    };
  }, []);

  useEffect(() => {
    if (!userData.id) return;
    let cancelled = false;

    const loadQuickStatus = async () => {
      try {
        const [sessionRes, radarRes] = await Promise.all([
          fetch(buildApiUrl(`/api/sessions/active/${userData.id}`)),
          fetch(buildApiUrl(`/api/friends/radar/${userData.id}`)),
        ]);

        const sessionJson = sessionRes.ok ? await sessionRes.json() : null;
        const radarJson = radarRes.ok ? await radarRes.json() : null;

        if (!cancelled) {
          setQuickStatus({
            activeRoomName: sessionJson?.session?.room_name || '',
            incomingRequests: Array.isArray(radarJson?.incoming_requests)
              ? radarJson.incoming_requests.length
              : 0,
          });
        }
      } catch {
        // Silent when offline; OfflineBanner informs the user.
      }
    };

    loadQuickStatus();
    window.addEventListener('spotin-network-retry', loadQuickStatus);
    return () => {
      cancelled = true;
      window.removeEventListener('spotin-network-retry', loadQuickStatus);
    };
  }, [userData.id, location.pathname]);

  useEffect(() => {
    if (!drawerOpen && !notifOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        setNotifOpen(false);
      }
    };

    const handleHardwareBack = (e) => {
      e.preventDefault();
      setDrawerOpen(false);
      setNotifOpen(false);
    };

    const handlePointerDown = (e) => {
      if (notifOpen && notifContainerRef.current && !notifContainerRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('spotin-hardware-back', handleHardwareBack);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('spotin-hardware-back', handleHardwareBack);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [drawerOpen, notifOpen]);

  const handleLogout = () => {
    setDrawerOpen(false);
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

  const hasNotificationDot = Boolean(quickStatus.activeRoomName) || quickStatus.incomingRequests > 0;
  const avatarSrc =
    userData.photo ||
    `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(userData.name)}`;

  return (
    <>
      <header className="safe-pt bg-white border-b border-gray-100 sticky top-0 z-30">
        <div className="safe-px md:px-8 py-2.5 md:py-3.5 flex items-center justify-between gap-3">
          {/* Mobile Brand + Campus Location */}
          <div className="flex items-center gap-2.5 min-w-0 md:hidden">
            <Link to="/" className="w-8 h-8 bg-blue-600 rounded-xl flex items-center justify-center text-white font-black text-base shadow-sm shadow-blue-200 shrink-0">
              S
            </Link>
            <div className="min-w-0">
              <p className="text-sm font-bold text-gray-900 leading-tight truncate">Spot-In</p>
              <p className="text-[11px] text-gray-500 flex items-center gap-1 truncate">
                <MapPin className="w-3 h-3 text-blue-600 shrink-0" aria-hidden="true" />
                <span className="truncate">ITS - Teknik Komputer</span>
              </p>
            </div>
          </div>

          {/* Desktop Campus Location */}
          <div className="hidden md:flex items-center gap-2 text-gray-600">
            <MapPin className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
            <span className="text-xs font-medium">ITS - Departemen Teknik Komputer</span>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 shrink-0" ref={notifContainerRef}>
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Lihat status notifikasi"
                aria-expanded={notifOpen}
                className="min-w-11 min-h-11 rounded-xl flex items-center justify-center text-gray-500 hover:text-blue-600 hover:bg-gray-50 active:bg-gray-100 transition relative"
              >
                <Bell className="w-5 h-5" aria-hidden="true" />
                {hasNotificationDot && (
                  <span className="absolute top-2.5 right-2.5 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-gray-100 shadow-xl p-4 z-50 space-y-3">
                  <p className="text-xs font-bold text-gray-900 uppercase tracking-wide">
                    Status Aktivitas
                  </p>

                  {quickStatus.activeRoomName ? (
                    <Link
                      to="/sesi"
                      onClick={() => setNotifOpen(false)}
                      className="flex items-center justify-between gap-2 p-3 rounded-xl bg-green-50 border border-green-100 text-xs text-green-800 hover:bg-green-100 transition"
                    >
                      <div>
                        <p className="font-bold">Sesi Belajar Aktif</p>
                        <p className="mt-0.5">{quickStatus.activeRoomName}</p>
                      </div>
                      <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                    </Link>
                  ) : (
                    <p className="text-xs text-gray-500 bg-gray-50 rounded-xl p-3">
                      Belum ada sesi belajar aktif saat ini.
                    </p>
                  )}

                  {quickStatus.incomingRequests > 0 && (
                    <Link
                      to="/radar"
                      onClick={() => setNotifOpen(false)}
                      className="flex items-center justify-between gap-2 p-3 rounded-xl bg-blue-50 border border-blue-100 text-xs text-blue-800 hover:bg-blue-100 transition"
                    >
                      <div>
                        <p className="font-bold">{quickStatus.incomingRequests} Permintaan Teman</p>
                        <p className="mt-0.5">Ketuk untuk meninjau di Radar Teman</p>
                      </div>
                      <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                    </Link>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setNotifOpen(false);
                setDrawerOpen(true);
              }}
              aria-label="Buka menu akun dan navigasi"
              aria-expanded={drawerOpen}
              className="md:hidden min-h-11 px-2.5 rounded-xl border border-gray-100 bg-gray-50/80 hover:bg-gray-100 active:scale-95 transition inline-flex items-center gap-2 text-gray-700"
            >
              <img
                src={avatarSrc}
                alt=""
                width="26"
                height="26"
                className="w-6.5 h-6.5 rounded-full bg-white object-cover"
              />
              <Menu className="w-4 h-4 text-gray-600" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Slide-out Mobile Navigation & Account Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-[70] md:hidden flex justify-end bg-gray-950/40 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi mobile"
            className="w-72 max-w-[85vw] bg-white h-full shadow-2xl border-l border-gray-100 flex flex-col justify-between px-5 pt-[calc(1.25rem+var(--spotin-safe-top))] pb-[calc(1.25rem+var(--spotin-safe-bottom))] overflow-y-auto"
          >
            <div>
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-gray-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 bg-blue-600 rounded-xl flex items-center justify-center text-white font-black text-lg">
                    S
                  </div>
                  <span className="text-lg font-bold text-gray-900 tracking-tight">Spot-In</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Tutup menu"
                  className="min-w-11 min-h-11 rounded-xl flex items-center justify-center text-gray-500 hover:bg-gray-100 active:bg-gray-200 transition"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <div className="flex items-center gap-3 py-4 border-b border-gray-100">
                <img
                  src={avatarSrc}
                  alt={`Avatar ${userData.name}`}
                  width="44"
                  height="44"
                  className="w-11 h-11 rounded-full bg-blue-50 border border-gray-100 object-cover shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-gray-900 truncate">{userData.name}</p>
                  <p className="text-xs text-gray-500 truncate">{userData.email}</p>
                </div>
              </div>

              <nav aria-label="Menu drawer mobile" className="space-y-1.5 mt-4">
                {menuItems.map((item) => {
                  const Ikon = item.ikon;
                  const aktif =
                    item.rute === '/'
                      ? location.pathname === '/' || location.pathname.startsWith('/room/')
                      : location.pathname === item.rute;
                  return (
                    <Link
                      key={item.nama}
                      to={item.rute}
                      onClick={() => setDrawerOpen(false)}
                      aria-current={aktif ? 'page' : undefined}
                      className={`flex items-center gap-3 px-3.5 py-3 min-h-11 rounded-xl text-sm transition ${
                        aktif
                          ? 'bg-blue-50 text-blue-600 font-semibold'
                          : 'text-gray-700 hover:bg-gray-50 active:bg-gray-100'
                      }`}
                    >
                      <Ikon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{item.nama}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="pt-4 border-t border-gray-100">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full min-h-11 px-4 py-2.5 rounded-xl bg-red-50 text-red-600 font-semibold text-sm hover:bg-red-100 active:scale-[0.99] transition flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Keluar dari Akun</span>
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
