import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Copy,
  Download,
  Edit3,
  HeartHandshake,
  Search,
  Sparkles,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { apiJson, coverSrc, mediaUrl } from '../lib/api.js';
import {
  decodeShelfShareCode,
  encodeShelfShareCode,
  parseMalXml,
  useApp,
} from '../lib/library.jsx';
import { resolveSpriteSrc } from '../components/hekomi-chan/sprites.js';
import { usePageSeo } from '../lib/usePageSeo.js';

function proxyImgForCanvas(url) {
  if (!url) return '';
  if (url.startsWith('/')) return url;
  return `/api/img?url=${encodeURIComponent(url)}`;
}

function loadImageSafe(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawCoverFit(ctx, img, x, y, w, h) {
  const ir = img.width / img.height;
  const tr = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (ir > tr) {
    sw = img.height * tr;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / tr;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function computeArchetype(episodes, completed, avgScore) {
  if (episodes === 0) return { title: 'The Unclassified Night Owl', blurb: 'Add shows or import AniList/MAL to unlock your anime DNA.' };
  if (episodes > 2000) return { title: 'Archivist of the Endless Backlog', blurb: 'You remember seasonal openings from ten years ago.' };
  if (avgScore >= 8.5) return { title: 'The Generous Enthusiast', blurb: 'You bring pure joy to every finale.' };
  if (avgScore > 0 && avgScore <= 6.2) return { title: 'The Discerning Critic', blurb: 'A 9/10 from you is practically a literary award.' };
  if (completed >= 10) return { title: 'Credits-Roller Completionist', blurb: 'You actually finish what you start. Rare species.' };
  return { title: 'Midnight Episode Collector', blurb: 'Just one more episode before sleep… every night.' };
}

function getCurrentVtuberOutfit() {
  try {
    const raw = JSON.parse(localStorage.getItem('hekomi_vtuber_prefs_v1') || '{}');
    return raw.outfit || 'hoodie';
  } catch {
    return 'hoodie';
  }
}

export default function ProfilePage() {
  const {
    library,
    profile,
    updateProfile,
    setGridSlot,
    importLibraryBatch,
    notify,
  } = useApp();

  usePageSeo({
    title: `${profile.displayName || 'My Profile'} — Anime Passport & 3×3 Maker | Hekomi`,
    description: 'Customize your Hekomi anime profile, build a 3×3 favorites grid, import AniList or MAL, and compare watchlist compatibility with friends.',
    canonicalPath: '/profile',
    robots: 'noindex, follow',
  });

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({
    displayName: profile.displayName,
    handle: profile.handle,
    bio: profile.bio,
  });

  // 3x3 picker modal state
  const [activeSlot, setActiveSlot] = useState(null);
  const [slotQuery, setSlotQuery] = useState('');
  const [slotResults, setSlotResults] = useState([]);
  const [slotSearching, setSlotSearching] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);

  // Import state
  const [anilistUser, setAnilistUser] = useState('');
  const [importingAl, setImportingAl] = useState(false);
  const malFileRef = useRef(null);
  const jsonFileRef = useRef(null);

  // 2-Person Compatibility state
  const [friendInput, setFriendInput] = useState('');
  const [comparing, setComparing] = useState(false);
  const [compatResult, setCompatResult] = useState(null);
  const [compatError, setCompatError] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  // Deep Weebology analytics
  const stats = useMemo(() => {
    const anime = library.anime || [];
    const episodes = anime.reduce((sum, a) => sum + Number(a.progress || 0) + Number(a.rewatches || 0) * Number(a.total || a.progress || 0), 0);
    const completed = anime.filter((a) => a.status === 'completed').length;
    const rewatches = anime.reduce((sum, a) => sum + Number(a.rewatches || 0), 0);
    const scored = anime.filter((a) => Number(a.score) > 0);
    const avgScore = scored.length ? scored.reduce((s, a) => s + Number(a.score), 0) / scored.length : 0;
    const hours = Math.round((episodes * 24) / 60);
    const completionRate = anime.length ? Math.round((completed / anime.length) * 100) : 0;

    // Genre counts
    const genreCounts = new Map();
    for (const a of anime) {
      for (const g of a.genres || []) {
        genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
      }
    }
    const topGenres = [...genreCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, count]) => ({ name, count }));

    // Score distribution (1..10)
    const scoreBuckets = Array.from({ length: 10 }, (_, i) => ({ score: i + 1, count: 0 }));
    for (const a of scored) {
      const idx = Math.min(10, Math.max(1, Math.round(Number(a.score)))) - 1;
      scoreBuckets[idx].count += 1;
    }

    // Era breakdown
    const eras = { classic: 0, tens: 0, twenties: 0 };
    for (const a of anime) {
      const y = Number(a.year || 0);
      if (!y) continue;
      if (y < 2010) eras.classic += 1;
      else if (y < 2020) eras.tens += 1;
      else eras.twenties += 1;
    }

    return {
      totalAnime: anime.length,
      totalManga: (library.manga || []).length,
      episodes,
      hours,
      completed,
      rewatches,
      avgScore,
      completionRate,
      topGenres,
      scoreBuckets,
      eras,
      archetype: computeArchetype(episodes, completed, avgScore),
    };
  }, [library]);

  async function searchForSlot(q) {
    setSlotQuery(q);
    if (q.trim().length < 2) {
      setSlotResults([]);
      return;
    }
    setSlotSearching(true);
    try {
      const res = await apiJson(`/api/catalog?type=all&q=${encodeURIComponent(q.trim())}&limit=12`);
      setSlotResults(res.items || []);
    } catch {
      setSlotResults([]);
    } finally {
      setSlotSearching(false);
    }
  }

  function autoFill3x3() {
    const ranked = [...library.anime, ...library.manga]
      .filter((x) => x.cover)
      .sort((a, b) => Number(b.score || 0) - Number(a.score || 0) || Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
      .slice(0, 9);
    if (!ranked.length) {
      notify('Add a few anime or manga to your shelf first to auto-fill your 3×3!');
      return;
    }
    const next = Array(9).fill(null);
    ranked.forEach((item, i) => {
      next[i] = { id: item.id, title: item.title, cover: item.cover, mediaType: item.format === 'MANGA' ? 'manga' : 'anime' };
    });
    updateProfile({ grid3x3: next });
    notify(`Filled ${ranked.length} tiles from your highest-rated shelf items!`);
  }

  async function download3x3Png() {
    setExportingPng(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1180;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#0c0d11';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const pad = 24;
      const gap = 14;
      const tileSize = Math.floor((1080 - pad * 2 - gap * 2) / 3);

      for (let i = 0; i < 9; i++) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const x = pad + col * (tileSize + gap);
        const y = pad + row * (tileSize + gap);

        ctx.fillStyle = '#171923';
        ctx.fillRect(x, y, tileSize, tileSize);

        const slot = profile.grid3x3[i];
        if (slot?.cover) {
          const img = await loadImageSafe(proxyImgForCanvas(slot.cover));
          if (img) {
            drawCoverFit(ctx, img, x, y, tileSize, tileSize);
          }
          // Subtle title bar at bottom of tile
          const grad = ctx.createLinearGradient(x, y + tileSize - 70, x, y + tileSize);
          grad.addColorStop(0, 'rgba(12,13,17,0)');
          grad.addColorStop(1, 'rgba(12,13,17,0.88)');
          ctx.fillStyle = grad;
          ctx.fillRect(x, y + tileSize - 70, tileSize, 70);

          ctx.fillStyle = '#f3f1ea';
          ctx.font = '600 18px "Inter Tight", system-ui, sans-serif';
          const label = slot.title.length > 26 ? `${slot.title.slice(0, 25)}…` : slot.title;
          ctx.fillText(label, x + 12, y + tileSize - 14);
        } else {
          ctx.strokeStyle = 'rgba(255,255,255,0.12)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 1, y + 1, tileSize - 2, tileSize - 2);
        }
      }

      // Editorial Hekomi footer
      ctx.fillStyle = '#f3f1ea';
      ctx.font = '800 32px "Bricolage Grotesque", system-ui, sans-serif';
      ctx.fillText(`${profile.displayName || 'Night Owl'}’s 3×3`, 28, 1126);

      ctx.fillStyle = '#8b90a0';
      ctx.font = '500 18px "JetBrains Mono", monospace';
      ctx.fillText('MADE WITH HEKOMI へこみ · hekomi.vercel.app', 28, 1156);

      const link = document.createElement('a');
      link.download = `hekomi-3x3-${(profile.displayName || 'anime').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      notify('Downloaded your 3×3 PNG!');
    } catch {
      notify('Could not export PNG — please try again.');
    } finally {
      setExportingPng(false);
    }
  }

  async function downloadTasteCardPng() {
    setExportingPng(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 630;
      const ctx = canvas.getContext('2d');

      // Deep editorial canvas
      const bgGrad = ctx.createLinearGradient(0, 0, 1200, 630);
      bgGrad.addColorStop(0, '#0c0d11');
      bgGrad.addColorStop(1, '#151826');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 1200, 630);

      // Subtle crimson accent top rule
      ctx.fillStyle = '#e84855';
      ctx.fillRect(0, 0, 1200, 6);

      ctx.fillStyle = '#73d4a8';
      ctx.font = '700 18px "JetBrains Mono", monospace';
      ctx.fillText('HEKOMI ANIME PASSPORT · へこみ', 56, 72);

      ctx.fillStyle = '#f3f1ea';
      ctx.font = '800 54px "Bricolage Grotesque", system-ui, sans-serif';
      ctx.fillText(profile.displayName || 'Night Owl', 56, 138);

      ctx.fillStyle = '#a0a6b8';
      ctx.font = '500 22px "Inter Tight", system-ui, sans-serif';
      ctx.fillText(`${profile.handle || '@hekomi_watcher'}  ·  ${stats.archetype.title}`, 56, 178);

      // Stats blocks
      const boxes = [
        { k: 'EPISODES', v: stats.episodes.toLocaleString() },
        { k: 'HOURS', v: `${stats.hours.toLocaleString()}h` },
        { k: 'COMPLETED', v: String(stats.completed) },
        { k: 'MEAN SCORE', v: stats.avgScore ? stats.avgScore.toFixed(1) : '—' },
      ];
      boxes.forEach((b, i) => {
        const bx = 56 + i * 190;
        const by = 224;
        ctx.fillStyle = '#171923';
        ctx.fillRect(bx, by, 174, 108);
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.strokeRect(bx, by, 174, 108);
        ctx.fillStyle = '#8b90a0';
        ctx.font = '600 14px "JetBrains Mono", monospace';
        ctx.fillText(b.k, bx + 18, by + 34);
        ctx.fillStyle = '#f3f1ea';
        ctx.font = '800 38px "Bricolage Grotesque", system-ui, sans-serif';
        ctx.fillText(b.v, bx + 18, by + 84);
      });

      // Top genres line
      const genresLine = stats.topGenres.length
        ? `TOP GENRES: ${stats.topGenres.slice(0, 5).map((g) => g.name).join(' · ')}`
        : 'TOP GENRES: Building shelf on Hekomi';
      ctx.fillStyle = '#c5c9d6';
      ctx.font = '600 17px "JetBrains Mono", monospace';
      ctx.fillText(genresLine, 56, 384);

      // Top 4 covers preview
      const picks = (profile.grid3x3.filter(Boolean).length ? profile.grid3x3.filter(Boolean) : library.anime)
        .filter((x) => x.cover)
        .slice(0, 4);
      for (let i = 0; i < picks.length; i++) {
        const img = await loadImageSafe(proxyImgForCanvas(picks[i].cover));
        if (img) {
          drawCoverFit(ctx, img, 56 + i * 124, 412, 108, 152);
        }
      }

      // VTuber Hekomi-chan portrait on right
      const vtuberImg = await loadImageSafe(resolveSpriteSrc(getCurrentVtuberOutfit(), 'idle'));
      if (vtuberImg) {
        const h = 490;
        const w = (vtuberImg.width / vtuberImg.height) * h;
        ctx.drawImage(vtuberImg, 1140 - w, 600 - h, w, h);
      }

      ctx.fillStyle = '#8b90a0';
      ctx.font = '500 16px "JetBrains Mono", monospace';
      ctx.fillText('hekomi.vercel.app', 56, 600);

      const link = document.createElement('a');
      link.download = `hekomi-passport-${(profile.displayName || 'profile').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      notify('Downloaded your Hekomi Anime Passport PNG!');
    } catch {
      notify('Could not export Taste Card PNG.');
    } finally {
      setExportingPng(false);
    }
  }

  async function handleAniListImport(e) {
    e.preventDefault();
    if (!anilistUser.trim()) return;
    setImportingAl(true);
    try {
      const data = await apiJson(`/api/anilist/user/${encodeURIComponent(anilistUser.trim())}`);
      importLibraryBatch(data.anime || [], data.manga || []);
      if (data.user) {
        updateProfile({
          displayName: profile.displayName === 'Night Owl' ? data.user.name : profile.displayName,
          handle: profile.handle === '@hekomi_watcher' ? `@${data.user.name}` : profile.handle,
          avatarUrl: profile.avatarUrl || data.user.avatar || '',
          bannerUrl: profile.bannerUrl || data.user.banner || '',
        });
      }
      notify(`Imported ${data.anime?.length || 0} anime & ${data.manga?.length || 0} manga from AniList (${data.user?.name})!`);
      setAnilistUser('');
    } catch (err) {
      notify(err.message || 'Could not import AniList user.');
    } finally {
      setImportingAl(false);
    }
  }

  async function handleMalXmlUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseMalXml(text);
      if (!parsed.length) throw new Error('No <anime> entries found in XML file.');
      importLibraryBatch(parsed, []);
      notify(`Imported ${parsed.length} anime from MyAnimeList XML!`);
    } catch (err) {
      notify(err.message || 'Invalid MAL XML export.');
    } finally {
      e.target.value = '';
    }
  }

  function handleJsonExport() {
    const payload = {
      exportedAt: new Date().toISOString(),
      version: 2,
      profile,
      library,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hekomi-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported Hekomi JSON backup.');
  }

  async function handleJsonImport(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      importLibraryBatch(parsed.library?.anime || [], parsed.library?.manga || []);
      if (parsed.profile) updateProfile(parsed.profile);
      notify('Restored your Hekomi backup!');
    } catch {
      notify('Invalid Hekomi JSON backup file.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleCompareFriend(e) {
    e.preventDefault();
    const input = friendInput.trim();
    if (!input) return;
    setComparing(true);
    setCompatError('');
    setCompatResult(null);

    try {
      let friendName = input;
      let friendAnime = [];

      if (input.startsWith('HK1:')) {
        const decoded = decodeShelfShareCode(input);
        friendName = decoded.name;
        friendAnime = decoded.anime;
      } else {
        const data = await apiJson(`/api/anilist/user/${encodeURIComponent(input)}`);
        friendName = data.user?.name || input;
        friendAnime = data.anime || [];
      }

      const myMap = new Map(library.anime.map((a) => [Number(a.id), a]));
      const shared = [];
      const sharedPtw = [];
      let scoreDiffSum = 0;
      let bothScored = 0;

      for (const fa of friendAnime) {
        const mine = myMap.get(Number(fa.id));
        if (!mine) continue;
        const entry = {
          id: mine.id,
          slug: mine.slug || 'series',
          title: mine.title || fa.title,
          cover: mine.cover || fa.cover || '',
          myStatus: mine.status,
          friendStatus: fa.status,
          myScore: Number(mine.score || 0),
          friendScore: Number(fa.score || 0),
        };
        shared.push(entry);
        if (
          (mine.status === 'plan_to_watch' || mine.status === 'watching') &&
          (fa.status === 'plan_to_watch' || fa.status === 'watching')
        ) {
          sharedPtw.push(entry);
        }
        if (entry.myScore > 0 && entry.friendScore > 0) {
          scoreDiffSum += Math.abs(entry.myScore - entry.friendScore);
          bothScored += 1;
        }
      }

      // Compute compatibility %
      let compatPct = 50;
      if (bothScored > 0) {
        const avgDiff = scoreDiffSum / bothScored;
        compatPct = Math.round(Math.max(12, Math.min(99, 100 - avgDiff * 11)));
      } else if (shared.length > 0) {
        const union = new Set([...library.anime.map((a) => Number(a.id)), ...friendAnime.map((a) => Number(a.id))]).size;
        compatPct = Math.round(Math.min(95, 45 + (shared.length / Math.max(1, union)) * 120));
      } else {
        compatPct = 20;
      }

      const sharedFavorites = [...shared]
        .sort((a, b) => (b.myScore + b.friendScore) - (a.myScore + a.friendScore))
        .slice(0, 6);

      setCompatResult({
        friendName,
        friendTotal: friendAnime.length,
        sharedCount: shared.length,
        compatPct,
        sharedPtw: sharedPtw.slice(0, 8),
        sharedFavorites,
      });
    } catch (err) {
      setCompatError(err.message || 'Could not load friend list.');
    } finally {
      setComparing(false);
    }
  }

  function copyMyShareCode() {
    const code = encodeShelfShareCode(profile.displayName, library.anime);
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(true);
    notify('Copied your Hekomi Shelf Share Code! Send it to a friend to compare lists.');
    setTimeout(() => setCopiedCode(false), 2500);
  }

  const maxGenre = Math.max(1, ...(stats.topGenres.map((g) => g.count)));
  const maxScoreBucket = Math.max(1, ...(stats.scoreBuckets.map((b) => b.count)));
  const bannerImg = profile.bannerUrl || library.anime.find((a) => a.cover)?.cover || '';
  const vtuberSrc = resolveSpriteSrc(getCurrentVtuberOutfit(), 'idle');

  return (
    <div>
      {/* ── Profile Passport Hero ── */}
      <section className="profile-hero">
        <div className="profile-banner">
          {bannerImg && <img src={coverSrc(bannerImg)} alt="" referrerPolicy="no-referrer" />}
        </div>

        <div className="profile-hero-body">
          <div className="profile-identity">
            <div className="profile-avatar">
              {profile.avatarUrl ? (
                <img src={coverSrc(profile.avatarUrl)} alt={profile.displayName} referrerPolicy="no-referrer" />
              ) : (
                <img src={vtuberSrc} alt="Hekomi-chan avatar" className="profile-avatar-vtuber" />
              )}
            </div>

            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                <span className="pill pill-mint">
                  <Sparkles size={11} /> {stats.archetype.title}
                </span>
                <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>
                  {profile.handle}
                </span>
              </div>
              <h1 style={{ fontSize: 'clamp(26px, 3.6vw, 38px)', marginTop: 6 }}>{profile.displayName}</h1>
              <p style={{ margin: '6px 0 0', color: 'var(--text-2)', maxWidth: 600, fontSize: 14 }}>
                {profile.bio}
              </p>
            </div>
          </div>

          <div className="profile-hero-actions">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setDraft({ displayName: profile.displayName, handle: profile.handle, bio: profile.bio });
                setEditing((v) => !v);
              }}
            >
              <Edit3 size={14} /> {editing ? 'Cancel' : 'Edit profile'}
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={exportingPng}
              onClick={downloadTasteCardPng}
            >
              <Download size={14} /> Export Passport PNG
            </button>
          </div>
        </div>

        {editing && (
          <form
            className="profile-edit-form"
            onSubmit={(e) => {
              e.preventDefault();
              updateProfile({
                displayName: draft.displayName.trim() || 'Night Owl',
                handle: draft.handle.trim() || '@hekomi_watcher',
                bio: draft.bio.trim(),
              });
              setEditing(false);
              notify('Saved profile changes.');
            }}
          >
            <div className="profile-edit-grid">
              <label>
                <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>DISPLAY NAME</span>
                <input
                  type="text"
                  value={draft.displayName}
                  maxLength={32}
                  onChange={(e) => setDraft((d) => ({ ...d, displayName: e.target.value }))}
                />
              </label>
              <label>
                <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>HANDLE</span>
                <input
                  type="text"
                  value={draft.handle}
                  maxLength={28}
                  onChange={(e) => setDraft((d) => ({ ...d, handle: e.target.value }))}
                />
              </label>
              <label style={{ gridColumn: '1 / -1' }}>
                <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>BIO</span>
                <input
                  type="text"
                  value={draft.bio}
                  maxLength={180}
                  onChange={(e) => setDraft((d) => ({ ...d, bio: e.target.value }))}
                />
              </label>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button type="submit" className="btn btn-primary btn-sm">Save profile</button>
              <button type="button" className="btn btn-sm" onClick={() => setEditing(false)}>Cancel</button>
            </div>
          </form>
        )}
      </section>

      {/* ── Deep Weebology Analytics ── */}
      <section className="section">
        <div className="section-head">
          <div>
            <span className="eyebrow">01 / Weebology DNA</span>
            <h2>Watching statistics</h2>
          </div>
          <Link to="/library" className="btn btn-sm">Open full shelf</Link>
        </div>

        <div className="weebology-grid">
          <div className="weeb-card">
            <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>EPISODES WATCHED</span>
            <strong>{stats.episodes.toLocaleString()}</strong>
            <span style={{ fontSize: 12, color: 'var(--text-2)' }}>~{stats.hours.toLocaleString()} hours · {stats.rewatches} rewatches</span>
          </div>
          <div className="weeb-card">
            <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>COMPLETION RATE</span>
            <strong>{stats.completionRate}%</strong>
            <span style={{ fontSize: 12, color: 'var(--text-2)' }}>{stats.completed} completed / {stats.totalAnime} anime</span>
          </div>
          <div className="weeb-card">
            <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>MEAN SCORE</span>
            <strong>{stats.avgScore ? stats.avgScore.toFixed(2) : '—'}</strong>
            <span style={{ fontSize: 12, color: 'var(--text-2)' }}>{stats.totalManga} manga tracked</span>
          </div>
          <div className="weeb-card">
            <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>ERA SPLIT</span>
            <strong style={{ fontSize: 18 }}>
              {stats.eras.classic} / {stats.eras.tens} / {stats.eras.twenties}
            </strong>
            <span style={{ fontSize: 12, color: 'var(--text-2)' }}>&lt;2010 · 2010s · 2020s</span>
          </div>
        </div>

        <div className="profile-charts-grid">
          <div className="info-card">
            <h3 style={{ fontSize: 16, marginBottom: 12 }}>Genre affinity</h3>
            {stats.topGenres.length === 0 ? (
              <p style={{ color: 'var(--muted)', fontSize: 13, margin: 0 }}>
                Add anime to your library or import AniList to see your genre breakdown.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {stats.topGenres.map((g) => (
                  <div key={g.name} className="stat-bar-row">
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{g.name}</span>
                    <div className="stat-bar-track">
                      <div className="stat-bar-fill" style={{ width: `${Math.round((g.count / maxGenre) * 100)}%` }} />
                    </div>
                    <span className="mono" style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'right' }}>{g.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="info-card">
            <h3 style={{ fontSize: 16, marginBottom: 12 }}>Score distribution (1–10)</h3>
            <div className="score-hist">
              {stats.scoreBuckets.map((b) => (
                <div key={b.score} className="score-hist-col" title={`Score ${b.score}: ${b.count} titles`}>
                  <div className="score-hist-bar-wrap">
                    <div
                      className="score-hist-bar"
                      style={{ height: `${b.count ? Math.max(12, Math.round((b.count / maxScoreBucket) * 100)) : 4}%`, opacity: b.count ? 1 : 0.25 }}
                    />
                  </div>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{b.score}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Built-in 3x3 Favorites Grid Maker ── */}
      <section className="section">
        <div className="section-head">
          <div>
            <span className="eyebrow">02 / Showcase</span>
            <h2>3×3 Favorites Grid Maker</h2>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button type="button" className="btn btn-sm" onClick={autoFill3x3}>
              <Sparkles size={14} /> Auto-fill from shelf
            </button>
            <button type="button" className="btn btn-primary btn-sm" disabled={exportingPng} onClick={download3x3Png}>
              <Download size={14} /> Download 3×3 PNG
            </button>
          </div>
        </div>

        <div className="grid3x3-layout">
          <div className="grid3x3-board" role="group" aria-label="3 by 3 favorites grid">
            {profile.grid3x3.map((slot, idx) => (
              <button
                key={idx}
                type="button"
                className={`grid3x3-tile${slot ? ' has-item' : ''}`}
                data-grid-slot={idx}
                onClick={() => {
                  setActiveSlot(idx);
                  setSlotQuery('');
                  setSlotResults([]);
                }}
              >
                {slot?.cover ? (
                  <>
                    <img src={coverSrc(slot.cover)} alt={slot.title} referrerPolicy="no-referrer" />
                    <span className="grid3x3-caption">{slot.title}</span>
                  </>
                ) : (
                  <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>
                    + Slot {idx + 1}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="info-card" style={{ alignSelf: 'start' }}>
            <h3 style={{ fontSize: 17, marginBottom: 8 }}>Share your taste anywhere</h3>
            <p style={{ fontSize: 13.5, color: 'var(--text-2)', marginTop: 0 }}>
              Click any square to pick an anime or manga from your shelf or Hekomi’s 2,900+ title index. Export a crisp
              <strong> 1080×1180 PNG</strong> ready for Discord, Reddit, or X — no external collage tool needed.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  updateProfile({ grid3x3: Array(9).fill(null) });
                  notify('Cleared 3×3 grid.');
                }}
              >
                Clear grid
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── 2-Person Taste Compatibility & Watchlist Overlap ── */}
      <section className="section">
        <div className="section-head">
          <div>
            <span className="eyebrow">03 / Watch Together</span>
            <h2>2-Person Compatibility &amp; Watchlist Overlap</h2>
          </div>
          <button type="button" className="btn btn-sm" onClick={copyMyShareCode}>
            {copiedCode ? <Check size={14} /> : <Copy size={14} />}
            {copiedCode ? 'Copied code!' : 'Copy my Hekomi code'}
          </button>
        </div>

        <div className="info-card">
          <p style={{ marginTop: 0, fontSize: 13.5, color: 'var(--text-2)' }}>
            Can’t decide what to watch with a friend tonight? Enter their <strong>AniList username</strong> or paste their{' '}
            <strong>Hekomi Share Code (`HK1:...`)</strong> to see your Taste Compatibility % and shows you <em>both</em> plan to watch.
          </p>

          <form onSubmit={handleCompareFriend} style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <input
              type="text"
              value={friendInput}
              onChange={(e) => setFriendInput(e.target.value)}
              placeholder="AniList username or HK1:... share code"
              aria-label="Friend AniList username or Hekomi share code"
              style={{ flex: '1 1 260px', height: 40, padding: '0 12px', borderRadius: 6, border: '1px solid var(--line)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
            />
            <button type="submit" className="btn btn-primary" disabled={comparing}>
              <HeartHandshake size={15} /> {comparing ? 'Comparing...' : 'Compare shelves'}
            </button>
          </form>

          {compatError && (
            <p style={{ color: 'var(--danger)', fontSize: 13, margin: '12px 0 0' }}>{compatError}</p>
          )}

          {compatResult && (
            <div style={{ marginTop: 20, paddingTop: 18, borderTop: '1px solid var(--line)' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16, marginBottom: 16 }}>
                <div className="compat-score-badge">
                  <strong>{compatResult.compatPct}%</strong>
                  <span>MATCH</span>
                </div>
                <div>
                  <h3 style={{ fontSize: 18 }}>
                    You &amp; {compatResult.friendName}
                  </h3>
                  <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--text-2)' }}>
                    {compatResult.sharedCount} shared anime across {compatResult.friendTotal} titles on {compatResult.friendName}&apos;s list.
                  </p>
                </div>
              </div>

              {compatResult.sharedPtw.length > 0 && (
                <div style={{ marginBottom: 18 }}>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--mint)', marginBottom: 8 }}>
                    WATCH TOGETHER TONIGHT (SHARED PLAN-TO-WATCH / WATCHING)
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {compatResult.sharedPtw.map((item) => (
                      <Link key={item.id} to={mediaUrl({ id: item.id, slug: item.slug, mediaType: 'anime' })} className="pill pill-mint">
                        {item.title}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {compatResult.sharedFavorites.length > 0 && (
                <div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 8 }}>
                    SHARED HIGHLIGHTS
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
                    {compatResult.sharedFavorites.map((item) => (
                      <Link key={item.id} to={mediaUrl({ id: item.id, slug: item.slug, mediaType: 'anime' })} className="ranked-row" style={{ border: '1px solid var(--line)', borderRadius: 6 }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <strong style={{ display: 'block', fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</strong>
                          <span className="mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                            You: {item.myScore || '—'} · {compatResult.friendName}: {item.friendScore || '—'}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ── 1-Click Import & Backup Hub ── */}
      <section className="section">
        <div className="section-head">
          <div>
            <span className="eyebrow">04 / Portability</span>
            <h2>Import from AniList, MAL XML &amp; JSON Backup</h2>
          </div>
        </div>

        <div className="profile-charts-grid">
          <div className="info-card">
            <h3 style={{ fontSize: 16, marginBottom: 6 }}>1-Click AniList Import</h3>
            <p style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 0 }}>
              No login required — pulls any public AniList username’s anime &amp; manga shelf straight into Hekomi.
            </p>
            <form onSubmit={handleAniListImport} style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                value={anilistUser}
                onChange={(e) => setAnilistUser(e.target.value)}
                placeholder="AniList username..."
                aria-label="AniList username to import"
                style={{ flex: 1, height: 38, padding: '0 10px', borderRadius: 6, border: '1px solid var(--line)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
              />
              <button type="submit" className="btn btn-primary btn-sm" disabled={importingAl}>
                <Users size={14} /> {importingAl ? 'Importing...' : 'Import'}
              </button>
            </form>
          </div>

          <div className="info-card">
            <h3 style={{ fontSize: 16, marginBottom: 6 }}>MAL XML &amp; Hekomi JSON Backup</h3>
            <p style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 0 }}>
              Upload a MyAnimeList `.xml` export or download a full JSON backup of your profile, 3×3, and shelves.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <input ref={malFileRef} type="file" accept=".xml" hidden onChange={handleMalXmlUpload} />
              <input ref={jsonFileRef} type="file" accept=".json" hidden onChange={handleJsonImport} />
              <button type="button" className="btn btn-sm" onClick={() => malFileRef.current?.click()}>
                <Upload size={14} /> Import MAL XML
              </button>
              <button type="button" className="btn btn-sm" onClick={handleJsonExport}>
                <Download size={14} /> Export JSON
              </button>
              <button type="button" className="btn btn-sm" onClick={() => jsonFileRef.current?.click()}>
                <Upload size={14} /> Restore JSON
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── 3x3 Slot Picker Modal ── */}
      {activeSlot !== null && (
        <div
          className="hekomi-studio-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveSlot(null);
          }}
        >
          <section className="hekomi-studio" role="dialog" aria-modal="true" aria-label={`Pick title for 3x3 slot ${activeSlot + 1}`} style={{ maxWidth: 560 }}>
            <header className="hekomi-studio-head">
              <div>
                <span className="eyebrow">3×3 Grid · Slot {activeSlot + 1}</span>
                <h2>Pick an anime or manga</h2>
              </div>
              <button type="button" className="btn btn-icon btn-sm" aria-label="Close picker" onClick={() => setActiveSlot(null)}>
                <X size={16} />
              </button>
            </header>

            <div style={{ padding: 18, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--muted)' }} />
                <input
                  type="search"
                  autoFocus
                  value={slotQuery}
                  onChange={(e) => searchForSlot(e.target.value)}
                  placeholder="Search Hekomi catalog..."
                  style={{ width: '100%', height: 38, padding: '0 12px 0 32px', borderRadius: 6, border: '1px solid var(--line)', background: 'var(--bg-elevated)', color: 'var(--text)' }}
                />
              </div>

              {profile.grid3x3[activeSlot] && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setGridSlot(activeSlot, null);
                    setActiveSlot(null);
                  }}
                >
                  Clear slot {activeSlot + 1}
                </button>
              )}

              <div className="slot-picker-grid">
                {(slotQuery.trim().length >= 2 ? slotResults : [...library.anime, ...library.manga].slice(0, 12)).map((item) => (
                  <button
                    key={`${item.mediaType || 'a'}-${item.id}`}
                    type="button"
                    className="slot-picker-card"
                    onClick={() => {
                      setGridSlot(activeSlot, item);
                      setActiveSlot(null);
                    }}
                  >
                    {item.cover && <img src={coverSrc(item.cover)} alt="" referrerPolicy="no-referrer" />}
                    <span>{item.title}</span>
                  </button>
                ))}
              </div>
              {slotSearching && <p className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>Searching...</p>}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
