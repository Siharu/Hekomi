import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import http from 'node:http';
import { requestHandler } from '../../server.mjs';

let server;
let baseUrl;

beforeAll(async () => {
  server = http.createServer(requestHandler);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
  await new Promise((r) => server.close(r));
});

describe('Hekomi v2.0 APIs (Watch Order, Guides, Mood Picker, Calendar ICS, Radar)', () => {
  it('builds a multi-entry franchise watch order tree for Attack on Titan', async () => {
    const res = await fetch(`${baseUrl}/api/anime/16498/franchise`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.rootId).toBe(16498);
    expect(data.total).toBeGreaterThanOrEqual(3);
    expect(data.mainOrder[0].year).toBeLessThanOrEqual(data.mainOrder[data.mainOrder.length - 1].year || 9999);
  });

  it('returns curated Manga Continuation & Filler Guide for Frieren with Reading Room link', async () => {
    const res = await fetch(`${baseUrl}/api/anime/154587/guide`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.hasCurated).toBe(true);
    expect(data.mangaStartChapter).toBe(61);
    expect(data.fillerPercent).toBe(0);
    expect(data.matchedManga).toBeTruthy();
  });

  it('returns tailored anime matches from /api/mood-pick respecting mood and exclusions', async () => {
    const res = await fetch(`${baseUrl}/api/mood-pick?mood=cozy&commitment=quick&minScore=75&exclude=154587`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.mood).toBe('cozy');
    expect(data.picks.length).toBeGreaterThan(0);
    expect(data.picks.every((p) => p.id !== 154587)).toBe(true);
  });

  it('exports valid RFC 5545 iCalendar feed from /api/calendar.ics', async () => {
    const res = await fetch(`${baseUrl}/api/calendar.ics`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/calendar');
    const text = await res.text();
    expect(text).toContain('BEGIN:VCALENDAR');
    expect(text).toContain('BEGIN:VEVENT');
    expect(text).toContain('RRULE:FREQ=WEEKLY');
    expect(text).toContain('END:VCALENDAR');
  });

  it('surfaces sequel radar alerts for shows on the user shelf', async () => {
    const res = await fetch(`${baseUrl}/api/radar?ids=16498`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data.alerts)).toBe(true);
    expect(data.alerts.length).toBeGreaterThan(0);
  });
});
