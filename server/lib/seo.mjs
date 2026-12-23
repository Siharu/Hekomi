/**
 * Server-Side SEO Engine for Hekomi
 *
 * Injects route-specific <title>, <meta name="description">, <link rel="canonical">,
 * OpenGraph/Twitter Card tags, Schema.org JSON-LD structured data, and semantic
 * crawlable HTML inside <div id="root"> into the built Vite dist/index.html shell.
 */

const SITE_NAME = 'Hekomi';
const DEFAULT_ORIGIN = 'https://hekomi.vercel.app';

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
  if (!rawUrl) return `${origin}/hekomi-social.svg`;
  if (rawUrl.startsWith('/')) return `${origin}${rawUrl}`;
  if (rawUrl.includes('uploads.mangadex.org') || rawUrl.includes('mangadex.network')) {
    return `${origin}/api/img?url=${encodeURIComponent(rawUrl)}`;
  }
  return rawUrl;
}

export function buildPageSeo(url, store, origin = DEFAULT_ORIGIN) {
  const pathname = url.pathname || '/';
  const defaultImage = `${origin}/hekomi-social.svg`;

  const websiteSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    alternateName: 'へこみ',
    url: `${origin}/`,
    description: 'Discover anime and manga, track your lists with MyAnimeList, browse past and upcoming seasons, follow the weekly broadcast calendar, and read official MangaDex chapters.',
    inLanguage: 'en',
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${origin}/discover?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };

  const orgSchema = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: `${origin}/`,
    logo: `${origin}/icon.svg`,
    sameAs: ['https://github.com/Siharu/Hekomi'],
  };

  // ── 1. Anime Detail Page (/anime/:idSlug or /series/anime/:idSlug) ──
  const animeMatch = pathname.match(/^\/(?:series\/)?anime\/(\d+)(?:-[^/]*)?$/);
  if (animeMatch) {
    const id = Number(animeMatch[1]);
    const anime = store.getAnimeById(id);
    if (!anime) {
      return {
        status: 404,
        title: `Anime Not Found | ${SITE_NAME}`,
        description: 'This anime title could not be found in the Hekomi catalog.',
        canonical: `${origin}${pathname}`,
        robots: 'noindex, follow',
        ogType: 'website',
        ogImage: defaultImage,
        ogImageAlt: 'Hekomi anime and manga workspace',
        jsonLd: [websiteSchema],
        bodyHtml: `<main><h1>Anime not found</h1><p>Explore the <a href="/discover">Hekomi anime catalog</a>.</p></main>`,
      };
    }

    const canonicalPath = `/anime/${anime.id}-${anime.slug}`;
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
        { '@type': 'ListItem', position: 2, name: 'Anime', item: `${origin}/discover?type=anime` },
        { '@type': 'ListItem', position: 3, name: anime.title, item: `${origin}${canonicalPath}` },
      ],
    };

    const relLinks = (anime.relations || [])
      .map((r) => `<li><a href="/anime/${r.id}-${escapeHtml(r.slug || 'series')}">${escapeHtml(r.title)}</a></li>`)
      .join('');

    return {
      status: 200,
      title,
      description,
      canonical: `${origin}${canonicalPath}`,
      robots: 'index, follow, max-image-preview:large',
      ogType: anime.format === 'MOVIE' ? 'video.movie' : 'video.tv_show',
      ogImage,
      ogImageAlt: `${anime.title} cover art`,
      jsonLd: [mediaSchema, breadcrumb],
      bodyHtml: `<main><article><h1>${escapeHtml(anime.title)}</h1>${anime.titleNative ? `<p>${escapeHtml(anime.titleNative)}</p>` : ''}<p>${escapeHtml(anime.synopsis || descFallback)}</p>${relLinks ? `<nav aria-label="Related anime"><ul>${relLinks}</ul></nav>` : ''}</article></main>`,
    };
  }

  // ── 2. Manga Detail Page (/manga/:id) ──
  const mangaMatch = pathname.match(/^\/manga\/([0-9a-f-]{8,})$/i);
  if (mangaMatch) {
    const manga = store.getMangaById(mangaMatch[1]);
    if (!manga) {
      return {
        status: 404,
        title: `Manga Not Found | ${SITE_NAME}`,
        description: 'This manga could not be found in the Hekomi catalog.',
        canonical: `${origin}${pathname}`,
        robots: 'noindex, follow',
        ogType: 'website',
        ogImage: defaultImage,
        ogImageAlt: 'Hekomi anime and manga workspace',
        jsonLd: [websiteSchema],
        bodyHtml: `<main><h1>Manga not found</h1><p>Browse the <a href="/discover?type=manga">Hekomi manga catalog</a>.</p></main>`,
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
        { '@type': 'ListItem', position: 2, name: 'Manga', item: `${origin}/discover?type=manga` },
        { '@type': 'ListItem', position: 3, name: manga.title, item: `${origin}${canonicalPath}` },
      ],
    };

    return {
      status: 200,
      title,
      description,
      canonical: `${origin}${canonicalPath}`,
      robots: 'index, follow, max-image-preview:large',
      ogType: 'book',
      ogImage,
      ogImageAlt: `${manga.title} cover art`,
      jsonLd: [bookSchema, breadcrumb],
      bodyHtml: `<main><article><h1>${escapeHtml(manga.title)}</h1><p>${escapeHtml(manga.synopsis || descFallback)}</p><p><a href="/discover?type=manga">Browse all manga on Hekomi</a></p></article></main>`,
    };
  }

  // ── 3. Weekly Calendar (/calendar) ──
  if (pathname === '/calendar') {
    const cal = store.getCalendarData();
    const title = `Weekly Anime Airing Calendar & Broadcast Schedule (JST) | ${SITE_NAME}`;
    const description = `Monday-first weekly anime broadcast timetable covering ${cal.total} airing episodes in Japan Standard Time with local time conversion.`;
    const sampleLinks = cal.days
      .flatMap((d) => d.slots.slice(0, 4))
      .slice(0, 18)
      .map((s) => `<li><a href="/anime/${s.animeId}-${escapeHtml(s.slug)}">${escapeHtml(s.title)} — Ep ${s.episode} (${escapeHtml(s.timeJst)} JST)</a></li>`)
      .join('');

    return {
      status: 200,
      title,
      description,
      canonical: `${origin}/calendar`,
      robots: 'index, follow, max-image-preview:large',
      ogType: 'website',
      ogImage: defaultImage,
      ogImageAlt: 'Hekomi weekly anime airing calendar',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: 'Weekly Anime Airing Calendar',
          url: `${origin}/calendar`,
          description,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
            { '@type': 'ListItem', position: 2, name: 'Calendar', item: `${origin}/calendar` },
          ],
        },
      ],
      bodyHtml: `<main><h1>Weekly airing calendar</h1><p>${escapeHtml(description)}</p><ul>${sampleLinks}</ul></main>`,
    };
  }

  // ── 4. Discover & Seasonal Catalog (/discover) ──
  if (pathname === '/discover') {
    const type = url.searchParams.get('type') || 'anime';
    const genre = url.searchParams.get('genre') || '';
    const season = url.searchParams.get('season') || '';
    const year = url.searchParams.get('year') || '';
    const q = url.searchParams.get('q') || '';

    const parts = [];
    if (season || year) parts.push(formatSeasonName(season, year));
    if (genre) parts.push(genre);
    parts.push(type === 'manga' ? 'Manga & Manhwa' : 'Anime');

    const title = q
      ? `Search "${q}" — Anime & Manga | ${SITE_NAME}`
      : `${parts.join(' ')} Catalog — Discover & Filter | ${SITE_NAME}`;
    const description = q
      ? `Search results for "${q}" across ${store.meta.counts.totalAnimeSearchable.toLocaleString()} anime and ${store.meta.counts.manga} manga on Hekomi.`
      : `Browse and filter ${parts.join(' ').toLowerCase()} across ${store.meta.counts.totalAnimeSearchable.toLocaleString()} anime and ${store.meta.counts.manga} manga — past, current, and upcoming seasons.`;

    // Keep search query result pages noindex to avoid thin/infinite search-URL bloat
    const robots = q ? 'noindex, follow' : 'index, follow, max-image-preview:large';
    const canonicalQs = new URLSearchParams();
    if (type !== 'anime') canonicalQs.set('type', type);
    if (genre) canonicalQs.set('genre', genre);
    if (season) canonicalQs.set('season', season);
    if (year) canonicalQs.set('year', year);
    const canonical = `${origin}/discover${canonicalQs.toString() ? `?${canonicalQs}` : ''}`;

    const sample = store.queryCatalog({ type, genre, season, year, q, limit: 16 });
    const links = sample.items
      .map((item) => {
        const href = item.mediaType === 'manga' || item.mangadexId ? `/manga/${item.id}` : `/anime/${item.id}-${escapeHtml(item.slug || 'series')}`;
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
      ogImageAlt: 'Hekomi anime and manga discovery catalog',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: title,
          url: canonical,
          description,
        },
      ],
      bodyHtml: `<main><h1>Discover anime &amp; manga</h1><p>${escapeHtml(description)}</p><ul>${links}</ul></main>`,
    };
  }

  // ── 5. Personal Library & Reader Routes (noindex) ──
  if (
    pathname === '/library' ||
    pathname === '/anime' ||
    pathname === '/manga' ||
    pathname === '/profile' ||
    pathname.startsWith('/read/')
  ) {
    const isReader = pathname.startsWith('/read/');
    return {
      status: 200,
      title: isReader ? `Manga Reading Room | ${SITE_NAME}` : `My Anime & Manga Library | ${SITE_NAME}`,
      description: isReader
        ? 'Read official MangaDex chapters in the Hekomi Reading Room.'
        : 'Track your personal anime and manga shelf, Weebology stats, and MyAnimeList sync on Hekomi.',
      canonical: `${origin}${pathname}`,
      robots: 'noindex, follow',
      ogType: 'website',
      ogImage: defaultImage,
      ogImageAlt: 'Hekomi personal library',
      jsonLd: [websiteSchema],
      bodyHtml: `<main><h1>${isReader ? 'Reading Room' : 'Your Library'}</h1><p><a href="/">Return to Hekomi Home</a></p></main>`,
    };
  }

  // ── 6. Home Page (/) ──
  const home = store.getHomeData();
  const homeTitle = `${SITE_NAME} — Anime & Manga Discovery, Seasons, Schedule & Tracker`;
  const homeDesc = `Discover ${store.meta.counts.totalAnimeSearchable.toLocaleString()}+ anime and ${store.meta.counts.manga}+ manga, browse past, current, and future seasons, track your MyAnimeList shelf, and check the weekly JST airing calendar.`;

  const topLinks = [
    ...(home.spotlight || []).slice(0, 6).map((a) => `<li><a href="/anime/${a.id}-${escapeHtml(a.slug)}">${escapeHtml(a.title)}</a></li>`),
    ...(home.popularManga || []).slice(0, 6).map((m) => `<li><a href="/manga/${m.id}">${escapeHtml(m.title)}</a></li>`),
  ].join('');

  return {
    status: pathname === '/' ? 200 : 404,
    title: pathname === '/' ? homeTitle : `Page Not Found | ${SITE_NAME}`,
    description: homeDesc,
    canonical: `${origin}/`,
    robots: pathname === '/' ? 'index, follow, max-image-preview:large' : 'noindex, follow',
    ogType: 'website',
    ogImage: defaultImage,
    ogImageAlt: 'Hekomi anime and manga discovery, tracking, schedule, and reading workspace',
    jsonLd: [websiteSchema, orgSchema],
    bodyHtml: `<main><h1>Hekomi — Anime &amp; Manga After Hours</h1><p>${escapeHtml(homeDesc)}</p><nav aria-label="Featured catalog"><a href="/discover">Discover</a> · <a href="/calendar">Weekly Calendar</a> · <a href="/library">Library</a><ul>${topLinks}</ul></nav></main>`,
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
    `<link rel="sitemap" type="application/xml" title="Sitemap" href="/sitemap.xml" />`,
    `<meta property="og:type" content="${escapeHtml(seo.ogType)}" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${escapeHtml(seo.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(seo.description)}" />`,
    `<meta property="og:url" content="${escapeHtml(seo.canonical)}" />`,
    `<meta property="og:image" content="${escapeHtml(seo.ogImage)}" />`,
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

  // Replace static SEO tags between <!-- SEO:START --> and <!-- SEO:END --> markers
  let html = templateHtml.replace(
    /<!--\s*SEO:START\s*-->[\s\S]*?<!--\s*SEO:END\s*-->/,
    `<!-- SEO:START -->\n    ${seoHeadBlock}\n    <!-- SEO:END -->`,
  );

  // Inject crawlable semantic fallback HTML inside <div id="root"> (replaced cleanly on React mount)
  if (seo.bodyHtml) {
    html = html.replace(
      '<div id="root"></div>',
      `<div id="root"><div class="ssr-seo-fallback" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap">${seo.bodyHtml}</div></div>`,
    );
  }

  return html;
}

export function buildSitemapXml(store, origin = DEFAULT_ORIGIN) {
  const lastmod = (store.meta?.generatedAt || new Date().toISOString()).slice(0, 10);
  const entries = [
    { loc: `${origin}/`, changefreq: 'daily', priority: '1.0' },
    { loc: `${origin}/discover`, changefreq: 'daily', priority: '0.9' },
    { loc: `${origin}/discover?type=manga`, changefreq: 'weekly', priority: '0.85' },
    { loc: `${origin}/calendar`, changefreq: 'daily', priority: '0.9' },
  ];

  // Add past, current, and future seasonal landing pages
  const seasonList = [
    ...(store.meta?.seasons?.past || []).slice(0, 2),
    ...(store.meta?.seasons?.current ? [store.meta.seasons.current] : []),
    ...(store.meta?.seasons?.future || []).slice(0, 2),
  ];
  for (const s of seasonList) {
    entries.push({
      loc: `${origin}/discover?season=${encodeURIComponent(s.season)}&year=${encodeURIComponent(s.year)}`,
      changefreq: 'weekly',
      priority: '0.8',
    });
  }

  // All rich anime detail pages (514+)
  for (const a of store.anime || []) {
    entries.push({
      loc: `${origin}/anime/${a.id}-${a.slug}`,
      changefreq: a.status === 'RELEASING' ? 'daily' : 'monthly',
      priority: a.trending > 20 || a.status === 'RELEASING' ? '0.8' : '0.7',
    });
  }

  // All manga detail pages (264+)
  for (const m of store.manga || []) {
    entries.push({
      loc: `${origin}/manga/${m.id}`,
      changefreq: 'weekly',
      priority: '0.7',
    });
  }

  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    entries
      .map(
        (e) =>
          `  <url><loc>${escapeHtml(e.loc)}</loc><lastmod>${lastmod}</lastmod><changefreq>${e.changefreq}</changefreq><priority>${e.priority}</priority></url>`,
      )
      .join('\n') +
    '\n</urlset>\n'
  );
}

export function buildRobotsTxt(origin = DEFAULT_ORIGIN) {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /read/',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}
