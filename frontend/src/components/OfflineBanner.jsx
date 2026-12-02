import { useEffect, useState } from 'react';
import { WifiOff, Wifi, RefreshCw } from 'lucide-react';
import { subscribeNetworkStatus } from '../lib/nativeBridge';
import { buildApiUrl } from '../lib/spotInHelpers';

export default function OfflineBanner() {
  const [connected, setConnected] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [reconnectedNotice, setReconnectedNotice] = useState(false);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    let wasOffline = typeof navigator !== 'undefined' ? !navigator.onLine : false;
    let timer = null;

    const unsubscribe = subscribeNetworkStatus(({ connected: isOnline }) => {
      setConnected(isOnline);
      if (!isOnline) {
        wasOffline = true;
        setReconnectedNotice(false);
      } else if (wasOffline) {
        wasOffline = false;
        setReconnectedNotice(true);
        window.dispatchEvent(new Event('spotin-network-retry'));
        clearTimeout(timer);
        timer = setTimeout(() => setReconnectedNotice(false), 3000);
      }
    });

    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  const handleManualRetry = async () => {
    setChecking(true);
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(buildApiUrl('/uji'), { signal: controller.signal });
      clearTimeout(timeoutId);
      if (res.ok) {
        setConnected(true);
        window.dispatchEvent(new Event('spotin-network-retry'));
      }
    } catch {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setConnected(false);
      }
    } finally {
      setChecking(false);
      window.dispatchEvent(new Event('spotin-network-retry'));
    }
  };

  if (connected && !reconnectedNotice) {
    return null;
  }

  if (reconnectedNotice) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="bg-green-600 text-white px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 z-50"
      >
        <Wifi className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Koneksi internet kembali aktif.</span>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="bg-amber-50 border-b border-amber-200 text-amber-950 px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 z-50"
    >
      <div className="flex items-center gap-2 min-w-0">
        <WifiOff className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
        <span className="font-medium">
          Koneksi internet terputus. Menampilkan data tersimpan hingga jaringan kembali aktif.
        </span>
      </div>
      <button
        type="button"
        onClick={handleManualRetry}
        disabled={checking}
        className="min-h-9 px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold inline-flex items-center gap-1.5 hover:bg-amber-100 active:scale-95 transition shrink-0"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
        <span>{checking ? 'Mengecek...' : 'Coba Lagi'}</span>
      </button>
    </div>
  );
}
