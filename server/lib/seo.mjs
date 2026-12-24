/**
 * Server-Side SEO Engine for Hekomi
 *
 * Restores the exact pre-rebuild (a819034) SEO structure, titles, descriptions,
 * /assets/hekomi-social.svg social card, WebSite/Organization/WebApplication
 * JSON-LD, clean robots.txt, focused sitemap.xml, and legacy indexed routes
 * (/catalog/anime, /catalog/manga, /genres/anime/:slug, /genres/manga/:slug,
 * /series/anime/:id-:slug, /series/manga/:id) while keeping v2.0 routes alive.
 */

const SITE_NAME = 'Hekomi';
const DEFAULT_ORIGIN = 'https://hekomi.vercel.app';
const DEFAULT_OG_ALT = 'Hekomi anime and manga discovery, tracking and reading workspace';

export const SEO_GENRES = [
  {
    slug: 'action',
    name: 'Action',
    anime:
      'Action anime puts momentum first: high-pressure confrontations, training arcs, tactical fights and characters forced to adapt. This collection is a starting point for exploring the genre, with a full series page behind every title.',
    manga:
      'Explore action manga built around decisive clashes, ambitious journeys and characters tested by difficult choices. Each listing opens a title page with its catalog synopsis, genres and available details.',
  },
  {
    slug: 'adventure',
    name: 'Adventure',
    anime:
      'Adventure anime is about the pull of the unknown: unfamiliar places, long journeys, discoveries and the people met along the way. Browse popular starting points and follow the detail pages to compare each series.',
    manga:
      'Adventure manga follows journeys that keep expanding, from new worlds and strange places to personal quests. This collection makes it easier to move from one premise to the next without relying on a title search.',
  },
  {
    slug: 'fantasy',
    name: 'Fantasy',
    anime:
      'Fantasy anime ranges from elaborate magic systems and other worlds to folklore, myth and quiet wonder. Use this collection to explore different kinds of fantasy, then open each series for its synopsis and catalog details.',
    manga:
      'Discover fantasy manga shaped by magic, mythology, invented worlds and unusual rules. The titles below are drawn from the live catalog, so each series page can be checked before adding it to a reading list.',
  },
  {
    slug: 'horror',
    name: 'Horror',
    anime:
      'Horror anime explores dread in many forms, including supernatural threats, unsettling mysteries and psychological fear. Start with the titles below and compare their premises, genres and release information.',
    manga:
      'Horror manga can build tension through the uncanny, body horror, folklore or an atmosphere that slowly turns hostile. Browse the current catalog and open a series page for its synopsis and listed genres.',
  },
  {
    slug: 'mystery',
    name: 'Mystery',
    anime:
      'Mystery anime rewards attention: hidden motives, incomplete clues and stories that invite you to question what you have seen. This collection is a practical route into mystery titles from the wider anime catalog.',
    manga:
      'Explore mystery manga where secrets, investigations and uncertain motives drive the story. Each listing leads to a detail page, making it easier to compare premises before choosing what to read.',
  },
  {
    slug: 'psychological',
    name: 'Psychological',
    anime:
      'Psychological anime turns inward, examining perception, pressure, identity and the choices people make under stress. Browse the popular catalog picks below and open a title to read its full synopsis and metadata.',
    manga:
      'Psychological manga focuses on inner conflict, shifting perspectives and the tension between what characters believe and what is true. Explore the live catalog below rather than relying on a static recommendation list.',
  },
  {
    slug: 'romance',
    name: 'Romance',
    anime:
      'Romance anime covers everything from quiet character studies to dramatic relationships and comedy. This collection gives you a genre-first way to discover titles and compare their catalog details.',
    manga:
      'Find romance manga across different tones, from gentle everyday relationships to high-drama stories. Open any title for its synopsis, genre information and available publication details.',
  },
  {
    slug: 'sci-fi',
    name: 'Sci-Fi',
    anime:
      'Science-fiction anime uses technology, space, speculative futures and unfamiliar systems to explore what might come next. Browse the titles below and follow their detail pages for more context.',
    manga:
      'Sci-fi manga explores imagined technologies, futures and realities, from grounded speculation to far-reaching space stories. This collection links directly to individual series pages in the Hekomi catalog.',
  },
  {
    slug: 'slice-of-life',
    name: 'Slice of Life',
    anime:
      'Slice of life anime finds its stories in everyday routines, friendships, family and small changes over time. Explore the catalog below for a calmer route into anime discovery.',
    manga:
      'Slice of life manga gives everyday moments room to matter, following relationships, routines and gradual personal change. Browse current catalog entries and open each title for its synopsis.',
  },
  {
    slug: 'supernatural',
    name: 'Supernatural',
    anime:
      'Supernatural anime brings spirits, unexplained phenomena and otherworldly rules into its stories. Browse the available titles below and use each detail page to check the premise and genres.',
    manga:
      'Explore supernatural manga about spirits, strange encounters and the hidden side of ordinary places. The listings connect to individual series pages with source metadata and synopses.',
  },
];

const EXPLORE_LINKS = [
  ['Anime catalog', '/catalog/anime'],
  ['Manga catalog', '/catalog/manga'],
  ['Action anime', '/genres/anime/action'],
  ['Adventure anime', '/genres/anime/adventure'],
  ['Fantasy anime', '/genres/anime/fantasy'],
  ['Romance anime', '/genres/anime/romance'],
  ['Sci-Fi anime', '/genres/anime/sci-fi'],
  ['Mystery anime', '/genres/anime/mystery'],
  ['Psychological anime', '/genres/anime/psychological'],
  ['Horror anime', '/genres/anime/horror'],
  ['Slice of Life anime', '/genres/anime/slice-of-life'],
  ['Supernatural anime', '/genres/anime/supernatural'],
];

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

function truncateDesc(text, max = 158) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.65 ? cut.slice(0, lastSpace) : cut).replace(/[.,;:!?-]+$/, '')}…`;
}

function formatSeasonName(season, year) {
  const map = { WINTER: 'Winter', SPRING: 'Spring', SUMMER: 'Summer', FALL: 'Fall' };
  return [map[String(season || '').toUpperCase()] || season, year].filter(Boolean).join(' ');
}

export function getPublicOrigin(req) {
  const configured = String(process.env.HEKOMI_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (!host || host.includes('localhost') || host.startsWith('127.0.0.1')) {
    return host ? `http://${host}` : DEFAULT_ORIGIN;
  }
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  return `${proto}://${host}`;
}

function resolveOgImage(rawUrl, origin) {
  if (!rawUrl) return `${origin}/assets/hekomi-social.svg`;
  if (rawUrl.startsWith('/')) return `${origin}${rawUrl}`;
  if (rawUrl.includes('uploads.mangadex.org') || rawUrl.includes('mangadex.network')) {
    return `${origin}/api/img?url=${encodeURIComponent(rawUrl)}`;
  }
  return rawUrl;
}

function coreSchemas(origin, canonical) {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: SITE_NAME,
      alternateName: ['Hekomi Anime', 'Hekomi Manga', 'へこみ'],
      url: canonical,
      description: 'Discover anime and manga with cover art, synopses, genres, scores, watchlist tracking and a personal reading library.',
      keywords: 'anime, manga, anime tracker, manga tracker, MyAnimeList watchlist, seasonal anime, weekly anime schedule, anime genres',
      inLanguage: 'en',
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: `${origin}/discover?q={search_term_string}`,
        },
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: SITE_NAME,
      url: `${origin}/`,
      logo: `${origin}/icon.svg`,
      description: 'An independent anime and manga discovery, tracking and reading workspace.',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: SITE_NAME,
      applicationCategory: 'EntertainmentApplication',
      operatingSystem: 'Web',
      url: canonical,
      description: 'A personal anime and manga discovery, tracking and reading workspace.',
      keywords: 'anime, manga, watchlist tracker, MyAnimeList, seasonal anime, airing calendar, manga reader',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
    },
  ];
}

function renderExploreNav() {
  return `<nav aria-label="Explore Hekomi collections"><strong>Explore Hekomi</strong> ${EXPLORE_LINKS.map(
    ([label, href]) => `<a href="${href}">${escapeHtml(label)}</a>`,
  ).join(' · ')}</nav>`;
}

export function buildPageSeo(url, store, origin = DEFAULT_ORIGIN) {
  const pathname = url.pathname || '/';
  const defaultImage = `${origin}/assets/hekomi-social.svg`;

  // ── 1. Restored Legacy Catalog Landing Pages (/catalog/anime, /catalog/manga) ──
  const catalogMatch = pathname.match(/^\/catalog\/(anime|manga)\/?$/i);
  if (catalogMatch) {
    const kind = catalogMatch[1].toLowerCase();
    const Kind = kind === 'anime' ? 'Anime' : 'Manga';
    const canonical = `${origin}/catalog/${kind}`;
    const list = store.queryCatalog({ type: kind, sort: 'popular', limit: 24 });
    const title = `${Kind} Catalog — Browse Popular ${Kind} | ${SITE_NAME}`;
    const description =
      kind === 'anime'
        ? 'Browse popular anime in the Hekomi catalog with cover art, genres, scores, synopses and individual series pages.'
        : 'Browse popular manga in the Hekomi catalog with cover art, genres, scores, synopses and individual series pages.';

    const itemList = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `Popular ${Kind} Catalog`,
      numberOfItems: list.items.length,
      itemListElement: list.items.slice(0, 20).map((item, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: item.title,
        url: kind === 'anime' ? `${origin}/series/anime/${item.id}-${item.slug || 'series'}` : `${origin}/manga/${item.id}`,
      })),
    };
    const collectionPage = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `${Kind} Catalog`,
      url: canonical,
      description,
    };
    const links = list.items
      .map((item) => {
        const href = kind === 'anime' ? `/series/anime/${item.id}-${escapeHtml(item.slug || 'series')}` : `/manga/${encodeURIComponent(item.id)}`;
        return `<li><a href="${href}">${escapeHtml(item.title)}</a></li>`;
      })
      .join('');
    const genreNav = SEO_GENRES.map((g) => `<a href="/genres/${kind}/${g.slug}">${escapeHtml(g.name)} ${kind}</a>`).join(' · ');

    return {
      status: 200,
      title,
      description,
      canonical,
      robots: 'index,follow,max-image-preview:large',
      ogType: 'website',
      ogImage: defaultImage,
      ogImageAlt: DEFAULT_OG_ALT,
      jsonLd: [collectionPage, itemList],
      bodyHtml: `<main><h1>${Kind} Catalog</h1><p>${escapeHtml(description)}</p><nav aria-label="Genres">${genreNav}</nav><ul>${links}</ul>${renderExploreNav()}</main>`,
    };
  }

  // ── 2. Restored Legacy Genre Landing Pages (/genres/anime/:slug, /genres/manga/:slug) ──
  const legacyGenreMatch = pathname.match(/^\/genres\/(anime|manga)\/([a-z0-9-]+)\/?$/i);
  if (legacyGenreMatch) {
    const kind = legacyGenreMatch[1].toLowerCase();
    const Kind = kind === 'anime' ? 'Anime' : 'Manga';
    const genre = SEO_GENRES.find((item) => item.slug === legacyGenreMatch[2].toLowerCase());
    if (!genre) {
      return {
        status: 404,
        title: `Collection not found | ${SITE_NAME}`,
        description: 'This genre collection could not be found in the Hekomi catalog.',
        canonical: `${origin}${pathname}`,
        robots: 'noindex,follow',
        ogType: 'website',
        ogImage: defaultImage,
        ogImageAlt: DEFAULT_OG_ALT,
        jsonLd: [],
        bodyHtml: `<main><h1>Collection not found</h1><p><a href="/catalog/${kind}">Browse ${kind}</a></p></main>`,
      };
    }

    const canonical = `${origin}/genres/${kind}/${genre.slug}`;
    const list = store.queryCatalog({ type: kind, genre: genre.name, sort: 'popular', limit: 24 });
    const title = `${genre.name} ${Kind} — Popular Series & Synopsis | ${SITE_NAME}`;
    const description = genre[kind];

    const itemList = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `${genre.name} ${Kind}`,
      numberOfItems: list.items.length,
      itemListElement: list.items.slice(0, 20).map((item, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: item.title,
        url: kind === 'anime' ? `${origin}/series/anime/${item.id}-${item.slug || 'series'}` : `${origin}/manga/${item.id}`,
      })),
    };
    const collectionPage = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `${genre.name} ${Kind}`,
      url: canonical,
      description,
    };
    const links = list.items
      .map((item) => {
        const href = kind === 'anime' ? `/series/anime/${item.id}-${escapeHtml(item.slug || 'series')}` : `/manga/${encodeURIComponent(item.id)}`;
        return `<li><a href="${href}">${escapeHtml(item.title)}</a></li>`;
      })
      .join('');
    const genreNav = SEO_GENRES.map((g) => `<a href="/genres/${kind}/${g.slug}">${escapeHtml(g.name)}</a>`).join(' · ');

    return {
      status: 200,
      title,
      description,
      canonical,
      robots: 'index,follow,max-image-preview:large',
      ogType: 'website',
      ogImage: defaultImage,
      ogImageAlt: DEFAULT_OG_ALT,
      jsonLd: [collectionPage, itemList],
      bodyHtml: `<main><h1>${escapeHtml(genre.name)} ${Kind}</h1><p>${escapeHtml(description)}</p><nav aria-label="Genres">${genreNav}</nav><ul>${links}</ul>${renderExploreNav()}</main>`,
    };
  }

  // ── 3. Seasonal Landing Pages (/season/winter-2027, /season/fall-2026) ──
  const seasonMatch = pathname.match(/^\/season\/(winter|spring|summer|fall)-(\d{4})$/i);
  if (seasonMatch) {
    const season = seasonMatch[1].toUpperCase();
    const year = Number(seasonMatch[2]);
    const label = formatSeasonName(season, year);
    const list = store.queryCatalog({ type: 'anime', season, year, sort: 'popular', limit: 24 });
    const title = `${label} Anime Lineup, Schedule & Top Shows | ${SITE_NAME}`;
    const description = `Explore ${list.total} ${label} anime series on Hekomi — ratings, studios, synopses, airing schedules, and MyAnimeList tracking.`;
    const canonical = `${origin}/season/${season.toLowerCase()}-${year}`;
    const itemList = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `${label} Anime Lineup`,
      numberOfItems: list.items.length,
      itemListElement: list.items.slice(0, 15).map((a, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: a.title,
        url: `${origin}/series/anime/${a.id}-${a.slug}`,
      })),
    };
    const links = list.items.map((a) => `<li><a href="/series/anime/${a.id}-${escapeHtml(a.slug)}">${escapeHtml(a.title)}</a></li>`).join('');
    return {
      status: 200,
      title,
      description,
      canonical,
      robots: 'index,follow,max-image-preview:large',
      ogType: 'website',
      ogImage: defaultImage,
      ogImageAlt: DEFAULT_OG_ALT,
      jsonLd: [itemList, ...coreSchemas(origin, canonical).slice(0, 1)],
      bodyHtml: `<main><h1>${escapeHtml(label)} Anime Lineup</h1><p>${escapeHtml(description)}</p><ul>${links}</ul>${renderExploreNav()}</main>`,
    };
  }

  // ── 4. v2 Genre Alias (/genre/:slug) ──
  const genreMatch = pathname.match(/^\/genre\/([a-z0-9-]+)$/i);
  if (genreMatch) {
    const slug = genreMatch[1].toLowerCase();
    const matchedGenre = (store.meta?.genres?.anime || []).find(
      (g) => g.toLowerCase().replace(/[^a-z0-9]+/g, '-') === slug,
    );
    const label = matchedGenre || slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    const list = store.queryCatalog({ type: 'anime', genre: label, sort: 'score', limit: 24 });
    const title = `Best ${label} Anime to Watch — Top Rated & Popular | ${SITE_NAME}`;
    const description = `Browse ${list.total} top-rated and popular ${label} anime series on Hekomi with scores, synopses, studios, and watchlist tracking.`;
    const canonical = `${origin}/genres/anime/${slug}`;
    const itemList = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `Best ${label} Anime`,
      numberOfItems: list.items.length,
      itemListElement: list.items.slice(0, 15).map((a, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: a.title,
        url: `${origin}/series/anime/${a.id}-${a.slug}`,
      })),
    };
    const links = list.items.map((a) => `<li><a href="/series/anime/${a.id}-${escapeHtml(a.slug)}">${escapeHtml(a.title)}</a></li>`).join('');
    return {
      status: 200,
      title,
      description,
      canonical,
      robots: 'index,follow,max-image-preview:large',
      ogType: 'website',
      ogImage: defaultImage,
      ogImageAlt: DEFAULT_OG_ALT,
      jsonLd: [itemList, ...coreSchemas(origin, canonical).slice(0, 1)],
      bodyHtml: `<main><h1>${escapeHtml(label)} Anime</h1><p>${escapeHtml(description)}</p><ul>${links}</ul>${renderExploreNav()}</main>`,
    };
  }

  // ── 5. Anime Detail Page (/series/anime/:idSlug AND /anime/:idSlug) ──
  const animeMatch = pathname.match(/^\/(?:series\/)?anime\/(\d+)(?:-[^/]*)?\/?$/);
  if (animeMatch) {
    const id = Number(animeMatch[1]);
    const anime = store.getAnimeById(id);
    if (!anime) {
      return {
        status: 404,
        title: `Anime Not Found | ${SITE_NAME}`,
        description: 'This anime title could not be found in the Hekomi catalog.',
        canonical: `${origin}${pathname}`,
        robots: 'noindex,follow',
        ogType: 'website',
        ogImage: defaultImage,
        ogImageAlt: DEFAULT_OG_ALT,
        jsonLd: [],
        bodyHtml: `<main><h1>Anime not found</h1><p>Explore the <a href="/catalog/anime">Hekomi anime catalog</a>.</p></main>`,
      };
    }

    // Restore original /series/anime/:id-:slug canonical URL that Google indexed
    const canonicalPath = `/series/anime/${anime.id}-${anime.slug}`;
    const yearTag = anime.seasonYear ? ` (${anime.seasonYear})` : '';
    const scoreTag = anime.score ? ` · ★ ${(anime.score / 10).toFixed(1)}/10` : '';
    const title = `${anime.title}${yearTag} — Info, Rating & Synopsis | ${SITE_NAME}`;
    const descFallback = `${anime.title}${yearTag} (${anime.format || 'Anime'}${anime.episodes ? `, ${anime.episodes} episodes` : ''})${scoreTag}. Explore synopsis, studio details, genres, and related anime on Hekomi.`;
    const description = truncateDesc(anime.synopsis || descFallback);
    const ogImage = resolveOgImage(anime.banner || anime.cover, origin);

    const mediaSchema = {
      '@context': 'https://schema.org',
      '@type': anime.format === 'MOVIE' ? 'Movie' : 'TVSeries',
      name: anime.title,
      ...(anime.titleNative ? { alternateName: anime.titleNative } : {}),
      url: `${origin}${canonicalPath}`,
      image: anime.cover || ogImage,
      description: anime.synopsis || descFallback,
      ...(anime.genres?.length ? { genre: anime.genres } : {}),
      ...(anime.episodes ? { numberOfEpisodes: anime.episodes } : {}),
      ...(anime.seasonYear ? { datePublished: String(anime.seasonYear) } : {}),
      ...(anime.studios?.length
        ? { productionCompany: anime.studios.map((s) => ({ '@type': 'Organization', name: s })) }
        : {}),
      ...(anime.score
        ? {
            aggregateRating: {
              '@type': 'AggregateRating',
              ratingValue: Number((anime.score / 10).toFixed(1)),
              bestRating: 10,
              worstRating: 1,
              ratingCount: Math.max(10, Number(anime.popularity || 100)),
            },
          }
        : {}),
    };

    const breadcrumb = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: 'Anime', item: `${origin}/catalog/anime` },
        { '@type': 'ListItem', position: 3, name: anime.title, item: `${origin}${canonicalPath}` },
      ],
    };

    const relLinks = (anime.relations || [])
      .map((r) => `<li><a href="/series/anime/${r.id}-${escapeHtml(r.slug || 'series')}">${escapeHtml(r.title)}</a></li>`)
      .join('');

    return {
      status: 200,
      title,
      description,
      canonical: `${origin}${canonicalPath}`,
      robots: 'index,follow,max-image-preview:large',
      ogType: anime.format === 'MOVIE' ? 'video.movie' : 'video.tv_show',
      ogImage,
      ogImageAlt: `${anime.title} cover art`,
      jsonLd: [mediaSchema, breadcrumb],
      bodyHtml: `<main><article><h1>${escapeHtml(anime.title)}</h1>${anime.titleNative ? `<p>${escapeHtml(anime.titleNative)}</p>` : ''}<p>${escapeHtml(anime.synopsis || descFallback)}</p>${relLinks ? `<nav aria-label="Related anime"><ul>${relLinks}</ul></nav>` : ''}</article>${renderExploreNav()}</main>`,
    };
  }

  // ── 6. Manga Detail Page (/manga/:id AND /series/manga/:id) ──
  const mangaMatch = pathname.match(/^\/(?:series\/)?manga\/([0-9a-f-]{8,})\/?$/i);
  if (mangaMatch) {
    const manga = store.getMangaById(mangaMatch[1]);
    if (!manga) {
      return {
        status: 404,
        title: `Manga Not Found | ${SITE_NAME}`,
        description: 'This manga could not be found in the Hekomi catalog.',
        canonical: `${origin}${pathname}`,
        robots: 'noindex,follow',
        ogType: 'website',
        ogImage: defaultImage,
        ogImageAlt: DEFAULT_OG_ALT,
        jsonLd: [],
        bodyHtml: `<main><h1>Manga not found</h1><p>Browse the <a href="/catalog/manga">Hekomi manga catalog</a>.</p></main>`,
      };
    }

    const canonicalPath = `/manga/${manga.id}`;
    const yearTag = manga.year ? ` (${manga.year})` : '';
    const title = `${manga.title}${yearTag} — Manga Chapters, Rating & Info | ${SITE_NAME}`;
    const descFallback = `${manga.title}${yearTag}${manga.author ? ` by ${manga.author}` : ''}. Read official MangaDex chapters, check synopsis, genres, and track progress on Hekomi.`;
    const description = truncateDesc(manga.synopsis || descFallback);
    const ogImage = resolveOgImage(manga.cover, origin);

    const bookSchema = {
      '@context': 'https://schema.org',
      '@type': 'ComicSeries',
      name: manga.title,
      ...(manga.titleNative ? { alternateName: manga.titleNative } : {}),
      url: `${origin}${canonicalPath}`,
      image: ogImage,
      description: manga.synopsis || descFallback,
      ...(manga.author ? { author: { '@type': 'Person', name: manga.author } } : {}),
      ...(manga.genres?.length ? { genre: manga.genres } : {}),
      ...(manga.year ? { datePublished: String(manga.year) } : {}),
      ...(manga.score
        ? {
            aggregateRating: {
              '@type': 'AggregateRating',
              ratingValue: Number((manga.score / 10).toFixed(1)),
              bestRating: 10,
              worstRating: 1,
              ratingCount: Math.max(10, Number(manga.follows || 100)),
            },
          }
        : {}),
    };

    const breadcrumb = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: 'Manga', item: `${origin}/catalog/manga` },
        { '@type': 'ListItem', position: 3, name: manga.title, item: `${origin}${canonicalPath}` },
      ],
    };

    return {
      status: 200,
      title,
      description,
      canonical: `${origin}${canonicalPath}`,
      robots: 'index,follow,max-image-preview:large',
      ogType: 'book',
      ogImage,
      ogImageAlt: `${manga.title} cover art`,
      jsonLd: [bookSchema, breadcrumb],
      bodyHtml: `<main><article><h1>${escapeHtml(manga.title)}</h1><p>${escapeHtml(manga.synopsis || descFallback)}</p><p><a href="/catalog/manga">Browse all manga on Hekomi</a></p></article>${renderExploreNav()}</main>`,
    };
  }

  // ── 7. Weekly Calendar (/calendar) — exact a819034 copy ──
  if (pathname === '/calendar') {
    const cal = store.getCalendarData();
    const title = 'Weekly Anime Episode Schedule | Hekomi';
    const description =
      'Browse anime episodes grouped by weekday, check Japanese broadcast times, and see which scheduled shows are in your watchlist.';
    const sampleLinks = cal.days
      .flatMap((d) => d.slots.slice(0, 4))
      .slice(0, 18)
      .map((s) => `<li><a href="/series/anime/${s.animeId}-${escapeHtml(s.slug)}">${escapeHtml(s.title)} — Ep ${s.episode} (${escapeHtml(s.timeJst)} JST)</a></li>`)
      .join('');

    return {
      status: 200,
      title,
      description,
      canonical: `${origin}/calendar`,
      robots: 'index,follow,max-image-preview:large',
      ogType: 'website',
      ogImage: defaultImage,
      ogImageAlt: DEFAULT_OG_ALT,
      jsonLd: coreSchemas(origin, `${origin}/calendar`),
      bodyHtml: `<main><h1>Weekly Anime Episode Schedule</h1><p>${escapeHtml(description)}</p><ul>${sampleLinks}</ul>${renderExploreNav()}</main>`,
    };
  }

  // ── 8. Discover (/discover) — exact a819034 copy ──
  if (pathname === '/discover') {
    const type = url.searchParams.get('type') || 'anime';
    const genre = url.searchParams.get('genre') || '';
    const season = url.searchParams.get('season') || '';
    const year = url.searchParams.get('year') || '';
    const q = url.searchParams.get('q') || '';
    const isPlain = !q && !genre && !season && !year && type === 'anime';

    const parts = [];
    if (season || year) parts.push(formatSeasonName(season, year));
    if (genre) parts.push(genre);
    parts.push(type === 'manga' ? 'Manga' : 'Anime');

    const title = q
      ? `Search "${q}" — Anime & Manga | Hekomi`
      : isPlain
        ? 'Anime & Manga Discovery — Search & Trending | Hekomi'
        : `${parts.join(' ')} — Discovery & Trending | Hekomi`;
    const description = isPlain
      ? 'Explore trending anime and manga, search series by title, filter by genre and format, and find your next favourite story with Hekomi.'
      : `Explore trending ${parts.join(' ').toLowerCase()}, search series by title, filter by genre and format, and find your next favourite story with Hekomi.`;

    const robots = q ? 'noindex,follow' : 'index,follow,max-image-preview:large';
    const canonicalQs = new URLSearchParams();
    if (type !== 'anime') canonicalQs.set('type', type);
    if (genre) canonicalQs.set('genre', genre);
    if (season) canonicalQs.set('season', season);
    if (year) canonicalQs.set('year', year);
    const canonical = `${origin}/discover${canonicalQs.toString() ? `?${canonicalQs}` : ''}`;

    const sample = store.queryCatalog({ type, genre, season, year, q, limit: 16 });
    const links = sample.items
      .map((item) => {
        const href =
          item.mediaType === 'manga' || item.mangadexId
            ? `/manga/${item.id}`
            : `/series/anime/${item.id}-${escapeHtml(item.slug || 'series')}`;
        return `<li><a href="${href}">${escapeHtml(item.title)}</a></li>`;
      })
      .join('');

    return {
      status: 200,
      title,
      description,
      canonical,
      robots,
      ogType: 'website',
      ogImage: defaultImage,
      ogImageAlt: DEFAULT_OG_ALT,
      jsonLd: coreSchemas(origin, canonical),
      bodyHtml: `<main><h1>Anime &amp; Manga Discovery</h1><p>${escapeHtml(description)}</p><ul>${links}</ul>${renderExploreNav()}</main>`,
    };
  }

  // ── 9. Manga Library Landing (/manga) — exact a819034 copy (indexable!) ──
  if (pathname === '/manga' || pathname === '/manga/') {
    const title = 'Manga Discovery & Personal Library | Hekomi';
    const description =
      'Discover manga, search series, organize your reading library, and manage manga sources in Hekomi’s personal reading workspace.';
    const canonical = `${origin}/manga`;
    const sample = store.queryCatalog({ type: 'manga', sort: 'popular', limit: 12 });
    const links = sample.items
      .map((item) => `<li><a href="/manga/${encodeURIComponent(item.id)}">${escapeHtml(item.title)}</a></li>`)
      .join('');
    return {
      status: 200,
      title,
      description,
      canonical,
      robots: 'index,follow,max-image-preview:large',
      ogType: 'website',
      ogImage: defaultImage,
      ogImageAlt: DEFAULT_OG_ALT,
      jsonLd: coreSchemas(origin, canonical),
      bodyHtml: `<main><h1>Manga Discovery &amp; Personal Library</h1><p>${escapeHtml(description)}</p><ul>${links}</ul>${renderExploreNav()}</main>`,
    };
  }

  // ── 10. Anime Tracker / Library / Profile / Reader (noindex,follow — exact a819034) ──
  if (pathname === '/anime' || pathname === '/library') {
    const canonical = `${origin}${pathname}`;
    return {
      status: 200,
      title: 'Anime Tracker & MyAnimeList Client | Hekomi',
      description:
        'Manage your anime watchlist with a MyAnimeList-connected tracker. Organize watching, completed, on-hold, dropped and plan-to-watch titles.',
      canonical,
      robots: 'noindex,follow',
      ogType: 'website',
      ogImage: defaultImage,
      ogImageAlt: DEFAULT_OG_ALT,
      jsonLd: coreSchemas(origin, canonical),
      bodyHtml: `<main><h1>Anime Tracker &amp; MyAnimeList Client</h1><p><a href="/">Return to Hekomi Home</a></p></main>`,
    };
  }

  if (pathname === '/profile') {
    const canonical = `${origin}/profile`;
    return {
      status: 200,
      title: 'Your Hekomi Profile & Settings',
      description:
        'Manage your Hekomi profile, connected accounts, recommendations and personal discovery preferences.',
      canonical,
      robots: 'noindex,follow',
      ogType: 'website',
      ogImage: defaultImage,
      ogImageAlt: DEFAULT_OG_ALT,
      jsonLd: coreSchemas(origin, canonical),
      bodyHtml: `<main><h1>Your Hekomi Profile &amp; Settings</h1><p><a href="/">Return to Hekomi Home</a></p></main>`,
    };
  }

  if (pathname.startsWith('/read/')) {
    return {
      status: 200,
      title: 'Manga Reading Room | Hekomi',
      description: 'Read official MangaDex chapters in the Hekomi Reading Room.',
      canonical: `${origin}${pathname}`,
      robots: 'noindex,follow',
      ogType: 'website',
      ogImage: defaultImage,
      ogImageAlt: DEFAULT_OG_ALT,
      jsonLd: [],
      bodyHtml: `<main><h1>Reading Room</h1><p><a href="/manga">Return to Manga</a></p></main>`,
    };
  }

  // ── 11. Home Page (/) — exact a819034 copy ──
  const home = store.getHomeData();
  const homeTitle = 'Hekomi — Discover Anime & Manga, Track Your Watchlist';
  const homeDesc =
    'Discover anime and manga by genre, explore trending series, track your MyAnimeList watchlist, and keep your manga library in one place.';
  const canonical = `${origin}/`;

  const topLinks = [
    ...(home.spotlight || [])
      .slice(0, 6)
      .map((a) => `<li><a href="/series/anime/${a.id}-${escapeHtml(a.slug)}">${escapeHtml(a.title)}</a></li>`),
    ...(home.popularManga || [])
      .slice(0, 6)
      .map((m) => `<li><a href="/manga/${m.id}">${escapeHtml(m.title)}</a></li>`),
  ].join('');

  return {
    status: pathname === '/' ? 200 : 404,
    title: pathname === '/' ? homeTitle : `Page Not Found | ${SITE_NAME}`,
    description: homeDesc,
    canonical,
    robots: pathname === '/' ? 'index,follow,max-image-preview:large' : 'noindex,follow',
    ogType: 'website',
    ogImage: defaultImage,
    ogImageAlt: DEFAULT_OG_ALT,
    jsonLd: coreSchemas(origin, canonical),
    bodyHtml: `<main><h1>Hekomi — Discover Anime &amp; Manga, Track Your Watchlist</h1><p>${escapeHtml(homeDesc)}</p><ul>${topLinks}</ul>${renderExploreNav()}</main>`,
  };
}

export function renderSeoHtml(templateHtml, seo) {
  const jsonLdScripts = (seo.jsonLd || [])
    .map((schema) => `<script type="application/ld+json">${safeJsonLd(schema)}</script>`)
    .join('\n    ');

  const seoHeadBlock = [
    `<title>${escapeHtml(seo.title)}</title>`,
    `<meta name="description" content="${escapeHtml(seo.description)}" />`,
    `<meta name="robots" content="${escapeHtml(seo.robots)}" />`,
    `<link rel="canonical" href="${escapeHtml(seo.canonical)}" />`,
    `<link rel="sitemap" type="application/xml" href="/sitemap.xml" />`,
    `<meta property="og:type" content="${escapeHtml(seo.ogType)}" />`,
    `<meta property="og:locale" content="en_US" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${escapeHtml(seo.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(seo.description)}" />`,
    `<meta property="og:url" content="${escapeHtml(seo.canonical)}" />`,
    `<meta property="og:image" content="${escapeHtml(seo.ogImage)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${escapeHtml(seo.ogImageAlt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(seo.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(seo.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(seo.ogImage)}" />`,
    `<meta name="twitter:image:alt" content="${escapeHtml(seo.ogImageAlt)}" />`,
    jsonLdScripts,
  ]
    .filter(Boolean)
    .join('\n    ');

  let html = templateHtml.replace(
    /<!--\s*SEO:START\s*-->[\s\S]*?<!--\s*SEO:END\s*-->/,
    `<!-- SEO:START -->\n    ${seoHeadBlock}\n    <!-- SEO:END -->`,
  );

  // Clean visible semantic HTML inside <div id="root"> (replaced cleanly on React mount)
  if (seo.bodyHtml) {
    const ssrMarkup = `<!-- SSR:START --><div class="ssr-shell" style="max-width:1180px;margin:0 auto;padding:32px 20px;color:#f3f1ea;font-family:system-ui,-apple-system,sans-serif;line-height:1.6">${seo.bodyHtml}</div><!-- SSR:END -->`;
    if (/<!--\s*SSR:START\s*-->[\s\S]*?<!--\s*SSR:END\s*-->/.test(html)) {
      html = html.replace(/<!--\s*SSR:START\s*-->[\s\S]*?<!--\s*SSR:END\s*-->/, ssrMarkup);
    } else {
      html = html.replace('<div id="root"></div>', `<div id="root">${ssrMarkup}</div>`);
    }
  }

  return html;
}

/**
 * Clean, focused sitemap matching a819034 (~106 URLs instead of flooding 750+ thin pages).
 */
export function buildSitemapXml(store, origin = DEFAULT_ORIGIN) {
  const lastmod = (store.meta?.generatedAt || new Date().toISOString()).slice(0, 10);
  const staticPaths = [
    '/',
    '/discover',
    '/calendar',
    '/manga',
    '/catalog/anime',
    '/catalog/manga',
    ...SEO_GENRES.flatMap((genre) => [`/genres/anime/${genre.slug}`, `/genres/manga/${genre.slug}`]),
  ];

  const entries = staticPaths.map((route) => ({ loc: `${origin}${route}`, lastmod: '' }));

  // Include top ~80 active, trending, and seasonal anime using a819034's /series/anime/* URLs
  const seen = new Set();
  const topAnime = [...(store.anime || [])]
    .sort((a, b) => Number(b.trending || 0) - Number(a.trending || 0) || Number(b.popularity || 0) - Number(a.popularity || 0))
    .slice(0, 80);

  for (const a of topAnime) {
    if (!a?.id) continue;
    const loc = `${origin}/series/anime/${a.id}-${a.slug || 'series'}`;
    if (seen.has(loc)) continue;
    seen.add(loc);
    entries.push({ loc, lastmod });
  }

  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    entries
      .map((e) =>
        `  <url><loc>${escapeHtml(e.loc)}</loc>${e.lastmod ? `<lastmod>${escapeHtml(e.lastmod)}</lastmod>` : ''}</url>`,
      )
      .join('\n') +
    '\n</urlset>\n'
  );
}

/**
 * Exact robots.txt from a819034.
 */
export function buildRobotsTxt(origin = DEFAULT_ORIGIN) {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}
