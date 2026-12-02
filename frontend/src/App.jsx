import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import MainLayout from './components/MainLayout';
import OfflineBanner from './components/OfflineBanner';
import ExploreRooms from './pages/ExploreRooms';
import RoomDetail from './pages/RoomDetail';
import Auth from './pages/SignInLogin';
import ScanQR from './pages/ScanQR';
import RadarTeman from './pages/RadarTeman';
import StudySession from './pages/StudySession';
import Profile from './pages/Profile';
import { initNativeShell, setNativeStatusBarTheme } from './lib/nativeBridge';

function ProtectedRoute({ children }) {
  const user = localStorage.getItem('user');
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function NativeAppRuntime() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    let cleanup = () => {};
    initNativeShell({
      onBackNavigate: () => navigate(-1),
      onDeepLink: (targetPath) => navigate(targetPath),
    }).then((dispose) => {
      cleanup = dispose;
    });
    return () => {
      cleanup();
    };
  }, [navigate]);

  useEffect(() => {
    const isAuthRoute = location.pathname === '/login';
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
    setNativeStatusBarTheme(isAuthRoute && isMobileViewport ? 'blue-surface' : 'light-surface');
  }, [location.pathname]);

  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <NativeAppRuntime />
      <Routes>
        <Route
          path="/login"
          element={
            <div className="min-h-dvh flex flex-col">
              <OfflineBanner />
              <Auth />
            </div>
          }
        />

        <Route
          path="/*"
          element={
            <ProtectedRoute>
              <MainLayout>
                <Routes>
                  <Route path="/" element={<ExploreRooms />} />
                  <Route path="/room/:id" element={<RoomDetail />} />
                  <Route path="/radar" element={<RadarTeman />} />
                  <Route path="/scan" element={<ScanQR />} />
                  <Route path="/sesi" element={<StudySession />} />
                  <Route path="/profil" element={<Profile />} />
                </Routes>
              </MainLayout>
            </ProtectedRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
