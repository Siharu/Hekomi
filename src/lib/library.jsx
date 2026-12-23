import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const LIBRARY_KEY = 'hekomi_library_v1';
const THEME_KEY = 'hekomi_theme_v1';

const AppContext = createContext(null);

function loadLibrary() {
  try {
    const raw = JSON.parse(localStorage.getItem(LIBRARY_KEY) || '{}');
    return {
      anime: Array.isArray(raw.anime) ? raw.anime : [],
      manga: Array.isArray(raw.manga) ? raw.manga : [],
    };
  } catch {
    return { anime: [], manga: [] };
  }
}

function resolveTheme(pref) {
  if (pref === 'dawn' || pref === 'midnight') return pref;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches) {
    return 'dawn';
  }
  return 'midnight';
}

export function AppProvider({ children }) {
  const [library, setLibrary] = useState(loadLibrary);
  const [themePref, setThemePref] = useState(() => {
    try {
      return localStorage.getItem(THEME_KEY) || 'midnight';
    } catch {
      return 'midnight';
    }
  });
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    try {
      localStorage.setItem(LIBRARY_KEY, JSON.stringify(library));
    } catch {}
  }, [library]);

  useEffect(() => {
    const apply = () => {
      const effective = resolveTheme(themePref);
      document.documentElement.dataset.theme = effective;
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) metaTheme.setAttribute('content', effective === 'dawn' ? '#f6f4ef' : '#080914');
    };
    apply();
    try {
      localStorage.setItem(THEME_KEY, themePref);
    } catch {}
    if (themePref === 'auto' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: light)');
      mq.addEventListener?.('change', apply);
      return () => mq.removeEventListener?.('change', apply);
    }
  }, [themePref]);

  const notify = useCallback((message) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const cycleTheme = useCallback(() => {
    setThemePref((prev) => (prev === 'midnight' ? 'dawn' : prev === 'dawn' ? 'auto' : 'midnight'));
  }, []);

  const upsertLibraryItem = useCallback((mediaType, item, patch = {}) => {
    const bucket = mediaType === 'manga' ? 'manga' : 'anime';
    const defaultStatus = bucket === 'manga' ? 'plan_to_read' : 'plan_to_watch';
    const now = Date.now();
    setLibrary((prev) => {
      const list = prev[bucket];
      const idx = list.findIndex((x) => String(x.id) === String(item.id));
      if (idx >= 0) {
        const updated = [...list];
        updated[idx] = { ...updated[idx], ...patch, updatedAt: now };
        return { ...prev, [bucket]: updated };
      }
      const entry = {
        id: item.id,
        malId: item.malId || null,
        slug: item.slug || '',
        title: item.title,
        cover: item.cover || '',
        format: item.format || (bucket === 'manga' ? 'MANGA' : 'TV'),
        total: item.episodes || (Number(item.lastChapter) || null),
        year: item.seasonYear || item.year || null,
        genres: item.genres || [],
        status: patch.status || defaultStatus,
        score: patch.score ?? 0,
        progress: patch.progress ?? 0,
        addedAt: now,
        updatedAt: now,
      };
      return { ...prev, [bucket]: [entry, ...list] };
    });
  }, []);

  const removeLibraryItem = useCallback((mediaType, id) => {
    const bucket = mediaType === 'manga' ? 'manga' : 'anime';
    setLibrary((prev) => ({
      ...prev,
      [bucket]: prev[bucket].filter((x) => String(x.id) !== String(id)),
    }));
  }, []);

  const getEntry = useCallback(
    (mediaType, id) => {
      const bucket = mediaType === 'manga' ? 'manga' : 'anime';
      return library[bucket].find((x) => String(x.id) === String(id)) || null;
    },
    [library],
  );

  const value = useMemo(
    () => ({
      library,
      themePref,
      setThemePref,
      cycleTheme,
      upsertLibraryItem,
      removeLibraryItem,
      getEntry,
      notify,
      toasts,
    }),
    [library, themePref, cycleTheme, upsertLibraryItem, removeLibraryItem, getEntry, notify, toasts],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
