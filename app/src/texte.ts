// Deutsche Kurztexte, die mehrere Ansichten nutzen.

/** Figurensymbole statt englischer Buchstaben: "Nf3" -> "♞f3". */
const FIG: Record<string, string> = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞' };
export const fig = (san: string): string => san.replace(/[KQRBN]/g, (c) => FIG[c]);

export const mehr = (n: number, eins: string, viele: string): string => `${n.toLocaleString('de-DE')} ${n === 1 ? eins : viele}`;
export const zahl = (v: number, nd = 1): string => v.toFixed(nd).replace('.', ',');
export const prozent = (v: number): string => `${Math.round(v)} %`;

export const STUFEN: Record<number, string> = { 1: 'Leicht', 2: 'Mittel', 3: 'Schwer' };
export const TEMPO: Record<string, string> = { all: 'Alle', bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid' };

export const TAGS: Record<string, string> = {
  opening: 'Eröffnung', mate: 'Matt übersehen', 'allowed mate': 'Matt zugelassen', 'thrown win': 'Gewinn verspielt',
  'missed winning capture': 'Schlagzug übersehen', 'hung piece': 'Figur eingestellt', 'loses material': 'Material verloren',
};

/** Ein fester Tipp pro Fehlermuster. */
export const MUSTER_TIPP: Record<string, string> = {
  into_capture: 'Schau vor dem Loslassen auf das Zielfeld: Kann dort etwas deine Figur schlagen?',
  bad_capture: 'Schau vor dem Schlagen, was zurückschlägt. Nimm nichts Gedecktes mit einer wertvolleren Figur.',
  left_hanging: 'Wird eine Figur angegriffen, kümmere dich zuerst darum: wegziehen, decken oder den Angreifer schlagen.',
  free_piece: 'Such vor jedem Zug nach ungedeckten Figuren beim Gegner.',
  fork: 'Schau vor deinem Zug, welche Schachs der Gegner hat. Greift eines davon auch eine Figur an?',
  missed_mate: 'Hat der gegnerische König wenig Platz, prüf zuerst alle deine Schachs.',
  allowed_mate: 'Schau vor deinem Zug, welche Schachs der Gegner hat. Ist eines davon Matt?',
};
export const TAG_TIPP: Record<string, string> = {
  danger: 'Deine Partien kippen oft nach den ersten zehn Zügen. Nimm dir dann mehr Zeit und prüf alle Schachs und Schlagzüge.',
  thrown: 'Du hast gewonnene Partien auf Zeit verloren. Tausch Figuren und behalte die Uhr im Blick.',
  rushing: 'In klar gewonnenen Stellungen sind dir bei knapper Zeit Patzer passiert. Spiel einfache, sichere Züge.',
  tilt: 'Mach nach zwei Niederlagen hintereinander eine kurze Pause.',
};
