export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export const FALLBACK_ROOM_IMAGE =
  'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&q=80&w=1200';

export function getStoredUser() {
  const raw = localStorage.getItem('user');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function getOccupancyMeta(occupiedCount, capacity) {
  const occupied = Math.max(0, Number(occupiedCount) || 0);
  const cap = Math.max(1, Number(capacity) || 1);
  const percentage = Math.min(100, Math.round((occupied / cap) * 100));
  const remaining = Math.max(0, cap - occupied);
  const availablePercent = Math.max(0, 100 - percentage);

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
