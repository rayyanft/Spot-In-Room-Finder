import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { Geolocation } from '@capacitor/geolocation';
import { Network } from '@capacitor/network';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

export function isNativeApp() {
  return Capacitor.isNativePlatform();
}

export function getNativePlatform() {
  return Capacitor.getPlatform();
}

export async function setNativeStatusBarTheme(mode = 'light-surface') {
  if (!Capacitor.isNativePlatform()) return;
  try {
    if (mode === 'blue-surface') {
      await StatusBar.setStyle({ style: Style.Dark });
      await StatusBar.setBackgroundColor({ color: '#1d4ed8' });
    } else {
      await StatusBar.setStyle({ style: Style.Light });
      await StatusBar.setBackgroundColor({ color: '#ffffff' });
    }
  } catch {
    // Android 15+ enforces edge-to-edge system bar backgrounds natively.
  }
}

export async function initNativeShell({ onBackNavigate, onDeepLink } = {}) {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  const handles = [];

  await setNativeStatusBarTheme('light-surface');

  try {
    await SplashScreen.hide({ fadeOutDuration: 200 });
  } catch {
    // Ignore if splash screen was already hidden automatically.
  }

  try {
    const backHandle = await CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      const overlayEvent = new CustomEvent('spotin-hardware-back', { cancelable: true });
      const notHandledByOverlay = window.dispatchEvent(overlayEvent);
      if (!notHandledByOverlay) return;

      const pathname = window.location.pathname;
      const isRootRoute = pathname === '/' || pathname === '/login';

      if (!isRootRoute && (canGoBack || window.history.length > 1)) {
        if (typeof onBackNavigate === 'function') {
          onBackNavigate();
        } else {
          window.history.back();
        }
        return;
      }

      CapacitorApp.minimizeApp().catch(() => {
        CapacitorApp.exitApp();
      });
    });
    handles.push(backHandle);
  } catch {
    // Ignore backButton listener errors on platforms without hardware back.
  }

  try {
    const urlHandle = await CapacitorApp.addListener('appUrlOpen', ({ url }) => {
      if (!url || typeof onDeepLink !== 'function') return;
      try {
        const parsed = new URL(url);
        const targetPath = `${parsed.pathname || '/'}${parsed.search || ''}`;
        onDeepLink(targetPath);
      } catch {
        // Ignore malformed external URLs.
      }
    });
    handles.push(urlHandle);
  } catch {
    // Ignore deep-link listener errors when unsupported.
  }

  return () => {
    handles.forEach((handle) => {
      handle?.remove?.().catch(() => {});
    });
  };
}

export async function requestDeviceLocation({ timeout = 12000 } = {}) {
  if (Capacitor.isNativePlatform()) {
    try {
      let perm = await Geolocation.checkPermissions();
      if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
        perm = await Geolocation.requestPermissions({ permissions: ['location'] });
      }
      if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
        throw new Error(
          'Izin lokasi ditolak. Aktifkan izin lokasi aplikasi di pengaturan perangkat untuk check-in.'
        );
      }

      const position = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout,
        maximumAge: 0,
        enableLocationFallback: true,
      });

      return {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: Math.round(position.coords.accuracy || 0),
      };
    } catch (err) {
      const rawMessage = String(err?.message || '');
      if (rawMessage.includes('Izin lokasi ditolak')) {
        throw err;
      }
      if (/denied|permission/i.test(rawMessage)) {
        throw new Error(
          'Izin lokasi ditolak. Aktifkan izin lokasi aplikasi di pengaturan perangkat untuk check-in.',
          { cause: err }
        );
      }
      if (/disabled|location services/i.test(rawMessage)) {
        throw new Error(
          'Layanan GPS perangkat tidak aktif. Nyalakan lokasi/GPS terlebih dahulu.',
          { cause: err }
        );
      }
      if (/timeout|timed out/i.test(rawMessage)) {
        throw new Error(
          'Waktu permintaan GPS habis. Pastikan berada di area dengan sinyal GPS lalu coba lagi.',
          { cause: err }
        );
      }
      throw new Error('Gagal mendapatkan lokasi GPS perangkat.', { cause: err });
    }
  }

  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Perangkat atau browser kamu tidak mendukung GPS / Geolocation.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: Math.round(position.coords.accuracy),
        });
      },
      (err) => {
        let msg = 'Gagal mendapatkan lokasi GPS.';
        if (err.code === 1) {
          msg = 'Izin lokasi ditolak. Aktifkan izin lokasi untuk check-in.';
        } else if (err.code === 2) {
          msg = 'Sinyal GPS tidak tersedia. Pastikan GPS perangkat aktif.';
        } else if (err.code === 3) {
          msg = 'Waktu permintaan GPS habis. Coba perbarui lokasi lagi.';
        }
        reject(new Error(msg));
      },
      {
        enableHighAccuracy: true,
        timeout,
        maximumAge: 0,
      }
    );
  });
}

export function subscribeNetworkStatus(onChange) {
  let active = true;
  let pluginHandle = null;

  const emit = (status) => {
    if (!active || typeof onChange !== 'function') return;
    onChange(status);
  };

  Network.getStatus()
    .then((status) => {
      emit({
        connected: Boolean(status.connected),
        connectionType: status.connectionType || 'unknown',
      });
    })
    .catch(() => {
      emit({
        connected: typeof navigator !== 'undefined' ? navigator.onLine : true,
        connectionType: 'unknown',
      });
    });

  Network.addListener('networkStatusChange', (status) => {
    emit({
      connected: Boolean(status.connected),
      connectionType: status.connectionType || 'unknown',
    });
  })
    .then((handle) => {
      if (!active) {
        handle.remove().catch(() => {});
      } else {
        pluginHandle = handle;
      }
    })
    .catch(() => {});

  const handleOnline = () => emit({ connected: true, connectionType: 'unknown' });
  const handleOffline = () => emit({ connected: false, connectionType: 'none' });

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  return () => {
    active = false;
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    pluginHandle?.remove?.().catch(() => {});
  };
}
