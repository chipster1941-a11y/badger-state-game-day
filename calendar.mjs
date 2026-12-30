// Turns the schedule into calendar files that phones and computers can subscribe to.
const DAY = 864e5;
const esc = s => String(s ?? '').replace(/[\\;,]/g, m => '\\' + m).replace(/\r?\n/g, '\\n');
const utc = d => new Date(d).toISOString().replace(/[-:]|\.\d{3}/g, '');
const HOURS = { packers: 3.25, football: 3.5, basketball: 2.25, volleyball: 2.25, brewers: 3 };
// Calendar lines may be at most 75 bytes; longer ones continue on the next line after a space.
const fold = line => {
  const out = []; let cur = '', size = 0;
  for (const ch of line) { const n = Buffer.byteLength(ch); if (size + n > 74) { out.push(cur); cur = ' '; size = 1; } cur += ch; size += n; }
  return [...out, cur].join('\r\n');
};
export function calendar(teams, name, now) {
  const seq = Math.max(0, Math.floor((+now - Date.UTC(2026, 11, 1)) / 36e5)); // Google only accepts changes with a higher number.
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Badger State Game Day//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${esc(name)}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H'];
  for (const t of teams) for (const g of t.games) {
    if (g.res && +new Date(g.t || g.d) < +now - 14 * DAY) continue;
    const title = `${t.short} ${g.at === 'away' ? 'at' : 'vs.'} ${g.opp}`;
    L.push('BEGIN:VEVENT', `UID:${g.id || `${g.t || g.d}-${g.opp.replace(/\W/g, '')}`}-${t.id}@badger-state-game-day`, `DTSTAMP:${utc(now)}`, `SEQUENCE:${seq}`);
    if (g.t) L.push(`DTSTART:${utc(g.t)}`, `DTEND:${utc(+new Date(g.t) + HOURS[t.id] * 36e5)}`);
    else L.push(`DTSTART;VALUE=DATE:${g.d.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${new Date(+new Date(g.d) + DAY).toISOString().slice(0, 10).replace(/-/g, '')}`);
    L.push(`SUMMARY:${esc(title + (g.res ? ` (${g.res} ${g.score})` : g.net ? ` (${g.net})` : ''))}`);
    L.push(`DESCRIPTION:${esc([g.res ? '' : `TV: ${g.net || 'not announced yet'}`, g.t || g.res ? '' : 'Start time not announced yet', g.note].filter(Boolean).join('. '))}`, 'TRANSP:TRANSPARENT');
    if (g.t && !g.res) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, 'TRIGGER:-PT1H', 'END:VALARM');
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}
