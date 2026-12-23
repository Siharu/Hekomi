import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getAudioPrefs, playSfx, setAudioVolume, setSfxEnabled, startAmbient } from './audio.js';

const LIBRARY_KEY = 'hekomi_library_v1';
const PROFILE_KEY = 'hekomi_profile_v1';
const JOURNAL_KEY = 'hekomi_journal_v1';
const THEME_KEY = 'hekomi_theme_v1';

const AppContext = createContext(null);

const DEFAULT_PROFILE = {
  displayName: 'Night Owl',
  handle: '@hekomi_watcher',
  bio: 'Tracking seasonal anime, late-night manga chapters, and cozy rewatches.',
  avatarUrl: '',
  bannerUrl: '',
  grid3x3: Array(9).fill(null),
};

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

function loadProfile() {
  try {
    const raw = JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}');
    const grid = Array.isArray(raw.grid3x3) ? raw.grid3x3.slice(0, 9) : [];
    while (grid.length < 9) grid.push(null);
    return { ...DEFAULT_PROFILE, ...raw, grid3x3: grid };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

function loadJournal() {
  try {
    const raw = JSON.parse(localStorage.getItem(JOURNAL_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function resolveTheme(pref) {
  if (pref === 'dawn' || pref === 'midnight') return pref;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches) {
    return 'dawn';
  }
  return 'midnight';
}

export function encodeShelfShareCode(displayName, animeList) {
  const payload = {
    n: String(displayName || 'Friend').slice(0, 32),
    a: (animeList || []).slice(0, 120).map((x) => [
      Number(x.id),
      x.status === 'completed' ? 'c' : x.status === 'watching' ? 'w' : x.status === 'plan_to_watch' ? 'p' : 'o',
      Number(x.score || 0),
    ]),
  };
  const json = JSON.stringify(payload);
  return `HK1:${btoa(unescape(encodeURIComponent(json)))}`;
}

export function decodeShelfShareCode(code) {
  const trimmed = String(code || '').trim();
  if (!trimmed.startsWith('HK1:')) throw new Error('Invalid Hekomi share code (must start with HK1:).');
  const json = decodeURIComponent(escape(atob(trimmed.slice(4))));
  const parsed = JSON.parse(json);
  const statusMap = { c: 'completed', w: 'watching', p: 'plan_to_watch', o: 'paused' };
  return {
    name: parsed.n || 'Hekomi Friend',
    anime: (Array.isArray(parsed.a) ? parsed.a : []).map((row) => ({
      id: Number(row[0]),
      status: statusMap[row[1]] || 'plan_to_watch',
      score: Number(row[2] || 0),
    })),
  };
}

export function parseMalXml(xmlText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(String(xmlText || ''), 'application/xml');
  const nodes = [...doc.querySelectorAll('anime')];
  const mapStatus = (s) => {
    const low = String(s || '').toLowerCase();
    if (low.includes('watching')) return 'watching';
    if (low.includes('completed')) return 'completed';
    if (low.includes('on-hold') || low.includes('paused')) return 'paused';
    if (low.includes('dropped')) return 'dropped';
    return 'plan_to_watch';
  };
  return nodes
    .map((node) => {
      const get = (tag) => node.querySelector(tag)?.textContent?.trim() || '';
      const malId = Number(get('series_animedb_id'));
      const title = get('series_title');
      if (!malId || !title) return null;
      return {
        id: malId,
        malId,
        title,
        cover: '',
        format: get('series_type') || 'TV',
        total: Number(get('series_episodes')) || null,
        status: mapStatus(get('my_status')),
        score: Number(get('my_score')) || 0,
        progress: Number(get('my_watched_episodes')) || 0,
        rewatches: Number(get('my_times_watched')) || 0,
      };
    })
    .filter(Boolean);
}

export function AppProvider({ children }) {
  const [library, setLibrary] = useState(loadLibrary);
  const [profile, setProfile] = useState(loadProfile);
  const [journal, setJournal] = useState(loadJournal);
  const [audio, setAudio] = useState(() => getAudioPrefs());
  const [moodModalOpen, setMoodModalOpen] = useState(false);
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
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    } catch {}
  }, [profile]);

  useEffect(() => {
    try {
      localStorage.setItem(JOURNAL_KEY, JSON.stringify(journal));
    } catch {}
  }, [journal]);

  useEffect(() => {
    const apply = () => {
      const effective = resolveTheme(themePref);
      document.documentElement.dataset.theme = effective;
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) metaTheme.setAttribute('content', effective === 'dawn' ? '#f6f4ef' : '#0c0d11');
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
    playSfx('tick');
    setThemePref((prev) => (prev === 'midnight' ? 'dawn' : prev === 'dawn' ? 'auto' : 'midnight'));
  }, []);

  const toggleSfx = useCallback(() => {
    setAudio((prev) => setSfxEnabled(!prev.sfx));
  }, []);

  const setAmbientMode = useCallback((mode) => {
    startAmbient(mode);
    setAudio(getAudioPrefs());
  }, []);

  const updateVolume = useCallback((vol) => {
    setAudio(setAudioVolume(vol));
  }, []);

  const upsertLibraryItem = useCallback((mediaType, item, patch = {}) => {
    const bucket = mediaType === 'manga' ? 'manga' : 'anime';
    const defaultStatus = bucket === 'manga' ? 'plan_to_read' : 'plan_to_watch';
    const now = Date.now();
    setLibrary((prev) => {
      const list = prev[bucket];
      const idx = list.findIndex((x) => String(x.id) === String(item.id));
      if (idx >= 0) {
        const prevItem = list[idx];
        const nextItem = { ...prevItem, ...patch, updatedAt: now };
        if (patch.status === 'completed' && prevItem.status !== 'completed') {
          playSfx('complete');
        } else if (patch.progress !== undefined || patch.rewatches !== undefined) {
          playSfx('tick');
        }
        const updated = [...list];
        updated[idx] = nextItem;
        return { ...prev, [bucket]: updated };
      }
      playSfx('add');
      const entry = {
        id: item.id,
        malId: item.malId || null,
        slug: item.slug || '',
        title: item.title,
        cover: item.cover || '',
        format: item.format || (bucket === 'manga' ? 'MANGA' : 'TV'),
        total: item.episodes || (Number(item.lastChapter) || item.total || null),
        year: item.seasonYear || item.year || null,
        genres: item.genres || [],
        studios: item.studios || [],
        status: patch.status || defaultStatus,
        score: patch.score ?? 0,
        progress: patch.progress ?? 0,
        rewatches: patch.rewatches ?? 0,
        addedAt: now,
        updatedAt: now,
      };
      return { ...prev, [bucket]: [entry, ...list] };
    });
  }, []);

  const importLibraryBatch = useCallback((animeItems = [], mangaItems = []) => {
    const now = Date.now();
    let added = 0;
    setLibrary((prev) => {
      const mergeBucket = (existing, incoming, defaultStatus) => {
        const map = new Map(existing.map((x) => [String(x.id), x]));
        for (const raw of incoming || []) {
          if (!raw?.id || !raw?.title) continue;
          const key = String(raw.id);
          const cur = map.get(key);
          if (!cur) added += 1;
          map.set(key, {
            id: raw.id,
            malId: raw.malId || cur?.malId || null,
            slug: raw.slug || cur?.slug || '',
            title: raw.title || cur?.title,
            cover: raw.cover || cur?.cover || '',
            format: raw.format || cur?.format || 'TV',
            total: raw.total || cur?.total || null,
            year: raw.year || cur?.year || null,
            genres: raw.genres?.length ? raw.genres : cur?.genres || [],
            studios: raw.studios?.length ? raw.studios : cur?.studios || [],
            status: raw.status || cur?.status || defaultStatus,
            score: raw.score ?? cur?.score ?? 0,
            progress: raw.progress ?? cur?.progress ?? 0,
            rewatches: raw.rewatches ?? cur?.rewatches ?? 0,
            addedAt: cur?.addedAt || now,
            updatedAt: now,
          });
        }
        return [...map.values()];
      };
      return {
        anime: mergeBucket(prev.anime, animeItems, 'plan_to_watch'),
        manga: mergeBucket(prev.manga, mangaItems, 'plan_to_read'),
      };
    });
    playSfx('complete');
    return added;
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

  const updateProfile = useCallback((patch) => {
    setProfile((prev) => ({ ...prev, ...patch }));
  }, []);

  const setGridSlot = useCallback((slotIndex, item) => {
    setProfile((prev) => {
      const next = [...prev.grid3x3];
      next[slotIndex] = item
        ? { id: item.id, title: item.title, cover: item.cover || '', mediaType: item.mediaType || 'anime' }
        : null;
      return { ...prev, grid3x3: next };
    });
    playSfx('tick');
  }, []);

  const addJournalNote = useCallback((mediaType, id, episode, text) => {
    const clean = String(text || '').trim();
    if (!clean) return;
    const key = `${mediaType}:${id}`;
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      episode: Math.max(1, Number(episode) || 1),
      text: clean.slice(0, 600),
      createdAt: Date.now(),
    };
    setJournal((prev) => ({
      ...prev,
      [key]: [entry, ...(prev[key] || [])],
    }));
    playSfx('add');
  }, []);

  const deleteJournalNote = useCallback((mediaType, id, noteId) => {
    const key = `${mediaType}:${id}`;
    setJournal((prev) => ({
      ...prev,
      [key]: (prev[key] || []).filter((n) => n.id !== noteId),
    }));
  }, []);

  const getJournalNotes = useCallback(
    (mediaType, id) => journal[`${mediaType}:${id}`] || [],
    [journal],
  );

  const value = useMemo(
    () => ({
      library,
      profile,
      updateProfile,
      setGridSlot,
      journal,
      addJournalNote,
      deleteJournalNote,
      getJournalNotes,
      importLibraryBatch,
      themePref,
      setThemePref,
      cycleTheme,
      audio,
      toggleSfx,
      setAmbientMode,
      updateVolume,
      moodModalOpen,
      setMoodModalOpen,
      upsertLibraryItem,
      removeLibraryItem,
      getEntry,
      notify,
      toasts,
    }),
    [
      library,
      profile,
      updateProfile,
      setGridSlot,
      journal,
      addJournalNote,
      deleteJournalNote,
      getJournalNotes,
      importLibraryBatch,
      themePref,
      cycleTheme,
      audio,
      toggleSfx,
      setAmbientMode,
      updateVolume,
      moodModalOpen,
      upsertLibraryItem,
      removeLibraryItem,
      getEntry,
      notify,
      toasts,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
