// Die drei Auswertungsseiten in einfacher Form: Letzter Tag, Muster, Fortschritt.
// Alle Zahlen kommen aus data/insights.json (Stockfish-Auswertung); der
// Trainingsstand wird auf diesem Gerät aus den eigenen Antworten gezählt.
import { Chessground } from '@lichess-org/chessground';
import { blunderArrows, BRUSHES } from './arrows.ts';
import { allEvents } from './db.ts';
import { dayKey } from './day.ts';
import { frequent, patternLabel, PATTERNS, type PatternsData, type PatternTc } from './patterns.ts';
import type { Cmp, ProgressData, TcProgress } from './progress.ts';
import { defaultTc } from './progress.ts';
import type { DrillSel } from './session.ts';
import { fig, mehr, MUSTER_TIPP, prozent, TAG_TIPP, TEMPO, zahl } from './texte.ts';
import { defaultDayTc, localIso, rate, type DayData, type DayTc, type Moment } from './today.ts';
import type { AppCard } from './types.ts';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

interface RatingRow { site: string; tc: string; start: number | null; now: number; games: number }
interface InsightsFile { progress?: ProgressData; day?: DayData | null; patterns?: PatternsData | null }
interface OpeningsFile { progress?: { ratings?: { rows: RatingRow[] } } }

export interface PageCtx {
  db: IDBDatabase; byId: Map<string, AppCard>; onClose: () => void;
  fresh?: { line: () => Promise<string>; canAsk: () => Promise<boolean>; ask: () => Promise<string>; openSettings: () => void };
  train?: {
    count: (since: number) => number; start: (since: number) => void;
    drillCount: (sel: DrillSel) => number; drillTotal: (sel: DrillSel) => number; drillStart: (sel: DrillSel) => void;
  };
}
export type PageName = 'today' | 'patterns' | 'progress';

let current: PageName | null = null;
let ctx: PageCtx;
export const openPageName = () => current;

function markTab() {
  document.querySelectorAll<HTMLElement>('#tabs [data-go]').forEach((b) => {
    const on = b.dataset.go === (current ?? 'train');
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
}

export function openPage(which: PageName, c: PageCtx) {
  ctx = c;
  current = which;
  $('#app').classList.add('paged');
  $('#page').hidden = false;
  markTab();
  void ({ today: showToday, patterns: showPatterns, progress: showProgress })[which]();
}

export function closePage() {
  current = null;
  $('#app').classList.remove('paged');
  $('#page').hidden = true;
  $('#page-body').innerHTML = '';
  markTab();
}

function frame(title: string, html: string) {
  $('#page-title').textContent = title;
  $('#page-body').innerHTML = html;
  $('#page-body').scrollTop = 0;
}

const TITEL: Record<PageName, string> = { today: 'Dein letzter Spieltag', patterns: 'Deine häufigsten Fehler', progress: 'Dein Fortschritt' };

async function load(which: PageName): Promise<InsightsFile | null> {
  frame(TITEL[which], '<p class="muted">Wird geladen…</p>');
  try {
    const r = await fetch('data/insights.json');
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()) as InsightsFile;
  } catch {
    if (current === which) frame(TITEL[which], '<p>Die Auswertung ist gerade nicht erreichbar. Öffne die Seite noch einmal, sobald du online bist.</p>');
    return null;
  }
}
const LEER = '<p>Noch keine ausgewerteten Partien. Sobald der erste Lauf auf GitHub fertig ist, erscheinen hier deine Zahlen.</p>';

const seg = (id: string, opts: [string, string][], on: string) => (opts.length < 2 ? ''
  : `<div class="seg" id="${id}">${opts.map(([v, l]) => `<button data-v="${v}" class="${v === on ? 'on' : ''}">${l}</button>`).join('')}</div>`);
const onSeg = (id: string, f: (v: string) => void) => document.querySelectorAll<HTMLButtonElement>(`#${id} button`)
  .forEach((b) => b.addEventListener('click', () => f(b.dataset.v!)));
const datum = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
};

function brett(m: Moment, id: string): string {
  return `<div class="fact moment">
    <h4>Zug ${m.move}: du hast ${esc(fig(m.played_san))} gespielt</h4>
    <div class="mini-board small" id="${id}"></div>
    ${m.happened ? `<p>${esc(m.happened)}</p>` : ''}
    <p><b>Besser: ${esc(fig(m.line[0] ?? ''))}</b>${m.better ? `. ${esc(m.better)}` : ''}</p>
    <p class="samp">Gewinnchance ${prozent(m.wb)} → ${prozent(m.wa)} · <a href="${esc(m.url)}" target="_blank" rel="noopener">Partie öffnen ↗</a></p>
  </div>`;
}
function zeichnen(list: { id: string; m: Moment }[]) {
  for (const { id, m } of list) {
    Chessground($(`#${id}`), {
      fen: m.fen, orientation: m.color, viewOnly: true, coordinates: true, animation: { enabled: false },
      drawable: { enabled: false, visible: true, brushes: BRUSHES, autoShapes: blunderArrows(m) },
    });
  }
}
const LEGENDE = '<p class="legend"><span class="l-best">Weiß: bester Zug</span><span class="l-mine">Orange: dein Zug</span><span class="l-reply">Blau: Antwort des Gegners</span></p>';
const ueben = (id: string, n: number, text: string) => (n
  ? `<div class="buttons"><button id="${id}" class="primary">${text}</button></div>`
  : '<p class="samp">Dazu gibt es gerade keine offenen Aufgaben.</p>');

// ---------------------------------------------------------------- Letzter Spieltag

let dayTc: DayTc['tc'] | null = null;

async function showToday() {
  const f = await load('today');
  if (!f || current !== 'today') return;
  if (!f.day?.tcs.length) return frame(TITEL.today, LEER);
  if (!f.day.tcs.some((t) => t.tc === dayTc)) dayTc = defaultDayTc(f.day);
  renderToday(f.day);
}

function renderToday(d: DayData) {
  const t = d.tcs.find((x) => x.tc === dayTc) ?? d.tcs[0];
  const bl = t.rows.find((r) => r.id === 'blunders');
  const a = bl ? rate(bl.day) : null, b = bl ? rate(bl.prev) : null;
  const n = ctx.train?.count(d.from) ?? 0;
  const tipps = [...(t.pattern_tips ?? []).map((p) => MUSTER_TIPP[p.pattern]), ...t.tips.map((p) => TAG_TIPP[p.id])].filter(Boolean).slice(0, 2);
  const boards = t.moments.slice(0, 3).map((m, i) => ({ id: `mo-${i}`, m }));
  frame(TITEL.today, `
    <p class="muted">${d.date === localIso(new Date()) ? 'Heute' : datum(d.date)}</p>
    ${seg('d-tc', d.tcs.map((x) => [x.tc, `${TEMPO[x.tc]} (${x.games})`]), t.tc)}
    <div class="fact key">
      <div class="zahlen"><div><b>${t.w}</b><span>gewonnen</span></div><div><b>${t.l}</b><span>verloren</span></div>${t.d ? `<div><b>${t.d}</b><span>remis</span></div>` : ''}
        ${t.ratings.map((r) => `<div><b>${r.now}</b><span>Wertung${r.start === null ? '' : `, vorher ${r.start}`}</span></div>`).join('')}</div>
      ${a !== null ? `<p>${zahl(a)} Patzer pro 100 Züge${b !== null ? `. In den ${d.compare_days} Tagen davor waren es ${zahl(b)}` : ''}.</p>` : ''}
      ${ueben('d-drill', n, 'Fehler dieses Tages üben')}
    </div>
    ${tipps.length ? `<div class="fact"><h4>Darauf achten</h4><ul class="short">${tipps.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    ${boards.length ? `<h3>Die teuersten Fehler</h3>${LEGENDE}<div class="bretter">${boards.map((x) => brett(x.m, x.id)).join('')}</div>` : ''}
    <p class="muted small">Ein Patzer ist ein Zug, der deine Gewinnchance um mindestens 15 Prozentpunkte senkt. Gezählt werden nur Stellungen, die noch offen waren.</p>`);
  zeichnen(boards);
  onSeg('d-tc', (v) => { dayTc = v as DayTc['tc']; renderToday(d); });
  document.querySelector('#d-drill')?.addEventListener('click', () => ctx.train!.start(d.from));
}

// ---------------------------------------------------------------- Muster

let patTc: PatternTc['tc'] = 'all';

async function showPatterns() {
  const f = await load('patterns');
  if (!f || current !== 'patterns') return;
  if (!f.patterns?.tcs.length) return frame(TITEL.patterns, LEER);
  renderPatterns(f.patterns);
}

function renderPatterns(p: PatternsData) {
  const t = p.tcs.find((x) => x.tc === patTc) ?? p.tcs[0];
  const rows = frequent(t);
  const max = rows[0]?.x ?? 1;
  const sel = (id: string): DrillSel => ({ kind: 'pattern', ids: [id] });
  // "Alle" und eine einzige Bedenkzeit wären dieselben Zahlen.
  const tcs = p.tcs.length > 2 ? p.tcs : [];
  frame(TITEL.patterns, `
    ${seg('pt-tc', tcs.map((x) => [x.tc, TEMPO[x.tc]]), t.tc)}
    <p class="muted">Aus ${mehr(t.games, 'Partie', 'Partien')} mit ${mehr(t.blunders, 'Patzer', 'Patzern')}. Tippe auf ein Muster für Beispiele und Aufgaben.</p>
    ${rows.length ? rows.map((r, i) => `<details class="sec muster" data-i="${i}"${i === 0 ? ' open' : ''}>
      <summary><span class="st">${esc(patternLabel(r.id))}</span><span class="sh">${r.x}×</span><span class="balken"><i style="width:${(100 * r.x) / max}%"></i></span></summary>
      <div class="sb"><p>${esc(PATTERNS[r.id]?.what ?? '')}</p>
        <div class="tip">${esc(MUSTER_TIPP[r.id] ?? '')}</div>
        ${ueben(`pt-${r.id}`, ctx.train?.drillCount(sel(r.id)) ?? 0, 'Dieses Muster üben')}
        ${r.moments.length ? `${LEGENDE}<div class="bretter">${r.moments.map((m, k) => brett(m, `pb-${i}-${k}`)).join('')}</div>` : ''}</div>
    </details>`).join('') : '<p>Noch keine wiederkehrenden Muster gefunden.</p>'}
    <p class="muted small">Ein Patzer kann zu mehreren Mustern passen, manche passen zu keinem (${t.none}).</p>`);
  document.querySelectorAll<HTMLDetailsElement>('details.muster').forEach((d) => {
    const i = Number(d.dataset.i);
    const draw = () => { // ein geschlossenes Brett hat keine Größe, also erst beim Öffnen zeichnen
      if (!d.open || d.dataset.drawn) return;
      d.dataset.drawn = '1';
      zeichnen(rows[i].moments.map((m, k) => ({ id: `pb-${i}-${k}`, m })));
    };
    d.addEventListener('toggle', draw);
    draw();
    document.querySelector(`#pt-${rows[i].id}`)?.addEventListener('click', () => ctx.train!.drillStart(sel(rows[i].id)));
  });
  onSeg('pt-tc', (v) => { patTc = v as PatternTc['tc']; renderPatterns(p); });
}

// ---------------------------------------------------------------- Fortschritt

let progTc: TcProgress['tc'] | null = null;

const MASS: Record<string, { name: string; nd: number; pc: string }> = {
  blunders: { name: 'Patzer pro 100 Züge', nd: 1, pc: '' },
  converted: { name: 'Gewonnene Stellungen auch gewonnen', nd: 0, pc: ' %' },
  lost_on_time: { name: 'Gewonnene Stellungen auf Zeit verloren', nd: 0, pc: ' %' },
};
const URTEIL: Record<Cmp['verdict'], string> = { better: 'besser', worse: 'schlechter', unclear: 'noch nicht eindeutig', few: 'noch zu wenige Partien' };

/** Antworten auf diesem Gerät: nur die erste Antwort pro Aufgabe und Tag zählt. */
async function trainingHtml(): Promise<string> {
  const firsts = (await allEvents(ctx.db)).flatMap((e) => (e.v === 2 && e.sched && e.rating !== undefined ? [{ day: e.day, ok: e.rating >= 3, id: e.card_id }] : []));
  if (!firsts.length) return '<div class="fact key"><h4>Dein Training</h4><p>Noch keine Aufgabe gelöst. Fünf reichen für den Anfang.</p></div>';
  const since = dayKey(new Date(Date.now() - 30 * 86_400_000));
  const recent = firsts.filter((x) => x.day > since);
  const ok = recent.filter((x) => x.ok).length;
  return `<div class="fact key"><h4>Dein Training in den letzten 30 Tagen</h4>
    <div class="zahlen"><div><b>${new Set(recent.map((x) => x.day)).size}</b><span>Trainingstage</span></div><div><b>${recent.length}</b><span>Antworten</span></div>
      <div><b>${recent.length ? prozent((100 * ok) / recent.length) : '–'}</b><span>gleich richtig</span></div></div></div>`;
}

async function showProgress() {
  const f = await load('progress');
  if (!f || current !== 'progress') return;
  const training = await trainingHtml();
  let ratings: RatingRow[] = [];
  try { ratings = ((await (await fetch('data/openings.json')).json()) as OpeningsFile).progress?.ratings?.rows ?? []; } catch { /* ohne Wertungen */ }
  const line = (await ctx.fresh?.line()) ?? '';
  if (current !== 'progress') return;
  if (!f.progress?.tcs.length) return frame(TITEL.progress, `${training}${LEER}`);
  progTc ??= defaultTc(f.progress);
  renderProgress(f.progress, training, ratings, line);
}

function renderProgress(p: ProgressData, training: string, ratings: RatingRow[], line: string) {
  const t = p.tcs.find((x) => x.tc === progTc) ?? p.tcs[0];
  const start = p.start.split('-').reverse().map(Number).join('.');
  const val = (c: Cmp, v: number | null) => (v === null ? '–' : zahl(v, MASS[c.id].nd) + MASS[c.id].pc);
  const months = t.months.slice(-6);
  const max = Math.max(1, ...months.map((m) => m.blunders ?? 0));
  const monat = (iso: string) => new Date(`${iso}-15T12:00:00`).toLocaleDateString('de-DE', { month: 'short', year: '2-digit' });
  frame(TITEL.progress, `
    ${training}
    ${ratings.length ? `<div class="fact"><h4>Wertung</h4><div class="zahlen">${ratings.map((r) => `<div><b>${r.now}</b><span>${TEMPO[r.tc] ?? r.tc}${r.start === null ? '' : `, am ${start}: ${r.start}`}</span></div>`).join('')}</div></div>` : ''}
    <h3>Deine Partien vor und nach dem ${start}</h3>
    ${seg('p-tc', p.tcs.map((x) => [x.tc, TEMPO[x.tc]]), t.tc)}
    <div class="fact"><table class="vgl"><thead><tr><th></th><th>davor</th><th>seitdem</th></tr></thead><tbody>
      ${t.measures.filter((c) => MASS[c.id]).map((c) => `<tr><td>${MASS[c.id].name}<span class="urteil u-${c.verdict}">${URTEIL[c.verdict]}</span></td><td>${val(c, c.before.v)}</td><td><b>${c.since.n ? val(c, c.since.v) : '–'}</b></td></tr>`).join('')}</tbody></table>
      <p class="samp">${mehr(t.since_games, 'Partie', 'Partien')} seitdem. Ab ${p.min.games} Partien wird verglichen, und „besser“ steht hier nur, wenn der Unterschied kaum Zufall sein kann.</p></div>
    ${months.some((m) => m.enough) ? `<div class="fact"><h4>Patzer pro 100 Züge, Monat für Monat</h4><div class="monate">${months.map((m) => `<div><span>${monat(m.month)}</span>
      <span class="balken">${m.enough && m.blunders !== null ? `<i style="width:${(100 * m.blunders) / max}%"></i>` : ''}</span><b>${m.enough && m.blunders !== null ? zahl(m.blunders) : 'zu wenige'}</b></div>`).join('')}</div><p class="samp">Kürzer ist besser.</p></div>` : ''}
    <p class="muted small">${line}</p>`);
  onSeg('p-tc', (v) => { progTc = v as TcProgress['tc']; renderProgress(p, training, ratings, line); });
}
