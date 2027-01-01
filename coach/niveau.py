"""Schwierigkeit, Tipp und Erklaerung pro Aufgabe (fuer Spieler unter 800).

Nur feste Regeln auf gespeicherten Stockfish-Zuegen und Brettfakten
(coach/explain.py). Keine neue Engine-Rechnung, kein KI-Text.

stufe  1 leicht: Matt in 1, ungedeckte Figur schlagen, mit einer kleineren Figur eine groessere schlagen
       2 mittel: Matt in 2, Schlagzug, Schach, haengende Figur retten, Matt verhindern
       3 schwer: alles andere
tipp   ein Satz, der nur sagt, wonach man suchen soll
"""
from __future__ import annotations

import chess

from .explain import VALUES, _follow, _move, _taken, explain


def _tipp(board: chess.Board, m: dict, kinds: list[str]) -> tuple[int, str]:
    me = board.turn
    best = _move(board, m["best_move"])
    if best is None:
        return 3, "Schau dir zuerst alle Schachs und Schlagzüge an."
    _, sans, end = _follow(board, m.get("best_line") or m["best_move"])
    if end.is_checkmate() and end.turn != me:
        n = (len(sans) + 1) // 2
        text = "Du kannst in einem Zug mattsetzen." if n == 1 else f"Es gibt ein Matt in {n} Zügen. Fang mit den Schachs an."
        return (1 if n == 1 else 2 if n == 2 else 3), text
    taken = _taken(board, best)
    if taken:
        p, sq = taken
        mover = board.piece_type_at(best.from_square)
        if not board.attackers(not me, sq):
            return (2 if p == chess.PAWN else 1), "Beim Gegner ist etwas ungedeckt."
        if VALUES[p] > VALUES[mover]:
            return 1, "Du kannst mit einer kleineren Figur eine wertvollere schlagen."
        return 2, "Schau dir alle deine Schlagzüge an."
    if "allowed_mate" in kinds:
        return 2, "Dein König ist in Gefahr. Welches Schach droht dir?"
    if board.gives_check(best):
        return 2, "Schau dir alle deine Schachs an."
    if "left_hanging" in kinds:
        return 2, "Eine deiner Figuren wird angegriffen. Kümmere dich zuerst darum."
    if "fork" in kinds:
        return 2, "Der Gegner hat ein gefährliches Schach. Verhindere es."
    return 3, "Was will der Gegner als Nächstes? Und welche deiner Figuren ist ungedeckt?"


def bewerten(m: dict) -> dict:
    ex = explain(m)
    stufe, tipp = _tipp(chess.Board(m["fen_before"]), m, ex["kinds"])
    out = {"lvl": stufe, "hint": tipp}
    if ex["better"]:
        out["better"] = ex["better"]
    if ex["happened"]:
        out["happened"] = ex["happened"]
    return out


def karten_bewerten(cards: list[dict], mistakes: list[dict]) -> dict[str, dict]:
    """card_id -> Bewertung, aus der neuesten Partie mit dieser Stellung."""
    at = {(m["game_id"], m["ply"]): m for m in mistakes if m["source_pass"] == 2}
    out = {}
    for c in cards:
        o = c["occurrences"][0]
        m = at.get((o["game_id"], o["ply"]))
        if m:
            out[c["card_id"]] = bewerten(m)
    return out
