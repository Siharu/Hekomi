import { sendJson, sendText } from '../lib/http.mjs';

function escapeIcs(text) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function nextOccurrenceUtc(weekdayMon0, timeJst) {
  const [hh, mm] = String(timeJst || '00:00').split(':').map((x) => Number(x) || 0);
  const now = new Date();
  // Convert target JST weekday/hour to approximate UTC anchor date for weekly RRULE
  const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hh - 9, mm, 0));
  const curMon0 = (base.getUTCDay() + 6) % 7;
  let diff = weekdayMon0 - curMon0;
  if (diff < 0) diff += 7;
  base.setUTCDate(base.getUTCDate() + diff);
  return base;
}

function formatIcsDateUtc(d) {
  return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}00Z`;
}

export function handleCalendarRoutes(req, res, url, store) {
  if (req.method === 'GET' && url.pathname === '/api/calendar') {
    const data = store.getCalendarData();
    sendJson(res, 200, data, { 'Cache-Control': 'public, max-age=300' });
    return true;
  }

  if (req.method === 'GET' && url.pathname === '/api/calendar.ics') {
    const data = store.getCalendarData();
    const idsParam = url.searchParams.get('ids') || '';
    const filterIds = idsParam
      ? new Set(idsParam.split(',').map((x) => Number(x.trim())).filter(Boolean))
      : null;

    const rruleDays = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Hekomi//Weekly Anime Airing Calendar//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Hekomi Anime Airing Schedule',
      'X-WR-TIMEZONE:Asia/Tokyo',
    ];

    const stamp = formatIcsDateUtc(new Date());
    for (const day of data.days || []) {
      for (const slot of day.slots || []) {
        if (filterIds && !filterIds.has(Number(slot.animeId))) continue;
        const start = nextOccurrenceUtc(day.weekday, slot.timeJst);
        const end = new Date(start.getTime() + 30 * 60 * 1000);
        const byDay = rruleDays[(start.getUTCDay() + 6) % 7];
        lines.push(
          'BEGIN:VEVENT',
          `UID:hekomi-${slot.animeId}-${day.weekday}@hekomi.vercel.app`,
          `DTSTAMP:${stamp}`,
          `DTSTART:${formatIcsDateUtc(start)}`,
          `DTEND:${formatIcsDateUtc(end)}`,
          `RRULE:FREQ=WEEKLY;BYDAY=${byDay}`,
          `SUMMARY:${escapeIcs(`${slot.title} (Anime Airing)`)}`,
          `DESCRIPTION:${escapeIcs(`Airs weekly at ${slot.timeJst} JST · ${slot.studio || slot.format || 'TV'} · Track on https://hekomi.vercel.app/anime/${slot.animeId}-${slot.slug}`)}`,
          `URL:https://hekomi.vercel.app/anime/${slot.animeId}-${slot.slug}`,
          'END:VEVENT',
        );
      }
    }

    lines.push('END:VCALENDAR');
    sendText(res, 200, `${lines.join('\r\n')}\r\n`, 'text/calendar; charset=utf-8', {
      'Content-Disposition': 'attachment; filename="hekomi-anime-schedule.ics"',
      'Cache-Control': 'public, max-age=300',
    });
    return true;
  }

  return false;
}
