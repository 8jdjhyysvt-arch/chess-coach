"""Plain-language lines for a blunder (added 2026-12-14, version 2.9.0).

Each line is fixed wording filled in by rules. The rules use only:
  - Stockfish's stored output for the position: its best move and line, and its
    reply to my move (the first move of the stored refutation line);
  - board facts from python-chess: which piece stands where, what a move
    captures, what attacks a square, check and checkmate.
No engine is run and no model writes anything. A rule that does not fit says
nothing: a missing line is better than a wrong one.

explain(m) takes one mistake record (build.derive_mistakes) and returns
  happened   what my move allowed, from Stockfish's reply            (or None)
  better     what Stockfish's own move does, from its stored line    (or None)
  kinds      which of the patterns below it counts toward

Patterns (KINDS):
  into_capture   I moved a piece to a square where Stockfish's reply takes it,
                 and I get less for it than it is worth
  bad_capture    the into_capture cases where my move was itself a capture: I took
                 something defended with a piece worth more
  free_piece     Stockfish's move was a capture of something nothing defended
  left_hanging   Stockfish's reply takes another piece of mine that was already
                 attacked before my move
  fork           Stockfish's reply is a check that also attacks a piece
  missed_mate    Stockfish's stored line is a forced mate that ends inside it
  allowed_mate   Stockfish's reply is mate in one
"""
from __future__ import annotations

import chess

VALUES = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 100}
NAMES = {chess.PAWN: "pawn", chess.KNIGHT: "knight", chess.BISHOP: "bishop", chess.ROOK: "rook",
         chess.QUEEN: "queen", chess.KING: "king"}
KINDS = ("into_capture", "bad_capture", "free_piece", "left_hanging", "fork", "missed_mate", "allowed_mate")


def _move(board: chess.Board, uci: str | None) -> chess.Move | None:
    try:
        mv = chess.Move.from_uci(uci or "")
    except ValueError:
        return None
    return mv if mv in board.legal_moves else None


def _taken(board: chess.Board, mv: chess.Move) -> tuple[int, int] | None:
    """(piece type, square) of what `mv` captures on `board`, or None."""
    if not board.is_capture(mv):
        return None
    if board.is_en_passant(mv):
        return chess.PAWN, mv.to_square + (-8 if board.turn == chess.WHITE else 8)
    return board.piece_type_at(mv.to_square), mv.to_square


# German nouns: (nominative, accusative, dative) after "der/die", "dein", "ein".
_N = {"pawn": ("Bauer", "Bauern", "Bauern"), "knight": ("Springer",) * 3, "bishop": ("Läufer",) * 3,
      "rook": ("Turm",) * 3, "queen": ("Dame",) * 3, "king": ("König",) * 3}
_ART = {"der": (("der", "den", "dem"), ("die", "die", "der")), "dein": (("dein", "deinen", "deinem"), ("deine", "deine", "deiner")),
        "ein": (("ein", "einen", "einem"), ("eine", "eine", "einer"))}


def _w(piece: int, art: str, case: int = 0) -> str:
    """"deinen Turm": art der/dein/ein, case 0 nominative, 1 accusative, 2 dative."""
    name = NAMES[piece]
    return f"{_ART[art][name == 'queen'][case]} {_N[name][case]}"


def _cap(text: str) -> str:
    return text[0].upper() + text[1:]


_FIG = {"K": "\u265a", "Q": "\u265b", "R": "\u265c", "B": "\u265d", "N": "\u265e"}


def _fig(san: str) -> str:
    """Nf3 -> piece symbol + f3, readable in any language."""
    return "".join(_FIG.get(ch, ch) for ch in san)


def _follow(board: chess.Board, line_uci: str | None) -> tuple[list[tuple[chess.Board, chess.Move]], list[str], chess.Board]:
    """A stored engine line as far as it is legal: (position, move) steps, SAN, final position."""
    b, steps, sans = board.copy(), [], []
    for u in (line_uci or "").split():
        mv = _move(b, u)
        if mv is None:
            break
        steps.append((b.copy(), mv))
        sans.append(b.san(mv))
        b.push(mv)
        if b.is_checkmate():
            break
    return steps, sans, b


def _next_capture(steps, sans, first: int) -> tuple[int, int, str] | None:
    """The first capture of a piece (not a pawn) by the side that plays step `first`
    (2 or later), if it is not a recapture and the line does not take back at once."""
    for i in range(first, len(steps), 2):
        pos, mv = steps[i]
        t = _taken(pos, mv)
        if not t:
            continue
        kept = i + 1 >= len(steps) or steps[i + 1][1].to_square != mv.to_square
        # Not a recapture: the piece taken did not itself just capture on that square.
        prev_pos, prev_mv = steps[i - 1]
        trade = prev_mv.to_square == mv.to_square and prev_pos.is_capture(prev_mv)
        return (t[0], t[1], sans[i]) if kept and not trade and t[0] != chess.PAWN else None
    return None


def _happened(board: chess.Board, mv: chess.Move, line_uci: str | None) -> tuple[str | None, list[str]]:
    me = board.turn
    moved = board.piece_type_at(mv.from_square)
    mine_taken = _taken(board, mv)
    after = board.copy()
    after.push(mv)
    if mv.promotion:
        moved = mv.promotion
    steps, sans, end = _follow(after, line_uci)
    if not steps:
        return None, []
    reply = steps[0][1]
    rsan = after.san(reply)
    taker = after.piece_type_at(reply.from_square)
    theirs_taken = _taken(after, reply)
    then = after.copy()
    then.push(reply)
    if then.is_checkmate():
        return f"Das erlaubt Matt in einem Zug: {_fig(rsan)}.", ["allowed_mate"]
    if end.is_checkmate() and end.turn == me:
        return f"Das erlaubt ein Matt in {(len(sans) + 1) // 2} Zügen: {_fig(' '.join(sans))}.", ["allowed_mate"]
    sq = chess.square_name
    if theirs_taken and theirs_taken[1] == mv.to_square and not board.is_castling(mv):
        got = VALUES[mine_taken[0]] if mine_taken else 0
        loses = VALUES[moved] > got and (VALUES[taker] < VALUES[moved] or not then.attackers(me, reply.to_square))
        kinds = ["into_capture"] if loses else []
        if loses and mine_taken:
            kinds.append("bad_capture")
        if mine_taken:
            text = f"Du hast {_w(mine_taken[0], 'der', 1)} auf {sq(mv.to_square)} mit {_w(moved, 'dein', 2)} geschlagen, und {_w(taker, 'der')} des Gegners schlägt zurück."
            if loses:
                text += f" Du gibst also {_w(moved, 'ein', 1)} für {_w(mine_taken[0], 'ein', 1)}."
        else:
            text = _cap(f"{_w(taker, 'der')} des Gegners schlägt {_w(moved, 'dein', 1)} auf {sq(mv.to_square)}.")
        return text, kinds
    if theirs_taken:
        x, x_sq = theirs_taken
        text = _cap(f"{_w(taker, 'der')} des Gegners schlägt {_w(x, 'dein', 1)} auf {sq(x_sq)}.")
        kinds = []
        if board.attackers(not me, x_sq):
            text += " Dieser Angriff bestand schon vor deinem Zug."
            if VALUES[taker] < VALUES[x] or not then.attackers(me, reply.to_square):
                kinds.append("left_hanging")
        elif mv.from_square in board.attackers(me, x_sq) and mv.to_square not in after.attackers(me, x_sq):
            text += f" Vor deinem Zug hat {_w(board.piece_type_at(mv.from_square), 'dein')} das Feld noch gedeckt."
        return text, kinds
    if then.is_check():
        hit = sorted((VALUES[then.piece_type_at(s)], s) for s in then.attacks(reply.to_square)
                     if then.color_at(s) == me and then.piece_type_at(s) not in (chess.KING, chess.PAWN)
                     and (VALUES[then.piece_type_at(s)] > VALUES[then.piece_type_at(reply.to_square)] or not then.attackers(me, s)))
        if hit and reply.to_square in then.checkers():
            v, s = hit[-1]
            return (f"Das erlaubt {_fig(rsan)}: Du stehst im Schach, und gleichzeitig wird {_w(then.piece_type_at(s), 'dein')} "
                    f"auf {sq(s)} angegriffen."), ["fork"]
    nxt = _next_capture(steps, sans, 2)
    if nxt:
        return f"Nach {_fig(rsan)} verlierst du bald {_w(nxt[0], 'dein', 1)} auf {sq(nxt[1])} ({_fig(nxt[2])}).", []
    return None, []


def _better(board: chess.Board, best_uci: str | None, line_uci: str | None) -> tuple[str | None, list[str]]:
    me = board.turn
    best = _move(board, best_uci)
    if best is None:
        return None, []
    sq = chess.square_name
    steps, sans, b = _follow(board, line_uci or best_uci)
    if b.is_checkmate() and b.turn != me:
        n = (len(sans) + 1) // 2
        return f"Matt in {n}: {_fig(' '.join(sans))}.", ["missed_mate"]
    taken = _taken(board, best)
    mover = board.piece_type_at(best.from_square)
    if taken:
        p, p_sq = taken
        if not board.attackers(not me, p_sq):
            return f"Das schlägt {_w(p, 'der', 1)} auf {sq(p_sq)}, {'die' if p == chess.QUEEN else 'der'} ungedeckt war.", ["free_piece"]
        if VALUES[p] > VALUES[mover]:
            return f"Das schlägt {_w(p, 'der', 1)} auf {sq(p_sq)} mit {_w(mover, 'der', 2)}.", []
        return f"Das schlägt {_w(p, 'der', 1)} auf {sq(p_sq)}.", []
    # A quiet move or a check: say what Stockfish's line takes next, if it keeps it.
    nxt = _next_capture(steps, sans, 2)
    if nxt:
        lead = "Ein Schach. " if board.gives_check(best) else ""
        return f"{lead}Danach gewinnst du bald {_w(nxt[0], 'der', 1)} auf {sq(nxt[1])} ({_fig(nxt[2])}).", []
    return None, []


def explain(m: dict) -> dict:
    board = chess.Board(m["fen_before"])
    mv = _move(board, m["my_move"])
    if mv is None:
        return {"happened": None, "better": None, "kinds": []}
    happened, k1 = _happened(board, mv, m.get("refutation_line"))
    better, k2 = _better(board, m["best_move"], m.get("best_line"))
    return {"happened": happened, "better": better, "kinds": k1 + k2,
            "piece": NAMES[board.piece_type_at(mv.from_square)]}
