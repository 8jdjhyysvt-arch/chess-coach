// The Patterns screen's data and fixed wording (2.15.0). Pure functions. The counts
// come from insights.json (coach/patterns.py): every deep-checked blunder put
// through the fixed rules of coach/explain.py. Nothing here is written by a model.
import { rate, type Moment, type XN } from './today.ts';

export interface PatternRow { id: string; x: number; tip: string; recent: XN; before: XN; queen?: number; moments: Moment[] }
export interface PatternTc { tc: 'all' | 'bullet' | 'blitz' | 'rapid'; games: number; recent_games: number; blunders: number; none: number; rows: PatternRow[] }
export interface PatternsData { rules: { recent_days: number; examples_from: number }; to: string; tcs: PatternTc[]; set_aside?: { days: string[]; games: number } }

/** Short name, and the rule in one sentence. */
export const PATTERNS: Record<string, { name: string; what: string }> = {
  left_hanging: { name: 'Angegriffene Figur stehen gelassen', what: 'Eine deiner Figuren war schon angegriffen. Du hast etwas anderes gezogen und sie verloren.' },
  free_piece: { name: 'Ungedeckte Figur nicht geschlagen', what: 'Beim Gegner stand etwas ungedeckt. Du hättest es einfach nehmen können.' },
  into_capture: { name: 'Figur auf ein angegriffenes Feld gezogen', what: 'Deine Figur wurde auf ihrem neuen Feld geschlagen, und du hast zu wenig dafür bekommen.' },
  bad_capture: { name: 'Gedeckte Figur geschlagen', what: 'Du hast mit einer wertvolleren Figur etwas Gedecktes geschlagen und deine Figur verloren.' },
  allowed_mate: { name: 'Matt zugelassen', what: 'Nach deinem Zug konnte der Gegner dich zwingend mattsetzen.' },
  missed_mate: { name: 'Matt übersehen', what: 'Du konntest zwingend mattsetzen und hast etwas anderes gespielt.' },
  fork: { name: 'Schach mit Doppelangriff zugelassen', what: 'Der Gegner konnte Schach geben und dabei gleichzeitig eine deiner Figuren angreifen.' },
};
export const patternLabel = (id: string): string => PATTERNS[id]?.name ?? id;

/** Blunders of this pattern per 100 games in a period, or null with no games. */
export const per100Games = (r: XN): number | null => rate(r);

/** Most frequent first; rows with no blunders are left out. */
export const frequent = (t: PatternTc): PatternRow[] => t.rows.filter((r) => r.x > 0).sort((a, b) => b.x - a.x);

/** "17.2 per 100 games in the last 28 days, 15.1 before" (fixed wording; not a tested comparison). */
export function lately(r: PatternRow, days: number): string {
  const a = per100Games(r.recent), b = per100Games(r.before);
  if (a === null) return `Keine Partien in den letzten ${days} Tagen.`;
  const k = (x: number) => x.toFixed(1).replace('.', ',');
  return `${k(a)} pro 100 Partien in den letzten ${days} Tagen${b === null ? '' : `, davor ${k(b)}`}.`;
}
