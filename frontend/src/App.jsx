import { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import MainLayout from './components/MainLayout';
import ExploreRooms from './pages/ExploreRooms';
import { getStoredUser, getAuthToken } from './lib/spotInHelpers';

const Auth = lazy(() => import('./pages/SignInLogin'));
const RoomDetail = lazy(() => import('./pages/RoomDetail'));
const ScanQR = lazy(() => import('./pages/ScanQR'));
const RadarTeman = lazy(() => import('./pages/RadarTeman'));
const StudySession = lazy(() => import('./pages/StudySession'));
const Profile = lazy(() => import('./pages/Profile'));
const AdminRooms = lazy(() => import('./pages/AdminRooms'));

function PageLoader() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
    </div>
  );
}

function ProtectedRoute({ children }) {
  const navigate = useNavigate();
  const user = getStoredUser();
  const token = getAuthToken();

  useEffect(() => {
    const handleAuthExpired = () => {
      navigate('/login?expired=1', { replace: true });
    };
    window.addEventListener('spotin-auth-expired', handleAuthExpired);
    return () => window.removeEventListener('spotin-auth-expired', handleAuthExpired);
  }, [navigate]);

  if (!user || !token) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/login" element={<Auth />} />

          <Route
            path="/*"
            element={
              <ProtectedRoute>
                <MainLayout>
                  <Suspense fallback={<PageLoader />}>
                    <Routes>
                      <Route path="/" element={<ExploreRooms />} />
                      <Route path="/room/:id" element={<RoomDetail />} />
                      <Route path="/radar" element={<RadarTeman />} />
                      <Route path="/scan" element={<ScanQR />} />
                      <Route path="/sesi" element={<StudySession />} />
                      <Route path="/profil" element={<Profile />} />
                      <Route path="/admin" element={<AdminRooms />} />
                      <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                  </Suspense>
                </MainLayout>
              </ProtectedRoute>
            }
          />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
