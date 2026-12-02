import Sidebar from './Sidebar';
import TopBar from './Topbar';
import BottomNav from './BottomNav';
import OfflineBanner from './OfflineBanner';

export default function MainLayout({ children }) {
  return (
    <div className="min-h-dvh bg-gray-50/50 flex overflow-x-clip">
      <Sidebar />

      <div className="flex-1 min-w-0 md:ml-64 flex flex-col min-h-dvh main-safe-pb">
        <TopBar />
        <OfflineBanner />

        <main className="flex-1 min-w-0">{children}</main>

        <BottomNav />
      </div>
    </div>
  );
}
