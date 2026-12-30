// Collects schedules, scores, networks, standings, news and highlights into public/data.json.
// Runs on GitHub's schedule (see .github/workflows/update.yml). No packages, keys or passwords needed.
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/';
const TABLE = 'https://site.api.espn.com/apis/v2/sports/';
const BIG10 = ['Illinois','Indiana','Iowa','Maryland','Michigan','Michigan State','Minnesota','Nebraska','Northwestern','Ohio State','Oregon','Penn State','Purdue','Rutgers','UCLA','USC','Washington','Wisconsin'];
const DAY = 864e5;

export const TEAMS = [
  { id: 'packers', path: 'football/nfl', team: '9', name: 'Green Bay Packers', short: 'Packers', types: [1, 2, 3], table: '?level=3', title: 'NFC North', match: /Packers|Green Bay/, rss: ['https://www.packers.com/rss/news', 'Packers.com'], off: 'The next schedule usually comes out in May.' },
  { id: 'football', path: 'football/college-football', team: '275', name: 'Wisconsin football', short: 'Badger football', types: [2, 3], table: '?group=5', title: 'Big Ten football', college: true, match: /Wisconsin|Badgers/, rss: ['https://badgerofhonor.com/feed', 'Badger of Honor'], topic: /football|fickell|quarterback|\bQBs?\b|linebacker|\bEDGE\b|touchdown|citrus bowl|bowl game|camp randall|offensive line|wide receiver|running back|cornerback/i, off: 'The next season starts around Labor Day.' },
  { id: 'basketball', path: 'basketball/mens-college-basketball', team: '275', name: 'Wisconsin men’s basketball', short: 'Badger basketball', types: [2, 3], table: '?group=7', title: 'Big Ten men’s basketball', college: true, match: /Wisconsin|Badgers/, rss: ['https://badgerofhonor.com/feed', 'Badger of Honor'], topic: /basketball|\bgard\b|kohl center|march madness|point guard|starting 5|three-point/i, off: 'The next season starts in early November.' },
  { id: 'volleyball', path: 'volleyball/womens-college-volleyball', team: '275', name: 'Wisconsin volleyball', short: 'Badger volleyball', types: [2, 3], table: '', title: 'Big Ten volleyball', college: true, match: /Wisconsin|Badgers/, rss: ['https://badgerofhonor.com/feed', 'Badger of Honor'], topic: /volleyball|sheffield|libero|outside hitter|setter\b|middle blocker/i, off: 'The next season starts in late August.' },
  { id: 'brewers', path: 'baseball/mlb', team: '8', name: 'Milwaukee Brewers', short: 'Brewers', types: [1, 2, 3], table: '?level=3', title: 'National League Central', match: /Brewers|Milwaukee/, rss: ['https://www.mlb.com/brewers/feeds/news/rss.xml', 'MLB.com'], off: 'The next schedule usually comes out in the summer.' },
];

const etDay = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d));
const plain = s => String(s ?? '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]*>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const num = v => (v == null || v === '' ? null : Number(typeof v === 'object' ? v.value ?? v.displayValue : v));
const key = g => `${g.t ? etDay(g.t) : g.d}|${g.opp.replace(/^No\. \d+ /, '')}`;
const start = g => +new Date(g.t || g.d + 'T17:00:00Z');

// One ESPN event -> one game on the page.
export function toGame(e, T) {
  const c = e.competitions?.[0], us = c?.competitors?.find(x => String(x.team?.id) === T.team), them = c?.competitors?.find(x => x !== us);
  if (!us || !them?.team) return null;
  const st = (c.status || e.status)?.type || {};
  if (/POSTPONED|CANCELED|FORFEIT/.test(st.name || '')) return null;
  // In NCAA tournaments ESPN puts the seed, not the national ranking, in this field.
  const seeded = (c.notes || []).some(n => /NCAA/.test(n.headline || '')), rank = seeded ? 0 : them.curatedRank?.current;
  const g = { id: String(e.id), s: e.season?.year || +etDay(e.date).slice(0, 4), at: c.neutralSite ? 'neutral' : us.homeAway, opp: T.college ? them.team.location || them.team.displayName : them.team.displayName || them.team.location };
  if (c.timeValid === false || e.timeValid === false) g.d = etDay(e.date); else g.t = e.date;
  const notes = [];
  const type = e.seasonType?.type ?? e.season?.type;
  if (type === 1) notes.push(T.id === 'brewers' ? 'Spring training' : 'Preseason');
  for (const n of c.notes || []) if (n.headline) notes.push(n.headline.replace(/NCAA (Wo)?men['’]s (Volleyball|Basketball) Championship/i, 'NCAA Tournament').replace(/ (Wo)?men['’]s (Volleyball|Basketball) Tournament/i, ' Tournament').replace(/^Flex Game: (.*)$/, 'Day and time to be set by the NFL ($1)'));
  if (c.neutralSite && c.venue?.address?.city) notes.push(c.venue.address.city);
  if (st.completed) {
    const a = num(us.score), b = num(them.score);
    if (a == null || b == null || Number.isNaN(a + b)) return null;
    g.res = us.winner ? 'W' : them.winner ? 'L' : a > b ? 'W' : a < b ? 'L' : 'T';
    g.score = `${a}-${b}`;
    const ot = /\/(\d*OT)/.exec(st.shortDetail || st.detail || ''); if (ot) notes.push(ot[1] === 'OT' ? 'Overtime' : ot[1]);
  } else {
    if (T.college && rank >= 1 && rank <= 25) g.opp = `No. ${rank} ${g.opp}`;
    const nets = [];
    let mlbtv = false;
    for (const b of c.broadcasts || []) {
      const side = String(b.market?.type || b.market || 'national').toLowerCase();
      for (const n of b.names || [b.media?.shortName]) {
        if (!n || n === 'ERADM') continue;
        if (n === 'MLB.TV') { mlbtv = true; continue; }
        if (side === 'national' || side === us.homeAway) nets.push(n);
      }
    }
    if (nets.length || mlbtv) g.net = [...new Set(nets.length ? nets : ['MLB.TV'])].slice(0, 3).join(' / ');
  }
  if (notes.length) g.note = [...new Set(notes)].join(', ');
  const own = seeded ? 0 : us.curatedRank?.current; if (T.college && own >= 1 && own <= 25) g.rank = own;
  return g;
}

const stat = (e, ...types) => { for (const t of types) { const s = e.stats?.find(x => x.type === t); if (s) return s.displayValue ?? s.summary; } };
const group = (n, id) => { if (n?.standings?.entries?.some(x => String(x.team.id) === id) && !n.children?.length) return n; for (const c of n?.children || []) { const r = group(c, id); if (r) return r; } return null; };

export function toStandings(j, T, prev) {
  const n = group(j, T.team); if (!n) return prev;
  let es = n.standings.entries;
  if (T.id === 'volleyball') {
    if (n.standings.season <= 2026 && prev) return prev; // ESPN's 2026 table stopped early; keep the official one.
    es = es.filter(e => BIG10.includes(e.team.location));
  }
  const n1 = (e, t) => parseFloat(stat(e, t)) || 0, pct = e => { const p = String(stat(e, 'total') || '').split('-').map(Number); return p.length > 1 ? (p[0] + (p[2] || 0) / 2) / Math.max(1, p[0] + p[1] + (p[2] || 0)) : 0; };
  es = [...es].sort(T.college ? (a, b) => n1(b, 'leaguewinpercent') - n1(a, 'leaguewinpercent') || pct(b) - pct(a)
    : (a, b) => pct(b) - pct(a) || (n1(a, 'playoffseed') || 99) - (n1(b, 'playoffseed') || 99));
  const cols = ['', 'Team', ...(T.id === 'volleyball' ? ['Big Ten pct.'] : T.college ? ['Big Ten'] : []), T.college ? 'Overall' : 'W-L'];
  const val = e => n1(e, 'leaguewinpercent');
  const rows = es.map((e, i) => {
    let r = String(i + 1);
    if (T.college) { const f = es.findIndex(x => val(x) === val(e)); r = (es.filter(x => val(x) === val(e)).length > 1 ? 'T' : '') + (f + 1); }
    const c = [r, T.college ? e.team.location : e.team.displayName];
    if (T.college) c.push(T.id === 'volleyball' ? stat(e, 'leaguewinpercent') || '–' : stat(e, 'vsconf') || '–');
    c.push(stat(e, 'total') || '–');
    return String(e.team.id) === T.team ? { c, us: true } : { c };
  });
  return { title: T.title, cols, note: '', season: n.standings.season, rows };
}

const okUrl = u => { u = String(u || '').replace(/^http:/, 'https:'); return u.startsWith('https://') ? u : null; };
export function fromEspn(j, T) {
  const news = [], highlights = [];
  for (const a of j?.articles || []) {
    const url = okUrl(a.links?.web?.href), title = plain(a.headline);
    if (!url || !title || !T.match.test(title) || /betting|odds|fantasy/i.test(url + title)) continue;
    const item = { title, source: 'ESPN', date: a.published, url };
    if (a.type === 'Media') { if (/highlights/i.test(title)) highlights.push({ ...item, title: title.replace(/:\s*(Full|Game) Highlights$/i, '') }); }
    else if (a.type !== 'Preview') news.push(item);
  }
  return { news, highlights };
}
export function fromRss(xml, source) {
  return [...String(xml).matchAll(/<item[\s>][\s\S]*?<\/item>/g)].map(([x]) => {
    const f = t => plain(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`).exec(x)?.[1]), d = new Date(f('pubDate'));
    return { title: f('title'), about: f('title') + ' ' + f('description').slice(0, 400), source, date: isNaN(d) ? null : d.toISOString(), url: okUrl(f('link')) };
  }).filter(n => n.title && n.url && n.date);
}
const newest = (items, now, days, max) => {
  const seen = new Set();
  return items.filter(n => { const t = +new Date(n.date); return t <= +now + DAY && t > +now - days * DAY; })
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .filter(n => { const k = n.title.toLowerCase(); if (seen.has(k) || seen.has(n.url)) return false; seen.add(k); seen.add(n.url); return true; }).slice(0, max);
};

const ordinal = s => /^\S+/.exec(s || '')?.[0] || '';
export async function updateTeam(T, prev, now, json, text, log = () => {}) {
  const soft = async (f, u) => { try { return await f(u); } catch (e) { log(`${T.id}: skipped ${u} (${e.message})`); return null; } };
  const base = `${SITE}${T.path}/teams/${T.team}/schedule`;
  const first = await json(base); // If this fails, the team keeps its last good data.
  if (!first?.team) throw new Error('unexpected schedule format');
  const years = [...new Set([first.season?.year, first.requestedSeason?.year].filter(Boolean))];
  const events = [...(first.events || [])];
  let failed = false;
  for (const y of years) for (const k of T.types) { const j = await soft(json, `${base}?season=${y}&seasontype=${k}`); if (j) events.push(...(j.events || [])); else failed = true; }
  const month = now.getUTCMonth();
  if (T.id === 'volleyball' && month >= 7) // ESPN's team schedule omits later tournament rounds; daily scoreboards have them.
    for (let i = -3; i <= 7; i++) { const j = await soft(json, `${SITE}${T.path}/scoreboard?limit=300&dates=${etDay(+now + i * DAY).replace(/-/g, '')}`); if (j) events.push(...(j.events || [])); }
  const byId = new Map();
  for (const e of events) { const g = toGame(e, T); if (g) byId.set(g.id, g); }
  const have = new Set([...byId.values()].map(key));
  for (const g of prev?.games || []) if ((g.res || failed) && !byId.has(g.id) && !have.has(key(g))) byId.set(g.id || key(g), g);
  let games = [...byId.values()].sort((a, b) => start(a) - start(b));
  if (!games.length && prev?.games?.length) throw new Error('empty schedule');
  const played = games.filter(g => g.res), season = Math.max(...played.map(g => g.s || 0), 0);
  const last = played.filter(g => g.s === season);
  const keep = new Set(last.slice(-45));
  games = games.filter(g => (g.res ? keep.has(g) : start(g) > +now - DAY));

  const standings = toStandings(await soft(json, `${TABLE}${T.path}/standings${T.table}`), T, prev?.standings) || prev?.standings;
  const mine = standings?.rows?.find(r => r.us)?.c || [];
  const count = r => last.filter(g => g.res === r).length;
  const record = T.id === 'volleyball' ? `${count('W')}-${count('L')}` : first.team.recordSummary || mine.at(-1) || prev?.record || '';
  const next = games.find(g => !g.res), latest = last.at(-1);
  let place;
  const rank = next?.rank;
  if (T.college) place = mine.length ? `${mine[2]}${T.id === 'volleyball' && standings.season > 2026 ? ' win pct.' : ''} in the Big Ten, ${mine[0][0] === 'T' ? 'tied for ' : ''}${nth(+mine[0].replace('T', ''))}${rank ? `, ranked No. ${rank}` : ''}` : prev?.place || '';
  else place = mine.length ? `${nth(+mine[0])} in the ${T.id === 'packers' ? 'NFC North' : 'NL Central'}` : ordinal(first.team.standingSummary);
  if (latest?.res === 'W' && /World Series|Super Bowl(?! Week)/i.test(latest.note || '') && !T.college) place = /World Series/i.test(latest.note) ? `${latest.s} World Series champions` : 'Super Bowl champions';
  const say = g => `${g.at === 'away' ? 'at ' : 'vs. '}${g.opp}`;
  const summary = latest ? `Last game: ${{ W: 'won', L: 'lost', T: 'tied' }[latest.res]} ${latest.score} ${say(latest)}${latest.note ? ` (${latest.note})` : ''}.` : '';

  const espn = fromEspn(await soft(json, `${SITE}${T.path}/news?limit=50&team=${T.team}`), T);
  // Badger of Honor covers every UW sport, so each story goes to the one sport it is about.
  const others = TEAMS.filter(x => x.topic && x !== T);
  const all = fromRss(await soft(text, T.rss[0]), T.rss[1]);
  if (!all.length) log(`${T.id}: no items from ${T.rss[0]}`);
  const rss = all.filter(n => !T.topic || (T.topic.test(n.title) || (T.topic.test(n.about) && !others.some(x => x.topic.test(n.title)) && !/women.s basketball|hockey/i.test(n.about))) && !/women.s basketball|hockey|\bNHL\b/i.test(n.title)).map(({ about, ...n }) => n);
  // At most four from the team's own feed, so ESPN's coverage isn't crowded out.
  const own = newest(rss, now, 45, 4), news = newest([...own, ...espn.news, ...(prev?.news || [])], now, 90, 6);
  const highlights = newest([...espn.highlights, ...(prev?.highlights || [])], now, 330, 4);
  return { id: T.id, name: T.name, short: T.short, off: T.off, record, place, summary, games, standings, news: news.length ? news : prev?.news || [], highlights, updated: now.toISOString() };
}
const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

export async function run(prev, now, json, text, log = console.log) {
  const teams = {}; let ok = 0;
  for (const T of TEAMS) {
    try { teams[T.id] = await updateTeam(T, prev?.teams?.[T.id], now, json, text, log); ok++; }
    catch (e) { log(`${T.id}: kept the previous data (${e.message})`); if (prev?.teams?.[T.id]) teams[T.id] = prev.teams[T.id]; }
  }
  return { ok, data: { updated: ok ? now.toISOString() : prev?.updated, teams } };
}

if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('update.mjs')) {
  const { readFile, writeFile } = await import('node:fs/promises');
  const file = new URL('./public/data.json', import.meta.url);
  const pull = async (u, as) => {
    for (let i = 0; ; i++) {
      try {
        const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; fan-schedule-page)' }, signal: AbortSignal.timeout(20000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return await r[as]();
      } catch (e) { if (i >= 2 || /HTTP 4/.test(e.message)) throw e; await new Promise(f => setTimeout(f, 2000 * (i + 1))); }
    }
  };
  const prev = JSON.parse(await readFile(file, 'utf8').catch(() => '{}'));
  const { ok, data } = await run(prev, new Date(), u => pull(u, 'json'), u => pull(u, 'text'));
  await writeFile(file, JSON.stringify(data, null, 1) + '\n');
  const { calendar } = await import('./calendar.mjs');
  const teams = Object.values(data.teams);
  await writeFile(new URL('./public/all.ics', import.meta.url), calendar(teams, 'Wisconsin games', new Date()));
  for (const t of teams) await writeFile(new URL(`./public/${t.id}.ics`, import.meta.url), calendar([t], t.name, new Date()));
  console.log(`Updated ${ok} of ${TEAMS.length} teams.`);
  if (!ok) process.exit(1);
}
