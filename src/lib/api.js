export async function apiJson(url, options) {
  const res = await fetch(url, {
    headers: { Accept: 'application/json', ...(options?.headers || {}) },
    credentials: 'same-origin',
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function coverSrc(url) {
  if (!url) return '';
  if (url.startsWith('/api/')) return url;
  // Route MangaDex covers through Hekomi's caching image proxy to prevent hotlink blocks
  if (url.includes('uploads.mangadex.org') || url.includes('mangadex.network')) {
    return `/api/img?url=${encodeURIComponent(url)}`;
  }
  return url;
}

export function formatScore(score) {
  if (!score) return null;
  return score > 10 ? (score / 10).toFixed(1) : Number(score).toFixed(1);
}

export function formatSeason(season, year) {
  if (!season && !year) return '—';
  const map = { WINTER: 'Winter', SPRING: 'Spring', SUMMER: 'Summer', FALL: 'Fall' };
  return [map[season] || season, year].filter(Boolean).join(' ');
}

export function formatStatus(status) {
  const map = {
    RELEASING: 'Airing',
    FINISHED: 'Finished',
    NOT_YET_RELEASED: 'Upcoming',
    ONGOING: 'Ongoing',
    COMPLETED: 'Completed',
    HIATUS: 'Hiatus',
    CANCELLED: 'Cancelled',
  };
  return map[String(status || '').toUpperCase()] || status || '—';
}

export function mediaUrl(item) {
  if (!item) return '/discover';
  if (item.mediaType === 'manga' || item.mangadexId) {
    return `/manga/${item.id}`;
  }
  return `/anime/${item.id}${item.slug ? `-${item.slug}` : ''}`;
}
