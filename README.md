<div align="center">

<img src="https://raw.githubusercontent.com/Siharu/Hekomi/main/public/hekomi-dual-mark.svg" alt="Hekomi" width="112" />

# Hekomi

### A little corner for anime, manga, and the hours that disappear into them.

**Find something good. Keep your place. Come back whenever.**

[Open Hekomi](https://hekomi.vercel.app) · [Report a bug](https://github.com/Siharu/Hekomi/issues) · [See what's being built](https://github.com/Siharu/Hekomi)

![Node](https://img.shields.io/badge/Node.js-20%2B-7cba82?style=flat-square&logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-19-9b8acb?style=flat-square)
![License](https://img.shields.io/badge/license-see%20LICENSE-d9a6d2?style=flat-square)

</div>

---

Hekomi is an independent anime and manga discovery, tracking, broadcast calendar, and legal reading workspace.

## ✦ What's inside

| | Feature |
|:--|:--|
| **Self-owned data snapshot** | Seeded from the open [manami-project anime-offline-database](https://github.com/manami-project/anime-offline-database) (ODbL) and refreshed weekly via GitHub Actions with AniList & MangaDex metadata. Search, browse, rankings, and schedules are served directly from Hekomi's own API. |
| **Home & Discover** | Editorial cinema spotlight, airing-today strip, **Past / Current / Future season switcher**, ranked anime/manga charts, and instant local search across 2,700+ anime and 260+ manga. |
| **Title pages** | Full-bleed banner headers, clean metadata sidebars, synopses, trailers, related entries, recommendations, and one-click shelf tracking. |
| **Weekly Calendar** | Monday-first JST broadcast schedule with local time conversion and "My shelf" filtering. |
| **Library & MAL OAuth** | Local anime/manga shelves, Weebology stats, bug-free sorting, and optional MyAnimeList OAuth sync. |
| **Official Reading Room** | Powered strictly by the official MangaDex API for MangaDex-hosted chapters; licensed chapters link straight to official publishers. No third-party scraping. |
| **Modular Pixel Hekomi-chan** | Crisp 48×64 integer-pixel anime companion with a live **Modular Pixel Studio** — mix & match 6 hairstyles, 6 hair colors, 4 eye styles, 6 eye colors, 6 outfits, 7 accessories, and 4 skin tones across Front/Side/Back views, plus head-pats, drag-and-drop dangling, manga reading, naps, snacks, and catalog recommendations. |
| **Themes** | Midnight, Dawn, and Auto (system-aware), set in Bricolage Grotesque, Inter Tight, Zen Kaku Gothic New, and JetBrains Mono. |

## ✦ Running locally

You'll need **Node.js 20+**.

```bash
git clone https://github.com/Siharu/Hekomi.git
cd Hekomi
npm install
npm run build
npm start
```

Then open **http://localhost:4173**.

For active frontend + API development with hot reload:

```bash
npm run dev
```

To refresh the self-owned catalog snapshot manually:

```bash
npm run sync:data
```

### Connecting MyAnimeList (optional)

MAL sign-in uses OAuth 2.0 with PKCE. Create an app in [MyAnimeList API Configuration](https://myanimelist.net/apiconfig) and configure these server environment variables:

- `MAL_CLIENT_ID`
- `MAL_CLIENT_SECRET`
- `FOLIO_SESSION_SECRET`

Set the redirect URL to `https://<your-domain>/api/mal/auth/callback` (or `http://localhost:4173/api/mal/auth/callback` locally).

## ✦ Data attribution

- [manami-project/anime-offline-database](https://github.com/manami-project/anime-offline-database) (MIT / ODbL)
- [AniList GraphQL API](https://anilist.co)
- [MangaDex Official API](https://api.mangadex.org)
