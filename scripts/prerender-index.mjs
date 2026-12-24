#!/usr/bin/env node
/**
 * Build-time Homepage Prerenderer for Vercel Edge CDN
 * Injects real, visible semantic HTML + Schema.org JSON-LD into dist/index.html
 * so Googlebot immediately sees rich visible content on `/` at 0ms even when
 * Vercel serves dist/index.html directly before running serverless rewrites.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDataStore } from '../server/lib/store.mjs';
import { buildPageSeo, renderSeoHtml } from '../server/lib/seo.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const origin = (process.env.HEKOMI_PUBLIC_URL || 'https://hekomi.vercel.app').replace(/\/+$/, '');
const distIndex = path.join(ROOT, 'dist', 'index.html');

const store = createDataStore(path.join(ROOT, 'data'));
const rawHtml = await fs.readFile(distIndex, 'utf8');
const seo = buildPageSeo(new URL(`${origin}/`), store, origin);
const prerendered = renderSeoHtml(rawHtml, seo);

await fs.writeFile(distIndex, prerendered, 'utf8');
console.log(`Prerendered visible SEO homepage into dist/index.html (${prerendered.length} bytes)`);
