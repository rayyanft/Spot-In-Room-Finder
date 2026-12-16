function resolveDefaultApiBaseUrl() {
  if (import.meta.env.VITE_API_URL) {
    return String(import.meta.env.VITE_API_URL).replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return `${window.location.protocol}//${window.location.hostname}:5000`;
  }
  return 'http://localhost:5000';
}

export const API_BASE_URL = resolveDefaultApiBaseUrl();

export const FALLBACK_ROOM_IMAGE =
  'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&q=80&w=1200';

const ADMIN_ROLES = new Set(['Admin', 'Asisten Lab', 'admin']);

export function getStoredUser() {
  const raw = localStorage.getItem('user');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function getAuthToken() {
  return localStorage.getItem('spotin_token') || '';
}

export function isAdminUser(user = getStoredUser()) {
  return Boolean(user?.role && ADMIN_ROLES.has(user.role));
}

export function saveAuthSession(user, token) {
  if (user) {
    localStorage.setItem('user', JSON.stringify(user));
  }
  if (token) {
    localStorage.setItem('spotin_token', token);
  }
  window.dispatchEvent(new Event('spotin-profile-updated'));
}

export function updateStoredUser(partial) {
  const current = getStoredUser() || {};
  const merged = { ...current, ...partial };
  localStorage.setItem('user', JSON.stringify(merged));
  window.dispatchEvent(new Event('spotin-profile-updated'));
  return merged;
}

export function clearAuthSession() {
  localStorage.removeItem('user');
  localStorage.removeItem('spotin_token');
}

export function getLocalUserPhoto(user = getStoredUser()) {
  if (!user) return '';
  const key = `spotin_photo_${user.id ?? user.email ?? 'guest'}`;
  return localStorage.getItem(key) || '';
}

export function setLocalUserPhoto(user, dataUrl) {
  if (!user) return;
  const key = `spotin_photo_${user.id ?? user.email ?? 'guest'}`;
  if (dataUrl) {
    localStorage.setItem(key, dataUrl);
  } else {
    localStorage.removeItem(key);
  }
  window.dispatchEvent(new Event('spotin-profile-updated'));
}

export function makeAvatarUrl(name = 'Mahasiswa', customPhoto = '') {
  if (customPhoto) return customPhoto;
  return `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name || 'Mahasiswa')}`;
}

export async function apiFetch(path, options = {}) {
  const token = getAuthToken();
  const headers = { ...(options.headers || {}) };

  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const url = path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
  const response = await fetch(url, {
    ...options,
    headers,
  });

  let data;
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (response.status === 401 && data?.code === 'AUTH_REQUIRED') {
    clearAuthSession();
    window.dispatchEvent(new Event('spotin-auth-expired'));
  }

  return { response, data };
}

export function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function getOccupancyMeta(occupiedCount, capacity, roomStatus = 'available') {
  const occupied = Math.max(0, Number(occupiedCount) || 0);
  const cap = Math.max(1, Number(capacity) || 1);
  const percentage = Math.min(100, Math.round((occupied / cap) * 100));
  const remaining = Math.max(0, cap - occupied);
  const availablePercent = Math.max(0, 100 - percentage);

  if (roomStatus && roomStatus !== 'available') {
    return {
      occupied,
      capacity: cap,
      percentage,
      remaining: 0,
      availablePercent: 0,
      label: 'Ditutup / Kelas',
      badgeClass: 'bg-gray-100 text-gray-700 border-gray-200',
      barClass: 'bg-gray-400',
    };
  }

  let label = 'Lega';
  let badgeClass = 'bg-green-50 text-green-700 border-green-100';
  let barClass = 'bg-blue-600';

  if (percentage >= 100) {
    label = 'Penuh';
    badgeClass = 'bg-red-50 text-red-700 border-red-100';
    barClass = 'bg-red-500';
  } else if (percentage >= 75) {
    label = 'Hampir Penuh';
    badgeClass = 'bg-orange-50 text-orange-700 border-orange-100';
    barClass = 'bg-orange-500';
  }

  return {
    occupied,
    capacity: cap,
    percentage,
    remaining,
    availablePercent,
    label,
    badgeClass,
    barClass,
  };
}

export function formatTimeId(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateTimeId(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDurationBetween(startIso, endInput = null) {
  if (!startIso) return '00:00:00';
  const start = new Date(startIso).getTime();
  const end =
    typeof endInput === 'number'
      ? endInput
      : endInput
        ? new Date(endInput).getTime()
        : Date.now();
  if (Number.isNaN(start) || Number.isNaN(end)) return '00:00:00';

  const totalSeconds = Math.max(0, Math.floor((end - start) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return [hours, minutes, seconds]
    .map((unit) => String(unit).padStart(2, '0'))
    .join(':');
}

export function formatStudyMinutes(totalMinutes) {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  if (mins < 60) return `${mins} mnt`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hours}j ${rem}m` : `${hours} jam`;
}

export function formatRemainingMinutes(seconds) {
  const sec = Math.max(0, Number(seconds) || 0);
  const mins = Math.ceil(sec / 60);
  if (mins <= 1) return '< 1 menit';
  if (mins < 60) return `${mins} menit`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}j ${m}m` : `${h} jam`;
}
