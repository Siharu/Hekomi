#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDataStore } from '../server/lib/store.mjs';
import { buildRobotsTxt, buildSitemapXml } from '../server/lib/seo.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const origin = (process.env.HEKOMI_PUBLIC_URL || 'https://hekomi.vercel.app').replace(/\/+$/, '');
const store = createDataStore(path.join(ROOT, 'data'));

await fs.writeFile(path.join(ROOT, 'public', 'sitemap.xml'), buildSitemapXml(store, origin), 'utf8');
await fs.writeFile(path.join(ROOT, 'public', 'robots.txt'), buildRobotsTxt(origin), 'utf8');
console.log('Generated static public/sitemap.xml and public/robots.txt');
